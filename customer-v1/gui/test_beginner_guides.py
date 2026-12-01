import unittest
from unittest.mock import patch
from setup_guides import THREADS_STEPS, TELEGRAM_STEPS
from account_discovery import telegram_bot_username

class BeginnerTests(unittest.TestCase):
    def test_steps(self):
        for steps in (THREADS_STEPS,TELEGRAM_STEPS):
            self.assertEqual(len(steps),6)
            for i,(title,body,links) in enumerate(steps,1):
                self.assertTrue(title.startswith(str(i)+"/6"))
                self.assertTrue(body)
                self.assertTrue(all(url.startswith("https://") for _,url in links))
    @patch("account_discovery.call")
    def test_bot(self,call):
        call.return_value={"ok":True,"result":{"is_bot":True,"username":"my_test_bot"}}
        self.assertEqual(telegram_bot_username("123:abc"),"my_test_bot")
    @patch("account_discovery.call")
    def test_invalid_bot(self,call):
        call.return_value={"ok":True,"result":{"is_bot":False,"username":"my_test_bot"}}
        with self.assertRaises(RuntimeError):telegram_bot_username("123:abc")
