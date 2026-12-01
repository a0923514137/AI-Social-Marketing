import unittest
from unittest.mock import patch
import io, zipfile
import deploy_engine as d
import api_probe as a
from resume import EXPECTED, FUNCTIONS

class Fake:
    def __init__(self):
        self.fs=[]
        self.fp=d.SCHEMA
        self.active=0
        self.secret={}
        self.project_ref='abcdefghijklmnopqrst'
        self.id=self.project_ref
    def call(self,method,path="",data=None):
        if path=="": return {"id":self.id,"name":"social-customer-v1-test","status":"ACTIVE_HEALTHY"}
        if path=="/functions": return list(self.fs)
        if path=="/database/query":
            q=data["query"]
            if "to_regclass" in q: return [{"available":True}]
            if "select version,migration" in q: return [{"version":1,"migration":"customer-v1-init"}]
            if q.startswith("select count(*) as active_jobs"): return [{"active_jobs":self.active}]
            if q==d.FINGERPRINT_SQL: return [{"fingerprint":self.fp}]
            if "pg_tables" in q: return [{"tablename":x} for x in EXPECTED]
            return [{"reply_enabled":False,"notify_enabled":False,"active_jobs":self.active}]
        if path=="/secrets":
            if method=="POST":
                for x in data: self.secret[x["name"]]=x["value"]
            if method=="DELETE":
                for x in data: self.secret.pop(x,None)
            return [{"name":x} for x in self.secret]
        raise AssertionError(path)
    def deploy(self,c,n,payload):
        self.fs.append({"slug":n,"status":"ACTIVE","verify_jwt":FUNCTIONS[n]})

class Integration(unittest.TestCase):
    def test_bundles(self):
        for n in FUNCTIONS:
            with zipfile.ZipFile(io.BytesIO(d.bundle(n))) as z:
                self.assertIn(n+"/index.ts",z.namelist())
    def test_dry_run(self):
        c=Fake()
        with patch.object(d,"deploy") as send:
            self.assertEqual(len(d.run(c)),3)
            send.assert_not_called()
    def test_resume(self):
        c=Fake()
        with patch.object(d,"deploy",side_effect=c.deploy) as send:
            self.assertEqual(len(d.run(c,True)),3)
            self.assertEqual(d.run(c,True),())
            self.assertEqual(send.call_count,3)
    def test_schema_guard(self):
        c=Fake(); c.fp="bad"
        with patch.object(d,"deploy") as send:
            with self.assertRaises(RuntimeError): d.run(c,True)
            send.assert_not_called()
    def test_active_guard(self):
        c=Fake(); c.active=1
        with patch.object(d,"deploy") as send:
            with self.assertRaises(RuntimeError): d.run(c,True)
            send.assert_not_called()
    def test_project_guard(self):
        c=Fake(); c.id="wrong"
        with self.assertRaises(RuntimeError): d.run(c,True)
    def test_secret_cleanup(self):
        c=Fake()
        for n in FUNCTIONS: c.deploy(c,n,b"")
        a.run(c,write_probe=True)
        self.assertEqual(c.secret,{})
    def test_interruption(self):
        c=Fake()
        def interrupted(client,n,payload):
            c.deploy(client,n,payload)
            raise RuntimeError("simulated lost response")
        with patch.object(d,"deploy",side_effect=interrupted):
            with self.assertRaises(RuntimeError): d.run(c,True)
        with patch.object(d,"deploy",side_effect=c.deploy) as send:
            self.assertEqual(len(d.run(c,True)),2)
            self.assertEqual(send.call_count,2)
