"""Read-only account discovery; no OAuth app registration or webhook changes."""
import re
from platform_setup import call

def discover_meta(token):
    if not token: raise ValueError("請先取得 Facebook 使用者 Access Token")
    base="https://graph.facebook.com/v22.0/"
    result=call(base+"me/accounts",token,{"fields":"id,name,access_token,instagram_business_account{id,username}","limit":100})
    rows=[]
    for p in result.get("data",[]):
        ig=p.get("instagram_business_account") or {}
        if p.get("id") and p.get("access_token") and ig.get("id") and ig.get("username"):
            rows.append({"Facebook Page ID":str(p["id"]),"Page Access Token":p["access_token"],"IG Business ID":str(ig["id"]),"IG Username":ig["username"],"IG Access Token":p["access_token"],"label":p.get("name","")+" / "+ig["username"]})
    if not rows: raise RuntimeError("找不到已綁定 IG 的粉專；請確認授權及帳號連結")
    return rows

def discover_threads(token):
    if not token: raise ValueError("請先取得 Threads Token")
    row=call("https://graph.threads.net/v1.0/me",token,{"fields":"id,username"})
    if not row.get("id"): raise RuntimeError("Threads 帳號驗證失敗")
    return str(row.get("username",""))+" / "+str(row["id"])

def discover_telegram(token):
    if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]+",token): raise ValueError("Bot Token 格式錯誤")
    base="https://api.telegram.org/bot"+token+"/"
    info=call(base+"getWebhookInfo")
    if not info.get("ok") or info.get("result",{}).get("url"): raise RuntimeError("Bot 已設定 Webhook 或無法查驗；請使用新 Bot")
    data=call(base+"getUpdates",params={"timeout":0,"limit":100})
    if not data.get("ok"): raise RuntimeError("無法讀取 Bot 訊息")
    rows={}
    for update in data.get("result",[]):
        m=update.get("message",{});u=m.get("from",{});c=m.get("chat",{})
        if c.get("type")=="private" and u.get("id") and u.get("id")==c.get("id") and not u.get("is_bot"):
            rows[str(u["id"])]=str(u.get("username") or u.get("first_name") or u["id"])
    if not rows: raise RuntimeError("請先開啟自己的 Bot 並傳送一則訊息")
    return rows

def telegram_bot_username(token):
    if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]+",token):
        raise ValueError("Bot Token 格式錯誤")
    result=call("https://api.telegram.org/bot"+token+"/getMe")
    bot=result.get("result",{})
    username=bot.get("username","")
    if not result.get("ok") or not bot.get("is_bot") or not re.fullmatch(r"[A-Za-z0-9_]{5,32}",username):
        raise RuntimeError("無法確認機器人帳號")
    return username
