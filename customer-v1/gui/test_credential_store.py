import os
import unittest
from credential_store import encrypt_credentials,decrypt_credentials

@unittest.skipUnless(os.name=="nt","Windows DPAPI required")
class CredentialTests(unittest.TestCase):
    def test_roundtrip(self):
        values={"token":"synthetic-test","name":"測試"}
        encrypted=encrypt_credentials(values)
        self.assertNotIn(b"synthetic-test",encrypted)
        self.assertEqual(decrypt_credentials(encrypted),values)
    def test_invalid_ciphertext(self):
        with self.assertRaises(RuntimeError):
            decrypt_credentials(b"invalid ciphertext")
    def test_randomized_ciphertext(self):
        values={"token":"synthetic"}
        self.assertNotEqual(encrypt_credentials(values),encrypt_credentials(values))
