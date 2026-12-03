import io
import unittest
from extract_arsenal import extract

P = 'COPY public.vip_passwords (month, hash, enabled, version) FROM stdin;\n2026-12\tfakehash\tt\tv1\n\\.\n'
R = 'COPY "public"."vip_resources" ("id", "title", "content", "published", "category") FROM stdin;\n00000000-0000-4000-8000-000000000001\t教學\tline\\nnext\tt\ttutorial\n\\.\n'

class ExtractionTests(unittest.TestCase):
    def test_allowlist(self):
        sql, counts = extract(io.StringIO(P + 'COPY public.social_credentials (secret) FROM stdin;\nDO_NOT_COPY\n\\.\n' + R))
        self.assertEqual(counts, {'vip_passwords':1,'vip_resources':1})
        self.assertNotIn('DO_NOT_COPY',sql)
        self.assertIn('line\\nnext',sql)
        self.assertTrue(sql.endswith('COMMIT;\n'))
        self.assertIn('Target must be empty',sql)
    def test_missing(self):
        with self.assertRaises(ValueError): extract(io.StringIO(P))
    def test_truncated(self):
        with self.assertRaises(ValueError): extract(io.StringIO(P+R[:-3]))
    def test_duplicate(self):
        with self.assertRaises(ValueError): extract(io.StringIO(P+P+R))
    def test_bad_columns(self):
        with self.assertRaises(ValueError): extract(io.StringIO(P.replace('hash,','wrong,')+R))
    def test_bad_fields(self):
        with self.assertRaises(ValueError): extract(io.StringIO(P.replace('\tv1','')+R))
    def test_insert_format(self):
        with self.assertRaises(ValueError): extract(io.StringIO('INSERT INTO public.vip_passwords VALUES (1);'))
    def test_empty_password(self):
        with self.assertRaises(ValueError): extract(io.StringIO(P.replace('2026-12\tfakehash\tt\tv1\n','')+R))

if __name__ == '__main__': unittest.main()
