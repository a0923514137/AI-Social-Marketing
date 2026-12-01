import unittest
from unittest.mock import patch
from account_discovery import discover_meta, discover_telegram, discover_threads

class DiscoveryTests(unittest.TestCase):
    @patch("account_discovery.call")
    def test_meta(self,call):
        call.return_value={"data":[{"id":"1","name":"page","access_token":"test","instagram_business_account":{"id":"2","username":"ig"}}]}
        self.assertEqual(discover_meta("test")[0]["IG Business ID"],"2")
    @patch("account_discovery.call")
    def test_telegram(self,call):
        call.side_effect=[{"ok":True,"result":{"url":""}},{"ok":True,"result":[{"message":{"from":{"id":1},"chat":{"type":"private","id":1}}}]}]
        self.assertEqual(discover_telegram("123:abc"),{"1":"1"})
    @patch("account_discovery.call")
    def test_threads(self,call):
        call.return_value={"id":"1","username":"test"}
        self.assertEqual(discover_threads("test"),"test / 1")
