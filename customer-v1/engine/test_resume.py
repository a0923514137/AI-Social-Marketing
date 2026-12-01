import unittest
from resume import classify, missing_functions, EXPECTED

REF = 'abcdefghijklmnopqrst'

class ResumeTests(unittest.TestCase):
    def test_fresh(self):
        self.assertEqual(classify(REF, [], [], expected_ref=REF), "fresh")
    def test_wrong_project(self):
        with self.assertRaises(ValueError): classify("other", [], [], expected_ref=REF)
    def test_partial(self):
        with self.assertRaises(ValueError): classify(REF, ["social_keywords"], [], expected_ref=REF)
    def test_unverified(self):
        with self.assertRaises(ValueError): classify(REF, EXPECTED, [], expected_ref=REF)
    def test_resume(self):
        self.assertEqual(classify(REF, EXPECTED, [], True, expected_ref=REF), "resume")
    def test_wrong_jwt(self):
        with self.assertRaises(ValueError): classify(REF, EXPECTED,[{"slug":"social-worker","status":"ACTIVE","verify_jwt":False}],True, expected_ref=REF)
    def test_missing(self):
        self.assertEqual(len(missing_functions([])),3)

if __name__ == "__main__":
    unittest.main()
