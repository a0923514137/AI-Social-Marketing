"""Customer GUI deployment orchestration; credentials remain in memory."""
import sys
import re
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"engine"))
from api_probe import Client
from deploy_engine import run, inspect

KEYS = ("FB_PAGE_ID","FB_PAGE_ACCESS_TOKEN","FB_APP_SECRET","FB_WEBHOOK_VERIFY_TOKEN",
        "IG_BUSINESS_ACCOUNT_ID","IG_USERNAME","INSTAGRAM_ACCESS_TOKEN","THREADS_ACCESS_TOKEN",
        "TELEGRAM_BOT_TOKEN","R53_TELEGRAM_ADMIN_ID","R53_TELEGRAM_CHAT_ID","R53_TELEGRAM_WEBHOOK_SECRET")

def validate(ref, token, values):
    if not re.fullmatch(r"[a-z0-9]{20}",ref) or ref=="vnvrkbeyrhatbnjhglmv":
        raise ValueError("專案格式錯誤或為受保護專案")
    if not token or any(x.isspace() for x in token):
        raise ValueError("Access Token 格式錯誤")
    if set(values)!=set(KEYS):
        raise ValueError("憑證欄位不完整")
    for key,value in values.items():
        if not value or any(x in value for x in "\r\n\x00"):
            raise ValueError("請確認欄位："+key)
    for key in ("FB_PAGE_ID","IG_BUSINESS_ACCOUNT_ID","R53_TELEGRAM_ADMIN_ID"):
        if not re.fullmatch(r"[0-9]+",values[key]):
            raise ValueError("ID 格式錯誤："+key)
    if not re.fullmatch(r"-?[0-9]+",values["R53_TELEGRAM_CHAT_ID"]):
        raise ValueError("Telegram Chat ID 格式錯誤")
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,256}",values["R53_TELEGRAM_WEBHOOK_SECRET"]):
        raise ValueError("Telegram Webhook Secret 格式錯誤")

def install(ref,token,values):
    validate(ref,token,values)
    c=Client(token,ref)
    run(c)
    # Never replace existing customer credentials silently.
    existing={x["name"] for x in c.call("GET","/secrets")}
    settings=dict(values,SOCIAL_SEND_ENABLED="false",SOCIAL_TELEGRAM_ENABLED="false")
    if existing.intersection(settings):
        raise RuntimeError("已有社群憑證或開關；需人工確認後續裝，未覆寫")
    run(c,apply=True,initialize=True)
    inspect(c)
    if {x["name"] for x in c.call("GET","/secrets")}.intersection(settings):
        raise RuntimeError("憑證已變更；停止寫入")
    c.call("POST","/secrets",[{"name":k,"value":v} for k,v in settings.items()])
    if not set(settings).issubset({x["name"] for x in c.call("GET","/secrets")}):
        raise RuntimeError("憑證清單驗證失敗")
    if len(inspect(c)) != 3:
        raise RuntimeError("核心 Function 清單不完整")
    return "核心部署及憑證名稱驗證完成；尚未驗證社群授權、Webhook 或排程。"
