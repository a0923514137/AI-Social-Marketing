"""Customer project read-only preflight. No deployment or token persistence."""
import json
import re
import urllib.request
import urllib.error

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None

def check_project(ref,token):
    if not re.fullmatch(r"[a-z0-9]{20}",ref):
        raise ValueError("專案 Reference 格式錯誤")
    if not token or any(c.isspace() for c in token):
        raise ValueError("請輸入有效的 Access Token")
    opener=urllib.request.build_opener(NoRedirect())
    def get(path):
        req=urllib.request.Request("https://api.supabase.com/v1/projects/"+ref+path,headers={"Authorization":"Bearer "+token})
        try:
            with opener.open(req,timeout=20) as res:
                return json.load(res)
        except urllib.error.HTTPError as e:
            raise RuntimeError("Supabase API HTTP "+str(e.code)) from None
        except (urllib.error.URLError,TimeoutError):
            raise RuntimeError("網路連線失敗") from None
    p=get("")
    if p.get("id")!=ref or p.get("status")!="ACTIVE_HEALTHY":
        raise RuntimeError("專案辨識失敗或尚未就緒")
    fs=get("/functions")
    if not isinstance(fs,list):
        raise RuntimeError("無法辨識 Function 清單")
    return {"name":str(p.get("name","")),"ref":ref,"functions":len(fs),"write_allowed":False}
