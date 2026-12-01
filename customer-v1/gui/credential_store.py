"""Opt-in Windows current-user DPAPI storage; no plaintext fallback."""
import ctypes
from ctypes import wintypes
import os
import json

class Blob(ctypes.Structure):
    _fields_=[("cbData",wintypes.DWORD),("pbData",ctypes.POINTER(ctypes.c_ubyte))]

def transform(data,encrypt):
    if os.name!="nt":
        raise RuntimeError("僅支援 Windows DPAPI")
    buf=(ctypes.c_ubyte*len(data)).from_buffer_copy(data)
    src=Blob(len(data),buf)
    dst=Blob()
    crypt=ctypes.WinDLL("crypt32",use_last_error=True)
    kernel=ctypes.WinDLL("kernel32",use_last_error=True)
    fn=crypt.CryptProtectData if encrypt else crypt.CryptUnprotectData
    fn.argtypes=[ctypes.POINTER(Blob),ctypes.c_void_p,ctypes.c_void_p,ctypes.c_void_p,ctypes.c_void_p,wintypes.DWORD,ctypes.POINTER(Blob)]
    fn.restype=wintypes.BOOL
    kernel.LocalFree.argtypes=[ctypes.c_void_p]
    kernel.LocalFree.restype=ctypes.c_void_p
    try:
        if not fn(ctypes.byref(src),None,None,None,None,1,ctypes.byref(dst)):
            raise RuntimeError("Windows 憑證加密或解密失敗")
        return ctypes.string_at(dst.pbData,dst.cbData)
    finally:
        ctypes.memset(buf,0,len(data))
        if dst.pbData:
            ctypes.memset(dst.pbData,0,dst.cbData)
            kernel.LocalFree(dst.pbData)

def encrypt_credentials(values):
    return transform(json.dumps(values,ensure_ascii=False).encode("utf-8"),True)

def decrypt_credentials(ciphertext):
    return json.loads(transform(ciphertext,False).decode("utf-8"))
