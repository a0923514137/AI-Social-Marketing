import unittest
from PySide6.QtWidgets import QApplication,QPushButton
from wizard import Wizard

class WizardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app=QApplication.instance() or QApplication([])
    def setUp(self):
        self.w=Wizard()
    def tearDown(self):
        self.w.close()
    def test_pages(self):
        self.assertEqual(self.w.stack.count(),11)
        for i in range(11):
            self.w.nav.setCurrentRow(i)
            self.assertEqual(self.w.stack.currentIndex(),i)
    def test_guides(self):
        self.assertEqual(set(self.w.guide_views),{2,3,4,5,8})
        for view in self.w.guide_views.values():
            self.assertTrue(view.openExternalLinks())
            self.assertIn('https://',view.toHtml())
    def test_navigation(self):
        self.assertFalse(self.w.back.isEnabled())
        self.w.next.click()
        self.assertEqual(self.w.stack.currentIndex(),1)
        self.w.back.click()
        self.assertEqual(self.w.stack.currentIndex(),0)
    def test_safe_prototype(self):
        self.assertEqual(len(self.w.project_fields),2)
        self.assertEqual(len(self.w.social_fields),12)
        self.assertTrue(all(not f.isReadOnly() for f in self.w.fields))
        self.assertFalse(self.w.install_button.isEnabled())
        for i in (7,10):
            for b in self.w.stack.widget(i).findChildren(QPushButton):
                self.assertFalse(b.isEnabled())

if __name__=="__main__":
    unittest.main()
