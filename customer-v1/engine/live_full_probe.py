"""Isolated multi-file, Vault and actual cron HTTP acceptance."""
import argparse
import getpass
import secrets
import uuid
import time
from api_probe import Client
from deploy_engine import inspect, deploy_files, query, bundle, FUNCTIONS
from live_deploy_probe import request

def run(c):
    baseline=inspect(c)
    for n in FUNCTIONS: bundle(n)
    tag=uuid.uuid4().hex[:16]
    name="customer-probe-"+tag
    key="CUSTOMER_PROBE_"+tag.upper()
    vault="customer_probe_"+tag
    job=vault
    value=secrets.token_hex(32)
    print("Probe:",name,flush=True)
    if any(f.get("slug")==name for f in baseline) or any(x.get("name")==key for x in c.call("GET","/secrets")):
        raise RuntimeError("Collision")
    if query(c,f"select (select count(*) from vault.secrets where name='{vault}')+(select count(*) from cron.job where jobname='{job}') as n")!=[{"n":0}]:
        raise RuntimeError("Database collision")
    try:
        c.call("POST","/secrets",[{"name":key,"value":value}])
        query(c,f"select vault.create_secret('{value}','{vault}')")
        # No public access to data: endpoint only compares a random per-run credential.
        src=f'''import {{ check }} from "../shared/check.ts";
Deno.serve(req => new Response(check(req.headers.get("x-probe"),Deno.env.get("{key}")) ? "{tag}" : "denied", {{status:check(req.headers.get("x-probe"),Deno.env.get("{key}")) ? 200 : 403}}));'''
        helper='export const check = (a: string | null, b: string | undefined) => !!b && a === b;'
        deploy_files(c,name,"probe/index.ts",False,[("probe/index.ts",src.encode()),("shared/check.ts",helper.encode())])
        if not any(f.get("slug")==name and f.get("status")=="ACTIVE" and f.get("verify_jwt") is False for f in c.call("GET","/functions")):
            raise RuntimeError("Deployment inventory mismatch")
        print("PASS: multi-file deployment",flush=True)
        # Only this disposable endpoint is scheduled. No social API calls.
        command=f"""select net.http_post(url:='https://{c.project_ref}.supabase.co/functions/v1/{name}',headers:=jsonb_build_object('Content-Type','application/json','x-probe',(select decrypted_secret from vault.decrypted_secrets where name='{vault}')),body:='{{}}'::jsonb,timeout_milliseconds:=30000)"""
        rows=query(c,f"select cron.schedule('{job}','*/5 * * * *',$probe${command}$probe$) as id")
        jid=int(rows[0]["id"])
        print("Waiting for actual five-minute cron (up to 7 minutes)...",flush=True)
        deadline=time.monotonic()+420
        while time.monotonic()<deadline:
            rows=query(c,f"""select status_code from net._http_response where content='{tag}' and status_code=200 and created >= (select min(start_time) from cron.job_run_details where jobid={jid}) limit 1""")
            if rows==[{"status_code":200}]:
                print("PASS: cross-file import, Vault/Secrets value match, actual cron HTTP 200",flush=True)
                break
            time.sleep(10)
        else: raise RuntimeError("Cron HTTP evidence not found within timeout")
    finally:
        errors=[]
        def clean(label,fn):
            try: fn()
            except Exception: errors.append(label)
        clean("cron",lambda:query(c,f"select cron.unschedule(jobid) from cron.job where jobname='{job}'"))
        clean("function",lambda:request(c,"DELETE","/functions/"+name) if any(f.get("slug")==name for f in c.call("GET","/functions")) else None)
        clean("secret",lambda:c.call("DELETE","/secrets",[key]))
        clean("vault",lambda:query(c,f"delete from vault.secrets where name='{vault}'"))
        if errors: raise RuntimeError("Cleanup incomplete: "+",".join(errors)+"; probe "+tag)
        if query(c,f"select (select count(*) from vault.secrets where name='{vault}')+(select count(*) from cron.job where jobname='{job}') as n")!=[{"n":0}] or any(x.get("name")==key for x in c.call("GET","/secrets")):
            raise RuntimeError("Cleanup verification failed: "+tag)
        after=inspect(c)
        def identity(rows):
            fields=("slug","id","ezbr_sha256","verify_jwt","status","entrypoint_path")
            for f in rows:
                if any(f.get(k) is None for k in fields):
                    raise RuntimeError("Core identity evidence incomplete")
            return sorted(tuple(f[k] for k in fields) for f in rows)
        if identity(after)!=identity(baseline):
            raise RuntimeError("Core identity or deployed artifact changed")
        if sorted((f["slug"],f.get("version")) for f in after)!=sorted((f["slug"],f.get("version")) for f in baseline):
            print("NOTE: core version counters changed; artifact identity unchanged",flush=True)
        print("PASS: temporary resources removed; core artifact identity unchanged",flush=True)

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project-ref",required=True)
    parser.add_argument("--apply-probe",action="store_true")
    args=parser.parse_args()
    try:
        token=getpass.getpass("Supabase access token: ").strip()
        if not token: raise RuntimeError("Missing token")
        c=Client(token,args.project_ref)
        if args.apply_probe:
            run(c)
        else:
            inspect(c)
            print('PASS: read-only inspection; live probe skipped')
    except Exception as e:
        print("FAIL:",str(e) if isinstance(e,RuntimeError) else type(e).__name__)
        raise SystemExit(1)
