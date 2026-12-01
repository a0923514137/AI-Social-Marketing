"""Temporary deployment probe; never sends social messages."""
import argparse
import getpass
import re
import io
import zipfile
import uuid
import json
import urllib.request
import urllib.error
from api_probe import Client
from deploy_engine import inspect

def request(c,method,path,body=None,ctype="application/json"):
    if not ((method == "POST" and re.fullmatch(r"/functions/deploy\?slug=customer-probe-[0-9a-f]{16}", path)) or
            (method == "DELETE" and re.fullmatch(r"/functions/customer-probe-[0-9a-f]{16}", path))):
        raise ValueError("Probe endpoint not allowed")
    req=urllib.request.Request(c.base+path,data=body,method=method,headers={"Authorization":"Bearer "+c.token,"Content-Type":ctype})
    try:
        with c.opener.open(req,timeout=120) as res:
            return res.status
    except urllib.error.HTTPError as e:
        raise RuntimeError(method+" HTTP "+str(e.code)) from None
    except (urllib.error.URLError, TimeoutError):
        raise RuntimeError("Network error; remote state unknown") from None

def run(c):
    inspect(c)
    name="customer-probe-"+uuid.uuid4().hex[:16]
    if any(f.get("slug")==name for f in c.call("GET","/functions")):
        raise RuntimeError("Name collision")
    print("Temporary function:",name,flush=True)
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,"w",zipfile.ZIP_DEFLATED) as z:
        z.writestr("index.ts",'Deno.serve(() => new Response("probe-only", {status: 200}));')
    boundary=uuid.uuid4().hex
    meta=json.dumps({"name":name,"entrypoint_path":"index.ts","verify_jwt":True}).encode()
    body=(f'--{boundary}\r\nContent-Disposition: form-data; name="metadata"\r\nContent-Type: application/json\r\n\r\n'.encode()+meta+b"\r\n"+f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="index.ts"\r\nContent-Type: application/typescript\r\n\r\n'.encode()+b'Deno.serve(() => new Response("probe-only", {status: 200}));'+f"\r\n--{boundary}--\r\n".encode())
    try:
        if request(c,"POST","/functions/deploy?slug="+name,body,"multipart/form-data; boundary="+boundary)!=201:
            raise RuntimeError("Unexpected deployment status")
        matches=[f for f in c.call("GET","/functions") if f.get("slug")==name]
        if len(matches)!=1 or matches[0].get("status")!="ACTIVE" or matches[0].get("verify_jwt") is not True:
            raise RuntimeError("Deployment inventory mismatch")
        print("PASS: real Management API deployment")
    finally:
        if any(f.get("slug")==name for f in c.call("GET","/functions")):
            request(c,"DELETE","/functions/"+name)
        if any(f.get("slug")==name for f in c.call("GET","/functions")):
            raise RuntimeError("Temporary function cleanup failed")
        print("PASS: temporary function absent")
    inspect(c)

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project-ref", required=True)
    parser.add_argument("--apply-probe", action="store_true", help="Allow temporary function deployment and cleanup")
    args=parser.parse_args()
    try:
        token=getpass.getpass("Supabase access token: ").strip()
        if not token: raise RuntimeError("Missing token")
        client=Client(token,args.project_ref)
        if args.apply_probe:
            run(client)
        else:
            inspect(client)
            print("PASS: read-only project inspection; deployment skipped")
    except Exception as e:
        print("FAIL:",str(e) if isinstance(e,RuntimeError) else type(e).__name__)
        raise SystemExit(1)
