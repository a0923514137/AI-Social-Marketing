"""Read-only platform identity checks and explicit, inactive integration setup."""
import json
import re
import secrets
import urllib.parse
import urllib.request
import urllib.error
from install_service import validate
from api_probe import Client, NoRedirect
from deploy_engine import inspect, query, FUNCTIONS

def call(url, token=None, params=None, post=False):
    data=urllib.parse.urlencode(params or {}).encode() if post else None
    if params and not post: url+="?"+urllib.parse.urlencode(params)
    headers={"Authorization":"Bearer "+token} if token else {}
    try:
        with urllib.request.build_opener(NoRedirect()).open(
            urllib.request.Request(url,data=data,headers=headers),timeout=25) as res:
            return json.load(res)
    except Exception:
        raise RuntimeError("平台 API 驗證失敗；請確認授權及網路") from None

def authorize(v):
    graph="https://graph.facebook.com/v22.0/"
    page=call(graph+"me",v["FB_PAGE_ACCESS_TOKEN"],{"fields":"id,instagram_business_account"})
    if str(page.get("id"))!=v["FB_PAGE_ID"]:
        raise RuntimeError("Facebook 粉專身分不符")
    if str((page.get("instagram_business_account") or {}).get("id"))!=v["IG_BUSINESS_ACCOUNT_ID"]:
        raise RuntimeError("IG 未連結指定粉專")
    ig=call(graph+v["IG_BUSINESS_ACCOUNT_ID"],v["INSTAGRAM_ACCESS_TOKEN"],{"fields":"id,username"})
    if str(ig.get("id"))!=v["IG_BUSINESS_ACCOUNT_ID"] or ig.get("username")!=v["IG_USERNAME"]:
        raise RuntimeError("IG 身分不符")
    th=call("https://graph.threads.net/v1.0/me",v["THREADS_ACCESS_TOKEN"],{"fields":"id,username"})
    if not th.get("id"): raise RuntimeError("Threads 身分驗證失敗")
    bot="https://api.telegram.org/bot"+v["TELEGRAM_BOT_TOKEN"]+"/"
    me=call(bot+"getMe")
    chat=call(bot+"getChat",params={"chat_id":v["R53_TELEGRAM_CHAT_ID"]})
    member=call(bot+"getChatMember",params={"chat_id":v["R53_TELEGRAM_CHAT_ID"],"user_id":v["R53_TELEGRAM_ADMIN_ID"]})
    if not me.get("ok") or not chat.get("ok") or not member.get("ok") or member.get("result",{}).get("status") not in ("creator","administrator","member"):
        raise RuntimeError("Telegram 管理者或聊天室驗證失敗")
    return bot

def prepare(ref,token,v,anon,apply=False):
    validate(ref,token,v)
    if not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",anon):
        raise ValueError("請輸入客戶 legacy anon JWT")
    import base64
    try:
        part=anon.split(".")[1]
        claims=json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))
    except Exception: raise ValueError("anon JWT 格式錯誤") from None
    if claims.get("ref")!=ref or claims.get("role")!="anon":
        raise ValueError("anon JWT 專案或角色不符")
    c=Client(token,ref)
    if {f["slug"] for f in inspect(c)}!=set(FUNCTIONS):
        raise RuntimeError("核心 Function 尚未部署完整")
    bot=authorize(v)
    callback="https://"+ref+".supabase.co/functions/v1/social-admin"
    info=call(bot+"getWebhookInfo")
    if not info.get("ok") or info.get("result",{}).get("url") not in ("",callback):
        raise RuntimeError("Telegram 已有其他 Webhook 或無法查驗")
    meta="https://"+ref+".supabase.co/functions/v1/social-webhook"
    # Verify deployed callback challenge without registering an app-level subscription.
    challenge=secrets.token_hex(16)
    url=meta+"?"+urllib.parse.urlencode({"hub.mode":"subscribe","hub.verify_token":v["FB_WEBHOOK_VERIFY_TOKEN"],"hub.challenge":challenge})
    try:
        with urllib.request.build_opener(NoRedirect()).open(url,timeout=20) as res:
            if res.read().decode()!=challenge: raise ValueError()
    except Exception: raise RuntimeError("Meta Webhook challenge 失敗") from None
    if not apply:
        return "四平台身分及 Meta callback 檢查完成；未寫入設定。"
    if query(c,"select count(*) as n from cron.job where jobname='customer_social_threads_5min'")!=[{"n":0}]:
        raise RuntimeError("已有排程；停止覆寫")
    if query(c,"select count(*) as n from vault.secrets where name in ('customer_social_anon','customer_social_scheduler')")!=[{"n":0}]:
        raise RuntimeError("已有 Vault 憑證；停止覆寫")
    if any(x["name"]=="SOCIAL_SCHEDULER_KEY" for x in c.call("GET","/secrets")):
        raise RuntimeError("已有排程金鑰；停止覆寫")
    key=secrets.token_urlsafe(48)
    c.call("POST","/secrets",[{"name":"SOCIAL_SCHEDULER_KEY","value":key}])
    # Values are constrained to safe alphabets above; never log SQL or credentials.
    sql=f"""begin;
select pg_advisory_xact_lock(hashtextextended('customer-v1:schedule',0));
select vault.create_secret('{anon}','customer_social_anon');
select vault.create_secret('{key}','customer_social_scheduler');
select cron.schedule('customer_social_threads_5min','*/5 * * * *',$job$
select net.http_post(url:='https://{ref}.supabase.co/functions/v1/social-worker',headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='customer_social_anon'),'x-social-scheduler-key',(select decrypted_secret from vault.decrypted_secrets where name='customer_social_scheduler')),body:='{{"task":"threads_scan","mode":"scan"}}'::jsonb,timeout_milliseconds:=60000);
$job$);
select cron.alter_job(jobid,active:=false) from cron.job where jobname='customer_social_threads_5min';
commit;"""
    query(c,sql)
    if query(c,"select active from cron.job where jobname='customer_social_threads_5min'")!=[{"active":False}]:
        raise RuntimeError("排程未確認停用")
    result=call(bot+"setWebhook",params={"url":callback,"secret_token":v["R53_TELEGRAM_WEBHOOK_SECRET"],"allowed_updates":json.dumps(["message","callback_query"])},post=True)
    if not result.get("ok") or call(bot+"getWebhookInfo").get("result",{}).get("url")!=callback:
        raise RuntimeError("Telegram Webhook 設定未確認")
    inspect(c)
    return "Telegram Webhook 已設定；Threads 五分鐘排程已建立但停用。Meta App 訂閱仍須後台確認。"
