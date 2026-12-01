"""C03-01 Chinese GUI prototype. No network calls or credential persistence."""
import sys
from PySide6.QtWidgets import (QApplication,QWidget,QHBoxLayout,QVBoxLayout,QLabel,
    QListWidget,QStackedWidget,QPushButton,QLineEdit,QFormLayout,QMessageBox)
from PySide6.QtCore import Qt, QThread, Signal
from project_check import check_project

class ProjectTask(QThread):
    result=Signal(object)
    def __init__(self,ref,token,parent=None):
        super().__init__(parent);self.ref=ref;self.token=token
    def run(self):
        try: self.result.emit(check_project(self.ref,self.token))
        except (ValueError,RuntimeError) as e: self.result.emit(str(e))
        except Exception: self.result.emit('專案驗證失敗')
        finally: self.token=''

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
        notice=QLabel("唯讀驗證版｜僅 Supabase 欄位可輸入｜部署未開放")
        notice.setStyleSheet("color:#a65b00;font-weight:bold;padding:10px")
        right.addWidget(notice)
        self.stack=QStackedWidget()
        right.addWidget(self.stack,1)
        self.fields=[]
        self.project_fields=[]
        self.task=None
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
                field.setReadOnly(i!=2)
                if i==2:
                    field.setPlaceholderText("請輸入專案資料")
                    self.project_fields.append(field)
                if secret: field.setEchoMode(QLineEdit.EchoMode.Password)
                form.addRow(name,field)
                self.fields.append(field)
            v.addLayout(form)
            if i==2:
                self.check_button=QPushButton('驗證 Supabase 專案（唯讀）')
                self.check_button.clicked.connect(self.start_check)
                v.addWidget(self.check_button)
                self.check_status=QLabel('尚未驗證');self.check_status.setWordWrap(True);v.addWidget(self.check_status)
                for field in self.project_fields: field.textChanged.connect(lambda _:self.check_status.setText('資料已變更，請重新驗證'))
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
    def start_check(self):
        if self.task and self.task.isRunning(): return
        self.check_button.setEnabled(False)
        for field in self.project_fields: field.setEnabled(False)
        self.check_status.setText("驗證中…")
        self.task=ProjectTask(*(f.text().strip() for f in self.project_fields),parent=self)
        self.task.result.connect(self.show_result)
        self.task.finished.connect(self.finish_check)
        self.task.start()
    def show_result(self,result):
        self.check_status.setText("專案："+result["name"]+"｜Functions："+str(result["functions"])+"｜唯讀驗證成功" if isinstance(result,dict) else result)
    def finish_check(self):
        self.check_button.setEnabled(True)
        for field in self.project_fields: field.setEnabled(True)
    def closeEvent(self,event):
        if self.task and self.task.isRunning():
            event.ignore()
            return
        for field in self.project_fields: field.clear()
        event.accept()
    def change(self,i):
        self.stack.setCurrentIndex(i)
        self.back.setEnabled(i>0)
        self.next.setEnabled(i<self.stack.count()-1)

if __name__=="__main__":
    app=QApplication(sys.argv)
    app.setStyle("Fusion")
    w=Wizard();w.show()
    sys.exit(app.exec())
