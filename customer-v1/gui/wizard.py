"""C03-01 Chinese GUI prototype. No network calls or credential persistence."""
import sys
import secrets
import html
from setup_guides import GUIDES, META_STEPS, THREADS_STEPS, TELEGRAM_STEPS
import re
from account_discovery import discover_meta, discover_threads, discover_telegram, telegram_bot_username

from PySide6.QtWidgets import (QApplication,QWidget,QHBoxLayout,QVBoxLayout,QLabel,
    QListWidget,QStackedWidget,QPushButton,QLineEdit,QFormLayout,QMessageBox,QScrollArea,QTextBrowser,QInputDialog)
from PySide6.QtCore import Qt, QThread, Signal, QUrl
from PySide6.QtGui import QDesktopServices

class DiscoveryTask(QThread):
    result=Signal(object)
    def __init__(self,fn,token,parent=None):
        super().__init__(parent);self.fn=fn;self.token=token
    def run(self):
        try: self.result.emit((True,self.fn(self.token)))
        except (ValueError,RuntimeError) as e: self.result.emit((False,str(e)))
        except Exception: self.result.emit((False,'帳號讀取失敗'))
        finally: self.token=''


from project_check import check_project
from install_service import install, validate, KEYS
from platform_setup import prepare

class SetupTask(QThread):
    result=Signal(object)
    def __init__(self,ref,token,values,anon,apply,parent=None):
        super().__init__(parent);self.args=(ref,token,values,anon,apply)
    def run(self):
        try: self.result.emit((True,prepare(*self.args)))
        except (ValueError,RuntimeError) as e: self.result.emit((False,str(e)))
        except Exception: self.result.emit((False,'設定失敗；請檢查遠端狀態'))
        finally: self.args=()


class InstallTask(QThread):
    result=Signal(object)
    def __init__(self,ref,token,values,parent=None):
        super().__init__(parent);self.ref=ref;self.token=token;self.values=values
    def run(self):
        try: self.result.emit((True,install(self.ref,self.token,self.values)))
        except (ValueError,RuntimeError) as e: self.result.emit((False,str(e)))
        except Exception: self.result.emit((False,"安裝失敗，請檢查遠端狀態"))
        finally: self.token="";self.values.clear()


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
("安裝確認","請確認專案與憑證，安裝前需再次確認。",[]),
("自動部署","經確認後部署核心及寫入憑證，不啟用排程。",[]),
("功能驗收","正式版將逐項驗收七項功能。",[]),
("完成安裝","核心部署不代表七項功能已驗收。",[])]
class Wizard(QWidget):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("AI 社群自動化｜中文安裝精靈（候選版）")
        self.resize(1050,740)
        layout=QHBoxLayout(self)
        self.nav=QListWidget()
        self.nav.setFixedWidth(180)
        layout.addWidget(self.nav)
        right=QVBoxLayout()
        layout.addLayout(right,1)
        notice=QLabel("候選安裝版｜預設關閉發送及排程")
        notice.setStyleSheet("color:#a65b00;font-weight:bold;padding:10px")
        right.addWidget(notice)
        self.stack=QStackedWidget()
        right.addWidget(self.stack,1)
        self.fields=[]
        self.guide_views={}
        self.extra_steps={}
        self.extra_controls={}
        self.named_fields={}
        self.project_fields=[]
        self.social_fields=[]
        self.verified=False
        self.task=None
        for i,(title,desc,fields) in enumerate(PAGES):
            self.nav.addItem(f"{i+1:02d}  {title}")
            page=QWidget()
            v=QVBoxLayout(page)
            heading=QLabel(title)
            heading.setStyleSheet("font-size:24px;font-weight:bold;color:#174b80")
            v.addWidget(heading)
            label=QLabel(desc);label.setWordWrap(True);v.addWidget(label)
            if i in GUIDES:
                guide_title,steps,links=GUIDES[i]
                guide=QTextBrowser();guide.setOpenExternalLinks(True)
                guide.setHtml('<h3>'+html.escape(guide_title)+'</h3><p>'+html.escape(steps).replace('\n','<br>')+'</p>'+''.join('<p><a href="'+html.escape(url,quote=True)+'">'+html.escape(label)+'</a></p>' for label,url in links))
                guide.setMinimumHeight(180);v.addWidget(guide,1);self.guide_views[i]=guide
                if i==3:
                    self.meta_step=0
                    controls=QHBoxLayout()
                    self.meta_prev=QPushButton('上一教學步驟');self.meta_next=QPushButton('下一教學步驟')
                    self.meta_prev.clicked.connect(lambda:self.change_meta_step(-1));self.meta_next.clicked.connect(lambda:self.change_meta_step(1))
                    controls.addWidget(self.meta_prev);controls.addWidget(self.meta_next);v.addLayout(controls)
                    self.change_meta_step(0)
                if i in (4,5):
                    self.extra_steps[i]=0
                    controls=QHBoxLayout()
                    prev=QPushButton('上一教學步驟');nxt=QPushButton('下一教學步驟')
                    prev.clicked.connect(lambda checked=False,p=i:self.change_extra_step(p,-1))
                    nxt.clicked.connect(lambda checked=False,p=i:self.change_extra_step(p,1))
                    controls.addWidget(prev);controls.addWidget(nxt);v.addLayout(controls)
                    self.extra_controls[i]=(prev,nxt)
                    self.change_extra_step(i,0)
            form=QFormLayout()
            for name,secret in fields:
                field=QLineEdit()
                field.setPlaceholderText("請輸入資料")
                field.setReadOnly(False)
                if i in (3,4,5): self.social_fields.append(field)
                if i==2:
                    field.setPlaceholderText("請輸入專案資料")
                    self.project_fields.append(field)
                if secret: field.setEchoMode(QLineEdit.EchoMode.Password)
                self.named_fields[name]=field
                if name in ('Webhook Verify Token','Webhook Secret'):
                    line=QHBoxLayout();line.addWidget(field)
                    gen=QPushButton('產生安全金鑰');gen.clicked.connect(lambda checked=False,f=field:f.setText(secrets.token_urlsafe(32)));line.addWidget(gen)
                    form.addRow(name,line)
                else: form.addRow(name,field)
                self.fields.append(field)
            v.addLayout(form)
            if i==3:
                self.meta_user=QLineEdit();self.meta_user.setEchoMode(QLineEdit.EchoMode.Password);self.meta_user.setPlaceholderText('貼上 Facebook 使用者 Token（Graph API Explorer）');v.addWidget(self.meta_user)
                button=QPushButton('讀取粉專及綁定 IG');button.clicked.connect(lambda:self.discover('meta'));v.addWidget(button)
                copyrow=QHBoxLayout()
                for label,kind in [('複製 Callback URL','url'),('複製 Verify Token','token')]:
                    btn=QPushButton(label);btn.clicked.connect(lambda checked=False,k=kind:self.copy_meta(k));copyrow.addWidget(btn)
                v.addLayout(copyrow)
            if i==4:
                button=QPushButton('驗證 Threads 帳號');button.clicked.connect(lambda:self.discover('threads'));v.addWidget(button)
            if i==5:
                openbot=QPushButton('開啟自己的 Bot');openbot.clicked.connect(lambda:self.discover('bot'));v.addWidget(openbot)
                button=QPushButton('取得私人聊天室及管理者 ID');button.clicked.connect(lambda:self.discover('telegram'));v.addWidget(button)
            if i in (3,4,5):
                status=QLabel('尚未讀取帳號');status.setWordWrap(True);v.addWidget(status)
                if not hasattr(self,'discovery_status'):self.discovery_status={}
                self.discovery_status[{3:'meta',4:'threads',5:'telegram'}[i]]=status
            if i==2:
                self.check_button=QPushButton('驗證 Supabase 專案（唯讀）')
                self.check_button.clicked.connect(self.start_check)
                v.addWidget(self.check_button)
                self.check_status=QLabel('尚未驗證');self.check_status.setWordWrap(True);v.addWidget(self.check_status)
                for field in self.project_fields: field.textChanged.connect(self.invalidate)
            if i==7:
                self.install_button=QPushButton("開始核心安裝");self.install_button.setEnabled(False);v.addWidget(self.install_button)
                self.install_button.clicked.connect(self.start_install)
                self.install_status=QLabel("尚未安裝");self.install_status.setWordWrap(True);v.addWidget(self.install_status)
            if i==8:
                self.anon=QLineEdit();self.anon.setEchoMode(QLineEdit.EchoMode.Password);self.anon.setPlaceholderText("客戶 legacy anon JWT");v.addWidget(self.anon)
                for title,apply in [("四平台唯讀驗證",False),("設定 Telegram Webhook 與停用排程",True)]:
                    button=QPushButton(title);button.clicked.connect(lambda checked=False,a=apply:self.start_setup(a));v.addWidget(button)
                self.setup_status=QLabel("尚未驗證");self.setup_status.setWordWrap(True);v.addWidget(self.setup_status)
            if i not in GUIDES: v.addStretch()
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
    def change_extra_step(self,page,delta):
        steps={4:THREADS_STEPS,5:TELEGRAM_STEPS}[page]
        index=max(0,min(len(steps)-1,self.extra_steps[page]+delta));self.extra_steps[page]=index
        title,body,links=steps[index]
        self.guide_views[page].setHtml('<h3>'+html.escape(title)+'</h3><p>'+html.escape(body)+'</p>'+''.join('<p><a href="'+html.escape(url,quote=True)+'">'+html.escape(label)+'</a></p>' for label,url in links))
        prev,nxt=self.extra_controls[page];prev.setEnabled(index>0);nxt.setEnabled(index<len(steps)-1)
    def change_meta_step(self,delta):
        self.meta_step=max(0,min(len(META_STEPS)-1,self.meta_step+delta))
        title,steps,links=META_STEPS[self.meta_step]
        self.guide_views[3].setHtml('<h3>'+html.escape(title)+'</h3><p>'+html.escape(steps)+'</p>'+''.join('<p><a href="'+html.escape(url,quote=True)+'">'+html.escape(label)+'</a></p>' for label,url in links))
        self.meta_prev.setEnabled(self.meta_step>0);self.meta_next.setEnabled(self.meta_step<len(META_STEPS)-1)
    def copy_meta(self,kind):
        if kind=='url':
            ref=self.project_fields[0].text().strip()
            if not self.verified or not re.fullmatch(r'[a-z0-9]{20}',ref):
                QMessageBox.warning(self,'尚未驗證','請先驗證 Supabase 專案');return
            value='https://'+ref+'.supabase.co/functions/v1/social-webhook'
        else:
            value=self.named_fields['Webhook Verify Token'].text()
            if not value:
                QMessageBox.warning(self,'尚未產生','請先產生驗證金鑰');return
        QApplication.clipboard().setText(value)
        self.discovery_status['meta'].setText('已複製；請貼到自己的 Meta 後台，勿分享金鑰')
    def discover(self,kind):
        if self.task and self.task.isRunning():return
        fn,field={'meta':(discover_meta,self.meta_user),'threads':(discover_threads,self.named_fields['Threads Access Token']),'telegram':(discover_telegram,self.named_fields['Bot Token']),'bot':(telegram_bot_username,self.named_fields['Bot Token'])}[kind]
        for f in self.fields+[self.meta_user,self.anon]:f.setEnabled(False)
        self.task=DiscoveryTask(fn,field.text().strip(),self)
        self.task.result.connect(lambda r:self.show_discovery(kind,r))
        self.task.finished.connect(self.finish_discovery)
        self.task.start()
    def finish_discovery(self):
        for f in self.fields+[self.meta_user,self.anon]:f.setEnabled(True)
        self.meta_user.clear()
    def show_discovery(self,kind,result):
        ok,data=result;status=self.discovery_status['telegram' if kind=='bot' else kind]
        if not ok:status.setText(data);return
        if kind=='bot':
            if QMessageBox.question(self,'確認機器人','開啟 @'+data+'？')==QMessageBox.StandardButton.Yes:
                opened=QDesktopServices.openUrl(QUrl('https://t.me/'+data))
                status.setText('請在 Bot 按 Start 並傳送訊息' if opened else '無法開啟瀏覽器，請在 Telegram 搜尋 @'+data)
            return
        if kind=='threads':status.setText('帳號：'+data);return
        labels=[r['label']+' ('+r['Facebook Page ID']+')' for r in data] if kind=='meta' else [name+' ('+uid+')' for uid,name in data.items()]
        selected,accepted=QInputDialog.getItem(self,'確認帳號','請選擇自己的帳號',labels,0,False)
        if not accepted:return
        index=labels.index(selected)
        if kind=='meta':
            for key,value in data[index].items():
                if key!='label':self.named_fields[key].setText(value)
            self.named_fields['Webhook Verify Token'].setText(secrets.token_urlsafe(32))
        else:
            uid=list(data)[index]
            for key in ('管理者 ID','Chat ID'):self.named_fields[key].setText(uid)
            self.named_fields['Webhook Secret'].setText(secrets.token_urlsafe(32))
        status.setText('已選擇：'+selected+'；仍須完整授權驗收')
    def start_setup(self,apply):
        if self.task and self.task.isRunning(): return
        if not self.verified: self.setup_status.setText("請先重新驗證 Supabase");return
        ref,token=(f.text().strip() for f in self.project_fields)
        values=dict(zip(KEYS,(f.text().strip() for f in self.social_fields)))
        if apply and QMessageBox.question(self,"確認設定","將設定 Telegram Webhook 並建立停用排程，確定？")!=QMessageBox.StandardButton.Yes:return
        for f in self.fields+[self.anon]: f.setEnabled(False)
        self.task=SetupTask(ref,token,values,self.anon.text().strip(),apply,parent=self)
        self.task.result.connect(lambda r:self.setup_status.setText(r[1]))
        self.task.finished.connect(self.finish_setup)
        self.task.start()
    def finish_setup(self):
        for f in self.fields+[self.anon]: f.setEnabled(True)
        self.anon.clear()
    def invalidate(self,*args):
        self.verified=False
        self.check_status.setText("資料已變更，請重新驗證")
        if hasattr(self,"install_button"): self.install_button.setEnabled(False)
    def start_install(self):
        if not self.verified or (self.task and self.task.isRunning()): return
        ref,token=(f.text().strip() for f in self.project_fields)
        values=dict(zip(KEYS,(f.text().strip() for f in self.social_fields)))
        try: validate(ref,token,values)
        except ValueError as e: self.install_status.setText(str(e));return
        if QMessageBox.question(self,"確認安裝","將寫入客戶專案 "+ref+"，不啟用發送及排程。確定？")!=QMessageBox.StandardButton.Yes: return
        for f in self.fields: f.setEnabled(False)
        self.install_button.setEnabled(False);self.check_button.setEnabled(False)
        self.install_status.setText("安裝中…")
        self.task=InstallTask(ref,token,values,parent=self)
        self.task.result.connect(self.show_install)
        self.task.finished.connect(self.finish_install)
        self.task.start()
    def show_install(self,result):
        self.install_status.setText(result[1])
    def finish_install(self):
        for f in self.fields: f.setEnabled(True)
        self.verified=False
        self.check_button.setEnabled(True)
        self.check_status.setText("請重新驗證專案")
        # Retain masked values in memory for the next setup step; clear on close.
    def start_check(self):
        if self.task and self.task.isRunning(): return
        self.verified=False
        self.install_button.setEnabled(False)
        self.check_button.setEnabled(False)
        for field in self.project_fields: field.setEnabled(False)
        self.check_status.setText("驗證中…")
        self.task=ProjectTask(*(f.text().strip() for f in self.project_fields),parent=self)
        self.task.result.connect(self.show_result)
        self.task.finished.connect(self.finish_check)
        self.task.start()
    def show_result(self,result):
        self.verified=isinstance(result,dict)
        self.check_status.setText("專案："+result["name"]+"｜Functions："+str(result["functions"])+"｜唯讀驗證成功" if isinstance(result,dict) else result)
    def finish_check(self):
        self.install_button.setEnabled(self.verified)
        self.check_button.setEnabled(True)
        for field in self.project_fields: field.setEnabled(True)
    def closeEvent(self,event):
        if self.task and self.task.isRunning():
            event.ignore()
            return
        for field in self.fields: field.clear()
        self.anon.clear()
        self.meta_user.clear()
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
