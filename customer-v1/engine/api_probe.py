"""Isolated Management API probe. No production access."""
import getpass
import json
import secrets
import urllib.request
import urllib.error
import uuid

REF = "fquoesyljvgoctyrhdyw"
BASE = "https://api.supabase.com/v1/projects/" + REF

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

class Client:
    def __init__(self, token):
        self.token = token
        self.opener = urllib.request.build_opener(NoRedirect())
    def call(self, method, path="", data=None):
        if path not in ("", "/secrets", "/database/query", "/functions"):
            raise ValueError("Endpoint not allowed")
        req = urllib.request.Request(BASE + path,
            data=None if data is None else json.dumps(data).encode(),
            headers={"Authorization": "Bearer " + self.token,
                     "Content-Type": "application/json"}, method=method)
        try:
            with self.opener.open(req, timeout=30) as res:
                raw = res.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"{method} {path}: HTTP {e.code}") from None
        except (urllib.error.URLError, TimeoutError):
            raise RuntimeError("Network error; remote state unknown") from None

def run(c):
    project = c.call("GET")
    if project.get("id") != REF or project.get("name") != "social-customer-v1-test" or project.get("status") != "ACTIVE_HEALTHY":
        raise RuntimeError("Project guard failed")
    rows = c.call("POST", "/database/query", {"query": "select (select enabled from public.social_reply_switch) as reply_enabled, (select enabled from public.social_notification_switch) as notify_enabled, (select count(*) from cron.job where active) as active_jobs"})
    if not isinstance(rows,list) or len(rows)!=1 or rows[0].get("reply_enabled") is not False or rows[0].get("notify_enabled") is not False or rows[0].get("active_jobs") != 0:
        raise RuntimeError("Safety guard failed")
    functions = c.call("GET", "/functions")
    if not {"social-admin","social-webhook","social-worker"}.issubset({f.get("slug") for f in functions if f.get("status")=="ACTIVE"}):
        raise RuntimeError("Missing active functions")
    print("PASS: project, database guards, function inventory")
    existing = c.call("GET", "/secrets")
    name = "CUSTOMER_API_PROBE_" + uuid.uuid4().hex.upper()
    if any(x.get("name")==name for x in existing):
        raise RuntimeError("Probe name collision")
    value = secrets.token_hex(32)
    try:
        for _ in range(2):
            c.call("POST", "/secrets", [{"name":name,"value":value}])
            found = [x for x in c.call("GET", "/secrets") if x.get("name")==name]
            if len(found)!=1:
                raise RuntimeError("Secret inventory mismatch")
        print("PASS: secret create and repeated upsert (name inventory only)")
    finally:
        c.call("DELETE", "/secrets", [name])
        if any(x.get("name")==name for x in c.call("GET", "/secrets")):
            raise RuntimeError("Probe cleanup failed")
        print("PASS: probe cleanup")

if __name__ == "__main__":
    try:
        token = getpass.getpass("Supabase access token: ").strip()
        if not token:
            raise RuntimeError("Missing token")
        run(Client(token))
    except Exception as e:
        print("FAIL:", str(e) if isinstance(e, RuntimeError) else type(e).__name__)
        raise SystemExit(1)
