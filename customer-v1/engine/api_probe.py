"""Scoped Supabase Management API probe for an explicitly selected customer project."""
import argparse
import getpass
import json
import re
import secrets
import urllib.error
import urllib.request
import uuid


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Client:
    def __init__(self, token, project_ref):
        if not re.fullmatch(r"[a-z0-9]{20}", project_ref):
            raise ValueError("Invalid Supabase project ref")
        self.project_ref = project_ref
        self.base = "https://api.supabase.com/v1/projects/" + project_ref
        self.token = token
        self.opener = urllib.request.build_opener(NoRedirect())

    def call(self, method, path="", data=None):
        allowed = {
            "": {"GET"},
            "/secrets": {"GET", "POST", "DELETE"},
            "/database/query": {"POST"},
            "/functions": {"GET"},
        }
        if path not in allowed or method not in allowed[path]:
            raise ValueError("Endpoint or method not allowed")
        req = urllib.request.Request(
            self.base + path,
            data=None if data is None else json.dumps(data).encode(),
            headers={"Authorization": "Bearer " + self.token,
                     "Content-Type": "application/json"},
            method=method,
        )
        try:
            with self.opener.open(req, timeout=30) as res:
                raw = res.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"{method} {path}: HTTP {e.code}") from None
        except (urllib.error.URLError, TimeoutError):
            raise RuntimeError("Network error; remote state unknown") from None


def run(c, expected_name=None, write_probe=False):
    project = c.call("GET")
    if not isinstance(project, dict) or project.get("id") != c.project_ref:
        raise RuntimeError("Project identity guard failed")
    if expected_name and project.get("name") != expected_name:
        raise RuntimeError("Project name guard failed")
    if project.get("status") != "ACTIVE_HEALTHY":
        raise RuntimeError("Project is not healthy")
    print("PASS: selected project identity and health")

    rows = c.call("POST", "/database/query", {
        "query": "select (select enabled from public.social_reply_switch) as reply_enabled, "
                 "(select enabled from public.social_notification_switch) as notify_enabled, "
                 "(select count(*) from cron.job where active) as active_jobs"
    })
    if (not isinstance(rows, list) or len(rows) != 1
            or rows[0].get("reply_enabled") is not False
            or rows[0].get("notify_enabled") is not False
            or rows[0].get("active_jobs") != 0):
        raise RuntimeError("Safety guard failed")
    functions = c.call("GET", "/functions")
    if not isinstance(functions, list) or not {
        "social-admin", "social-webhook", "social-worker"
    }.issubset({f.get("slug") for f in functions
                if isinstance(f, dict) and f.get("status") == "ACTIVE"}):
        raise RuntimeError("Missing active functions")
    print("PASS: database guards and function inventory")

    if not write_probe:
        print("PASS: read-only probe; secret write skipped")
        return

    existing = c.call("GET", "/secrets")
    name = "CUSTOMER_API_PROBE_" + uuid.uuid4().hex.upper()
    if any(x.get("name") == name for x in existing):
        raise RuntimeError("Probe name collision")
    value = secrets.token_hex(32)
    created = False
    try:
        for _ in range(2):
            # Attempt cleanup even if the API reports an ambiguous write failure.
            created = True
            c.call("POST", "/secrets", [{"name": name, "value": value}])
            found = [x for x in c.call("GET", "/secrets") if x.get("name") == name]
            if len(found) != 1:
                raise RuntimeError("Secret inventory mismatch")
        print("PASS: secret create and repeated upsert (name inventory only)")
    finally:
        if created:
            c.call("DELETE", "/secrets", [name])
            if any(x.get("name") == name for x in c.call("GET", "/secrets")):
                raise RuntimeError("Probe cleanup failed")
            print("PASS: probe cleanup")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project-ref", required=True,
                        help="Explicit customer Supabase project ref")
    parser.add_argument("--expected-name",
                        help="Optional additional project name guard")
    parser.add_argument("--write-probe", action="store_true",
                        help="Explicitly allow temporary secret create/upsert/delete")
    args = parser.parse_args()
    try:
        token = getpass.getpass("Supabase access token: ").strip()
        if not token:
            raise RuntimeError("Missing token")
        run(Client(token, args.project_ref), args.expected_name, args.write_probe)
    except Exception as e:
        print("FAIL:", str(e) if isinstance(e, RuntimeError) else type(e).__name__)
        raise SystemExit(1)
