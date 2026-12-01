import unittest
from resume import classify, missing_functions, EXPECTED, REF

class ResumeTests(unittest.TestCase):
    def test_fresh(self):
        self.assertEqual(classify(REF, [], []), "fresh")
    def test_wrong_project(self):
        with self.assertRaises(ValueError): classify("other", [], [])
    def test_partial(self):
        with self.assertRaises(ValueError): classify(REF, ["social_keywords"], [])
    def test_unverified(self):
        with self.assertRaises(ValueError): classify(REF, EXPECTED, [])
    def test_resume(self):
        self.assertEqual(classify(REF, EXPECTED, [], True), "resume")
    def test_wrong_jwt(self):
        with self.assertRaises(ValueError): classify(REF, EXPECTED,[{"slug":"social-worker","status":"ACTIVE","verify_jwt":False}],True)
    def test_missing(self):
        self.assertEqual(len(missing_functions([])),3)

if __name__ == "__main__":
    unittest.main()
