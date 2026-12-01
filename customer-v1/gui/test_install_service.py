import unittest
from unittest.mock import patch
from install_service import validate, install, KEYS

class InstallTests(unittest.TestCase):
    def setUp(self):
        self.ref="abcdefghijklmnopqrst"
        self.values=dict.fromkeys(KEYS,"123")
    def test_valid(self):
        validate(self.ref,"token",self.values)
    def test_missing(self):
        with self.assertRaises(ValueError): validate(self.ref,"token",{})
    def test_protected(self):
        with self.assertRaises(ValueError): validate("vnvrkbeyrhatbnjhglmv","token",self.values)
    @patch("install_service.run")
    @patch("install_service.Client")
    def test_no_overwrite(self,client,run):
        client.return_value.call.return_value=[{"name":"FB_PAGE_ID"}]
        with self.assertRaises(RuntimeError): install(self.ref,"token",self.values)
        run.assert_called_once_with(client.return_value)
