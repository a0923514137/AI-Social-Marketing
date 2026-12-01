"""Customer deployment engine. Existing functions are never intentionally overwritten."""
import hashlib
import io
import json
import re
import uuid
import zipfile
import urllib.request
import urllib.error
from pathlib import Path
from api_probe import Client

# Keep this engine independent of legacy test-only probe modules.
FUNCTIONS = {"social-admin":False,"social-webhook":False,"social-worker":True}
EXPECTED = frozenset(("r54_reply_claims","r54_reply_controls","social_admin_drafts","social_admin_updates","social_comment_notifications","social_keyword_posts","social_keywords","social_notification_switch","social_reply_switch"))

def missing_functions(functions):
    return tuple(n for n in FUNCTIONS if n not in {f["slug"] for f in functions})

import sys
ROOT = Path(sys._MEIPASS) if getattr(sys, 'frozen', False) else Path(__file__).resolve().parents[1]
SCHEMA = "5e192938e8b72dbb99409367b4fdd09d"
BLOBS = {"social-admin":"3ff7b4d058df58ecfa69c1ccef915504ee983609","social-webhook":"f6e7ed1a534fc75b990775a8e3b6358ae158831f","social-worker":"e9b5cd08190d4af86ced5af4cc4bb607c78b5603"}
FINGERPRINT_SQL = """select md5(jsonb_build_object('columns',(select jsonb_agg(to_jsonb(c) order by table_name,ordinal_position) from information_schema.columns c where table_schema='public'),'constraints',(select jsonb_agg(jsonb_build_array(r.relname,k.conname,pg_get_constraintdef(k.oid)) order by r.relname,k.conname) from pg_constraint k join pg_class r on r.oid=k.conrelid join pg_namespace n on n.oid=r.relnamespace where n.nspname='public'),'functions',(select jsonb_agg(pg_get_functiondef(p.oid) order by p.proname,p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'social_%'),'rls',(select jsonb_agg(jsonb_build_array(c.relname,c.relrowsecurity,c.relforcerowsecurity) order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'))::text) as fingerprint;"""

def bundle(name):
    raw = (ROOT / "candidate" / (name+".json")).read_bytes()
    # Git stores reviewed JSON as LF; Windows checkout may use CRLF.
    raw = raw.replace(b"\r\n", b"\n")
    digest = hashlib.sha1(("blob "+str(len(raw))+"\\0").encode().replace(b"\\0",b"\x00")+raw).hexdigest()
    if digest != BLOBS[name]:
        raise RuntimeError("Bundle differs from reviewed source")
    j = json.loads(raw)
    if j["name"] != name or j["verify_jwt"] is not FUNCTIONS[name]:
        raise RuntimeError("Bundle metadata mismatch")
    out = io.BytesIO()
    seen = set()
    with zipfile.ZipFile(out,"w",zipfile.ZIP_DEFLATED) as z:
        for f in j["files"]:
            path = f["name"]
            if not path.startswith((name+"/","shared/")) or any(x in ("",".","..") for x in path.split("/")) or "\\" in path or path in seen:
                raise RuntimeError("Unsafe bundle path")
            seen.add(path)
            z.writestr(path,f["content"])
    if name+"/index.ts" not in seen:
        raise RuntimeError("Missing entrypoint")
    return out.getvalue()

def deploy_files(c,name,entrypoint,verify_jwt,files):
    boundary = uuid.uuid4().hex
    meta = json.dumps({"name":name,"entrypoint_path":entrypoint,"verify_jwt":verify_jwt}).encode()
    parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="metadata"\r\nContent-Type: application/json\r\n\r\n'.encode()+meta+b"\r\n"]
    for path, data in files:
        if not path or any(x in ("",".","..") for x in path.split("/")) or any(x in path for x in ('"','\\','\r','\n')):
            raise RuntimeError("Unsafe multipart path")
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{path}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()+data+b"\r\n")
    body=b"".join(parts)+f"--{boundary}--\r\n".encode()
    if not ((name in FUNCTIONS and verify_jwt is FUNCTIONS[name]) or
            (re.fullmatch(r"customer-probe-[0-9a-f]{16}",name) and verify_jwt is False and entrypoint == "probe/index.ts")):
        raise RuntimeError("Invalid deployment target")
    req = urllib.request.Request(c.base+"/functions/deploy?slug="+name,
        data=body, method="POST", headers={"Authorization":"Bearer "+c.token,
        "Content-Type":"multipart/form-data; boundary="+boundary})
    try:
        with c.opener.open(req, timeout=120) as res:
            if res.status != 201:
                raise RuntimeError("Unexpected deployment status")
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Deployment HTTP {e.code}") from None
    except (urllib.error.URLError, TimeoutError):
        raise RuntimeError("Deployment outcome unknown; inspect before retry") from None

def deploy(c,name,payload):
    with zipfile.ZipFile(io.BytesIO(payload)) as z:
        deploy_files(c,name,name+"/index.ts",FUNCTIONS[name],[(p,z.read(p)) for p in z.namelist()])

def query(c,q):
    return c.call("POST","/database/query",{"query":q})

INIT_BLOB = "5c0b01464661483ab179eab55b64be30cb4ead5f"

def initialization_sql():
    raw = (ROOT / "schema" / "init-candidate.sql").read_bytes().replace(b"\r\n", b"\n")
    digest = hashlib.sha1(f"blob {len(raw)}".encode()+b"\x00"+raw).hexdigest()
    if digest != INIT_BLOB:
        raise RuntimeError("Initialization source differs from reviewed source")
    return raw.decode("utf-8")

def inspect_state(c):
    p = c.call("GET")
    if p.get("id") != c.project_ref or p.get("status") != "ACTIVE_HEALTHY":
        raise RuntimeError("Project guard failed")
    tables = {x["tablename"] for x in query(c,"select tablename from pg_tables where schemaname='public'")}
    fs = c.call("GET","/functions")
    if not isinstance(fs,list):
        raise RuntimeError("Invalid function inventory")
    # Require pg_cron to exist; never install extensions or activate schedules implicitly.
    cron = query(c,"select to_regclass('cron.job') is not null as available")
    if cron != [{"available":True}]:
        raise RuntimeError("Enable pg_cron before initialization")
    if query(c,"select count(*) as active_jobs from cron.job where active") != [{"active_jobs":0}]:
        raise RuntimeError("Active schedules detected")
    if not tables:
        if fs:
            raise RuntimeError("Unexpected functions in empty database")
        if query(c,"select count(*) as existing from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'social_%'") != [{"existing":0}]:
            raise RuntimeError("Existing social routines detected")
        return "fresh", fs
    if tables != EXPECTED or query(c,FINGERPRINT_SQL) != [{"fingerprint":SCHEMA}]:
        raise RuntimeError("Schema not verified; manual review required")
    if query(c,"select to_regclass('customer_install.schema_versions') is not null as available") != [{"available":True}]:
        raise RuntimeError("Missing schema version ledger; reviewed migration required")
    if query(c,"select version,migration from customer_install.schema_versions order by version") != [{"version":1,"migration":"customer-v1-init"}]:
        raise RuntimeError("Unsupported schema version")
    seen = set()
    for f in fs:
        slug = f.get("slug")
        if slug not in FUNCTIONS or slug in seen or f.get("status") != "ACTIVE" or f.get("verify_jwt") is not FUNCTIONS[slug]:
            raise RuntimeError("Function inventory mismatch")
        seen.add(slug)
    guards = query(c,"select (select enabled from public.social_reply_switch) as reply_enabled,(select enabled from public.social_notification_switch) as notify_enabled,(select count(*) from cron.job where active) as active_jobs")
    if guards != [{"reply_enabled":False,"notify_enabled":False,"active_jobs":0}]:
        raise RuntimeError("Safety guard failed")
    return "resume", fs

def inspect(c):
    state, fs = inspect_state(c)
    if state != "resume":
        raise RuntimeError("Database not initialized")
    return fs

def run(c, apply=False, initialize=False):
    # Verify all packaged sources before any remote mutation.
    sql = initialization_sql()
    payloads = {n:bundle(n) for n in FUNCTIONS}
    state, fs = inspect_state(c)
    if state == "fresh":
        if not initialize:
            if apply:
                raise RuntimeError("Fresh project requires --initialize")
            return tuple(FUNCTIONS)
        if not apply:
            raise RuntimeError("--initialize requires --apply-missing")
        if inspect_state(c)[0] != "fresh":
            raise RuntimeError("Concurrent initialization detected")
        # The reviewed SQL contains its own transaction and disabled seed switches.
        query(c,sql)
        fs = inspect(c)
    pending = missing_functions(fs)
    if apply:
        for n in pending:
            if n not in missing_functions(inspect(c)):
                raise RuntimeError("Concurrent deployment detected")
            deploy(c,n,payloads[n])
            if n in missing_functions(inspect(c)):
                raise RuntimeError("Deployment not verified")
    return pending

if __name__=="__main__":
    import argparse,getpass
    parser=argparse.ArgumentParser()
    parser.add_argument("--project-ref",required=True)
    parser.add_argument("--apply-missing",action="store_true")
    parser.add_argument("--initialize",action="store_true")
    args=parser.parse_args()
    try:
        token=getpass.getpass("Supabase access token: ").strip()
        if not token: raise RuntimeError("Missing token")
        print("Missing functions at start:",run(Client(token,args.project_ref),args.apply_missing,args.initialize))
    except Exception as e:
        print("FAIL:",str(e) if isinstance(e,RuntimeError) else type(e).__name__)
        raise SystemExit(1)
