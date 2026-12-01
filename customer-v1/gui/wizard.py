"""C03-01 Chinese GUI prototype. No network calls or credential persistence."""
import sys
from PySide6.QtWidgets import (QApplication,QWidget,QHBoxLayout,QVBoxLayout,QLabel,
    QListWidget,QStackedWidget,QPushButton,QLineEdit,QFormLayout,QMessageBox)
from PySide6.QtCore import Qt

PAGES=[
("歡迎使用","七項核心功能：FB／IG 自動回覆、Threads 掃描及回覆、三平台通知、Telegram 管理、共用關鍵字。",[]),
("環境檢查","正式版將檢查 Windows、網路與 API 連線。",[]),
("Supabase","請使用客戶自己的專案與限定權限 Token。",[("專案 Reference",False),("Access Token",True)]),
("Facebook／IG","須完成 Meta 應用程式及帳號授權。",[("Facebook Page ID",False),("Page Access Token",True),("Meta App Secret",True),("Webhook Verify Token",True),("IG Business ID",False),("IG Username",False),("IG Access Token",True)]),
("Threads","使用自己的 Threads 帳號授權。",[("Threads Access Token",True)]),
("Telegram","僅限管理者使用。",[("Bot Token",True),("管理者 ID",False),("Chat ID",False),("Webhook Secret",True)]),
("安裝確認","目前為介面原型，尚未執行憑證驗證。",[]),
("自動部署","部署功能尚未開放，不會修改雲端資源。",[]),
("功能驗收","正式版將逐項驗收七項功能。",[]),
("完成安裝","原型展示完成，不代表系統已安裝。",[])]
class Wizard(QWidget):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("AI 社群自動化｜中文安裝精靈（原型）")
        self.resize(900,620)
        layout=QHBoxLayout(self)
        self.nav=QListWidget()
        self.nav.setFixedWidth(180)
        layout.addWidget(self.nav)
        right=QVBoxLayout()
        layout.addLayout(right,1)
        notice=QLabel("介面原型｜請勿輸入真實憑證｜部署未開放")
        notice.setStyleSheet("color:#a65b00;font-weight:bold;padding:10px")
        right.addWidget(notice)
        self.stack=QStackedWidget()
        right.addWidget(self.stack,1)
        self.fields=[]
        for i,(title,desc,fields) in enumerate(PAGES):
            self.nav.addItem(f"{i+1:02d}  {title}")
            page=QWidget()
            v=QVBoxLayout(page)
            heading=QLabel(title)
            heading.setStyleSheet("font-size:24px;font-weight:bold;color:#174b80")
            v.addWidget(heading)
            label=QLabel(desc);label.setWordWrap(True);v.addWidget(label)
            form=QFormLayout()
            for name,secret in fields:
                field=QLineEdit()
                field.setPlaceholderText("僅供介面展示")
                field.setReadOnly(True)
                if secret: field.setEchoMode(QLineEdit.EchoMode.Password)
                form.addRow(name,field)
                self.fields.append(field)
            v.addLayout(form)
            if i==7:
                b=QPushButton("開始安裝（尚未開放）");b.setEnabled(False);v.addWidget(b)
            v.addStretch()
            self.stack.addWidget(page)
        self.nav.addItem("維護中心")
        page=QWidget();v=QVBoxLayout(page)
        v.addWidget(QLabel("維護中心｜功能尚未串接"))
        for name in ["健康檢查","重新授權","一鍵修復","備份與還原","版本更新","錯誤診斷","暫停系統","解除安裝","使用教學"]:
            b=QPushButton(name);b.setEnabled(False);v.addWidget(b)
        v.addStretch();self.stack.addWidget(page)
        buttons=QHBoxLayout()
        self.back=QPushButton("上一步");self.next=QPushButton("下一步")
        buttons.addWidget(self.back);buttons.addStretch();buttons.addWidget(self.next);right.addLayout(buttons)
        self.back.clicked.connect(lambda:self.nav.setCurrentRow(max(0,self.nav.currentRow()-1)))
        self.next.clicked.connect(lambda:self.nav.setCurrentRow(min(self.stack.count()-1,self.nav.currentRow()+1)))
        self.nav.currentRowChanged.connect(self.change)
        self.nav.setCurrentRow(0)
    def change(self,i):
        self.stack.setCurrentIndex(i)
        self.back.setEnabled(i>0)
        self.next.setEnabled(i<self.stack.count()-1)

if __name__=="__main__":
    app=QApplication(sys.argv)
    app.setStyle("Fusion")
    w=Wizard();w.show()
    sys.exit(app.exec())
