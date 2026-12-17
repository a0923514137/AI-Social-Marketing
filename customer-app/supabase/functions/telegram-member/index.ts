import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { latestPosts } from './posts.mjs';
import { wizard } from './wizard.mjs';
import { telegramBackfill } from './backfill.mjs';
const base = Deno.env.get('SUPABASE_URL'), service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), bot = Deno.env.get('APP_TELEGRAM_BOT_TOKEN'), secret = Deno.env.get('APP_TELEGRAM_WEBHOOK_SECRET'), username = Deno.env.get('APP_TELEGRAM_BOT_USERNAME');
const db = createClient(base, service, {
  auth: {
    persistSession: false
  }
});
const cors = {
  'Access-Control-Allow-Origin': 'https://a0923514137.github.io',
  'Access-Control-Allow-Headers': 'authorization,content-type,apikey,x-client-info',
  'Access-Control-Allow-Methods': 'POST,OPTIONS'
};
const json = (v, status = 200)=>new Response(JSON.stringify(v), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
// supabase-js and bare fetch have no timeout: one hung request used to
// stall the wizard (including the backfill completion message) forever.
const withTimeout = (work, ms, label = 'request') => {
  let timer;
  const task = Promise.resolve().then(()=>typeof work === 'function' ? work() : work);
  task.catch(()=>{});
  return Promise.race([
    task,
    new Promise((_, reject)=>{
      timer = setTimeout(()=>reject(Error(label + '_timeout')), ms);
    })
  ]).finally(()=>clearTimeout(timer));
};
async function rpc(name, args) {
  const r = await withTimeout(()=>db.rpc(name, args), 10000, 'database');
  if (r.error) throw Error('rpc_failed');
  return r.data;
}
const owner = (actor)=>rpc('app_telegram_owner', {
    p_actor: actor
  });
const state = (actor, action, value = null)=>rpc('app_telegram_wizard_state', {
    p_actor: actor,
    p_action: action,
    p_state: value
  });
const menu = [
  [
    '新增關鍵字',
    '修改回覆'
  ],
  [
    '刪除關鍵字',
    '查看關鍵字'
  ],
  [
    '啟用自動回覆',
    '暫停自動回覆'
  ],
  [
    '開啟留言通知',
    '關閉留言通知'
  ],
  [
    '修改私訊',
    '補掃舊留言'
  ]
];
async function send(actor, text, keyboard = menu) {
  const r = await fetch('https://api.telegram.org/bot' + bot + '/sendMessage', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
    body: JSON.stringify({
      chat_id: actor,
      text: text.slice(0, 3900),
      reply_markup: {
        keyboard: keyboard.map((row)=>row.map((text)=>({
              text
            }))),
        resize_keyboard: true
      }
    })
  });
  if (!r.ok) throw Error('telegram_failed');
}
const bytes = (s)=>Uint8Array.from(atob(s), (c)=>c.charCodeAt(0));
async function unseal(row, scope, key) {
  const [iv, data, ...extra] = row.ciphertext.split('.');
  if (extra.length || bytes(iv).length !== 12 || key.length !== 32) throw Error('invalid_envelope');
  const k = await crypto.subtle.importKey('raw', new Uint8Array(key), 'AES-GCM', false, [
    'decrypt'
  ]);
  return new TextDecoder().decode(await crypto.subtle.decrypt({
    name: 'AES-GCM',
    iv: bytes(iv),
    additionalData: new TextEncoder().encode(JSON.stringify([
      scope.user_id,
      scope.platform,
      scope.account_id,
      row.key_version
    ]))
  }, k, bytes(data)));
}
async function hash(s) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (x)=>x.toString(16).padStart(2, '0')).join('');
}
Deno.serve(async (req)=>{
  if (req.method === 'OPTIONS') return new Response(null, {
    headers: cors
  });
  if (req.method !== 'POST') return json({}, 405);
  try {
    if (new URL(req.url).searchParams.get('action') === 'link') {
      if (!/^[A-Za-z0-9_]{5,32}$/.test(username || '') || !bot || !secret) return json({}, 503);
      const r = await fetch(base + '/auth/v1/user', {
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
        headers: {
          apikey: service,
          Authorization: req.headers.get('authorization') || ''
        }
      });
      if (!r.ok) return json({}, 401);
      const u = await r.json();
      if (!u.id) return json({}, 401);
      const code = Array.from(crypto.getRandomValues(new Uint8Array(24)), (x)=>x.toString(16).padStart(2, '0')).join('');
      await rpc('app_telegram_issue_link', {
        p_user: u.id,
        p_hash: await hash(code)
      });
      return json({
        url: 'https://t.me/' + username + '?start=' + code
      });
    }
    if (!secret || !bot || req.headers.get('x-telegram-bot-api-secret-token') !== secret) return json({}, 403);
    const m = (await req.json()).message;
    if (!m || m.chat?.type !== 'private' || m.from?.is_bot || m.chat.id !== m.from?.id || !Number.isSafeInteger(m.from.id) || typeof m.text !== 'string') return json({
      ok: true
    });
    const actor = m.from.id, t = m.text.trim();
    if (/^\/start [a-f0-9]{48}$/.test(t)) {
      const ok = await rpc('app_telegram_bind', {
        p_hash: await hash(t.slice(7)),
        p_actor: actor
      });
      await send(actor, ok ? '綁定成功，請選擇功能。' : '綁定失敗，請回網頁重新取得連結。');
      return json({
        ok: true
      });
    }
    await wizard({
      actor,
      text: t,
      owner,
      load: (a)=>state(a, 'load'),
      save: (a, s)=>state(a, 'save', s),
      clear: (a)=>state(a, 'clear'),
      latest: (a, p)=>latestPosts({
          db,
          telegramId: a,
          platform: p,
          owner,
          unseal,
          key: bytes(Deno.env.get('SOCIAL_TOKEN_ENCRYPTION_KEY') || ''),
          version: Deno.env.get('META_GRAPH_VERSION') || ''
        }),
      manage: (a, action, r = {})=>{
        const args = {
          p_actor: a,
          p_platform: r.platform ?? null,
          p_account: r.account_id ?? null,
          p_post: r.post_id ?? null,
          p_keyword: r.keyword ?? null,
          p_reply: r.reply ?? null,
          p_dm_enabled: r.dm_enabled ?? null,
          p_dm_message: r.dm_message ?? null
        };
        return action === 'add_enabled' ? rpc('app_telegram_add_enabled', args) : rpc('app_telegram_manage', {
          ...args,
          p_action: action
        });
      },
      backfill: telegramBackfill({
          db,
          owner,
          unseal,
          key: bytes(Deno.env.get('SOCIAL_TOKEN_ENCRYPTION_KEY') || ''),
          version: Deno.env.get('META_GRAPH_VERSION') || ''
        }),
      send: (msg, keyboard)=>send(actor, msg, keyboard),
      // Background execution: keep the isolate alive past the webhook 200
      // via EdgeRuntime.waitUntil when available; otherwise fire-and-forget
      // (local/test runtimes without the API still run the job).
      schedule: (job)=>{
        const p = Promise.resolve().then(job).catch((e)=>{console.log(JSON.stringify({event:'backfill_job_error',reason:String(e?.message||'error').slice(0,60)}));});
        const rt = globalThis.EdgeRuntime;
        if (rt && typeof rt.waitUntil === 'function') rt.waitUntil(p);
      }
    });
    return json({
      ok: true
    });
  } catch  {
    return json({
      error: 'operation_failed'
    }, 500);
  }
});
