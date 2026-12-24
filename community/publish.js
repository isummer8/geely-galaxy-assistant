// 吉利银河社区定时发布器：按 queue.json 的 scheduledAt 发布动态，并定期回采互动数据
// 运行环境: N1，service 中注入 jlyh="refreshToken&deviceSN"
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BASE_DIR = __dirname;
const QUEUE_FILE = path.join(BASE_DIR, 'queue.json');
const LOCK_FILE = path.join(BASE_DIR, '.publish.lock');

const ck = process.env.jlyh || '';
const [refreshToken, deviceSN] = ck.split('&');
// 敏感凭据来自环境变量（与 jlyh.js 共用 geely.env）
const SECRETS = {
  204453306: process.env.JLYH_SECRET_204453306,
  204179735: process.env.JLYH_SECRET_204179735,
};
function getSecret(key) {
  const v = SECRETS[key];
  if (!v) throw new Error(`缺少环境变量 JLYH_SECRET_${key}`);
  return v;
}
const HOST_APP = 'https://galaxy-app.geely.com';
const HOST_H5 = 'https://galaxy-h5-api.geely.com';
let token = '';

function log(...args) { console.log(new Date().toISOString(), ...args); }
function gmt(d) {
  const w = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${w[d.getUTCDay()]}, ${('0' + d.getUTCDate()).slice(-2)} ${m[d.getUTCMonth()]} ${d.getUTCFullYear()} ${('0' + d.getUTCHours()).slice(-2)}:${('0' + d.getUTCMinutes()).slice(-2)}:${('0' + d.getUTCSeconds()).slice(-2)} GMT`;
}
function uuid() {
  const a = '0123456789abcdef', sec = [8, 4, 4, 4, 12];
  let u = '';
  for (let i = 0; i < sec.length; i++) {
    for (let j = 0; j < sec[i]; j++) u += a[Math.floor(Math.random() * a.length)];
    if (i !== sec.length - 1) u += '-';
  }
  return u;
}
function sig(method, accept, md5, ctype, date, key, u, ts, path) {
  const s = `${method}\n${accept}\n${md5}\n${ctype}\n${date}\nx-ca-key:${key}\nx-ca-nonce:${u}\nx-ca-timestamp:${ts}\n${path}`;
  return crypto.createHmac('sha256', getSecret(key)).update(s).digest('base64');
}
function headers(method, path, body, extra = {}) {
  const now = new Date(), date = gmt(now), ts = now.getTime(), u = uuid();
  if (method === 'GET') {
    const key = path.startsWith('/api/v1/login/refresh') ? 204179735 : 204453306;
    const signature = sig('GET', 'application/json; charset=utf-8', '', 'application/x-www-form-urlencoded; charset=utf-8', date, key, u, ts, path);
    const h = {
      date, 'x-ca-signature': signature, 'x-ca-nonce': u, 'x-ca-key': String(key), ca_version: 1,
      accept: 'application/json; charset=utf-8', usetoken: 1, 'x-ca-timestamp': String(ts),
      'x-ca-signature-headers': 'x-ca-nonce,x-ca-timestamp,x-ca-key',
      'x-refresh-token': true, 'content-type': 'application/x-www-form-urlencoded; charset=utf-8',
      'user-agent': 'ALIYUN-ANDROID-UA', token, deviceSN, txCookie: '', appId: 'galaxy-app',
      appVersion: '2.0.0', platform: 'Android', 'Cache-Control': 'no-cache',
      Connection: 'Keep-Alive', 'Accept-Encoding': 'gzip', ...extra,
    };
    if (key === 204179735) {
      delete h['x-refresh-token']; h.host = 'galaxy-user-api.geely.com';
      h.taenantid = 569001701001; h.svcsid = '';
    }
    return h;
  }
  const md5 = crypto.createHash('md5').update(Buffer.from(body, 'utf8')).digest('base64');
  const signature = sig('POST', 'application/json; charset=utf-8', md5, 'application/json; charset=utf-8', date, 204453306, u, ts, path);
  return {
    date, 'x-ca-signature': signature, 'x-ca-appcode': 'SWGeelyCode', 'x-ca-nonce': u,
    'x-ca-key': '204453306', ca_version: 1, accept: 'application/json; charset=utf-8', usetoken: 1,
    'content-md5': md5, 'x-ca-timestamp': String(ts),
    'x-ca-signature-headers': 'x-ca-nonce,x-ca-key,x-ca-timestamp', 'x-refresh-token': true,
    'user-agent': 'ALIYUN-ANDROID-UA', token, deviceSN, txCookie: '', appId: 'galaxy-app',
    appVersion: '2.0.0', platform: 'Android', 'Cache-Control': 'no-cache',
    sweet_security_info: '{"appVersion":"1.27.0","platform":"android"}',
    methodtype: '6', contenttype: 'application/json',
    'Content-Type': 'application/json; charset=utf-8',
    Connection: 'Keep-Alive', 'Accept-Encoding': 'gzip', ...extra,
  };
}
async function req(host, method, path, obj, extra = {}) {
  const body = obj === undefined ? undefined : JSON.stringify(obj);
  const r = await fetch(host + path, {
    method, headers: headers(method, path, body, extra), body,
    signal: AbortSignal.timeout(30000),
  });
  const text = await r.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: r.status, parsed, text };
}
async function doRefreshToken() {
  const p = `/api/v1/login/refresh?refreshToken=${refreshToken}`;
  const rr = await req('https://galaxy-user-api.geely.com', 'GET', p);
  if (!rr.parsed || rr.parsed.code !== 'success') throw new Error('refresh failed: ' + rr.text.slice(0, 200));
  token = rr.parsed.data.centerTokenDto.token;
}
// 服务端返回的帖子 ID 超过 JS 安全整数，不能走 JSON.parse 的数字，直接正则取字符串
function extractDataId(text) {
  const m = text.match(/"data"\s*:\s*(\d{10,})/);
  return m ? m[1] : null;
}
function saveQueue(queue) {
  const tmp = QUEUE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(queue, null, 2));
  fs.renameSync(tmp, QUEUE_FILE);
}
function acquireLock() {
  try {
    const st = fs.statSync(LOCK_FILE);
    if (Date.now() - st.mtimeMs < 4 * 60 * 1000) return false;
    fs.unlinkSync(LOCK_FILE);
  } catch (e) { /* no lock */ }
  fs.writeFileSync(LOCK_FILE, String(process.pid) + ' ' + new Date().toISOString());
  return true;
}
async function getExistingPublishedByContent() {
  const r = await req(HOST_H5, 'POST', '/h5/v1/mine/myPublish/content/page', { pageNum: 1, pageSize: 50 });
  const map = new Map();
  if (r.parsed && r.parsed.code === '0' && r.parsed.data && Array.isArray(r.parsed.data.list)) {
    for (const item of r.parsed.data.list) {
      const t = item.dynamic || item.longtext || item.video || {};
      if (t.content && t.id) map.set(String(t.content).trim(), String(t.id));
    }
  }
  return map;
}
async function publishArticle(article) {
  const postHeaders = { methodType: '1', appVersion: '2.0.0', use_security: 'true', needCache: '0' };
  const body = {
    content: article.content.substring(0, 2000),
    images: [],
    topicIds: [Number(article.topicId)],
    circleId: '',
    storeId: '',
    needCache: '0',
    carGoodsBindInfoList: [],
    headers: postHeaders,
  };
  const path = '/h5/v1/square/dynamic/create';
  const r = await req(HOST_APP, 'POST', path, body, postHeaders);
  if (r.parsed && r.parsed.code === '0') {
    const id = extractDataId(r.text) || (r.parsed.data && String(r.parsed.data));
    return { ok: true, id, raw: r.text };
  }
  return { ok: false, raw: r.text, status: r.status };
}
async function updateMetrics(queue) {
  let changed = false;
  const now = Date.now();
  const SIX_H = 6 * 60 * 60 * 1000;
  for (const a of queue.articles) {
    if (a.status !== 'published' || !a.postId) continue;
    if (a.lastMetricAt && now - new Date(a.lastMetricAt).getTime() < SIX_H) continue;
    const r = await req(HOST_APP, 'POST', '/h5/v1/square/square/detail', { id: String(a.postId), useToken: '1', addViewCount: false });
    if (!r.parsed || r.parsed.code !== '0' || !r.parsed.data) {
      log('METRIC_FAIL', a.key, r.status, r.text.slice(0, 150));
      continue;
    }
    const t = r.parsed.data.dynamic || r.parsed.data.longtext || r.parsed.data.video || {};
    a.approveStatus = t.approveStatus != null ? String(t.approveStatus) : a.approveStatus;
    a.approveStatusDesc = t.approveStatusDesc || a.approveStatusDesc;
    a.approveRemark = t.approveRemark || a.approveRemark;
    a.squarePrized = !!t.squarePrized;
    a.carefullyChosenType = t.carefullyChosenType;
    a.metrics = {
      viewCount: Number(t.viewCount || 0),
      upvoteCount: Number(t.upvoteCount || 0),
      commentCount: Number(t.commentCount || 0),
      collectCount: Number(t.collectCount || 0),
    };
    a.lastMetricAt = new Date().toISOString();
    changed = true;
    log('METRIC', a.key, JSON.stringify(a.metrics), 'approve', a.approveStatus, a.approveStatusDesc);
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  return changed;
}
(async () => {
  if (!refreshToken || !deviceSN) throw new Error('missing env jlyh');
  if (!fs.existsSync(QUEUE_FILE)) throw new Error('missing queue.json: ' + QUEUE_FILE);
  if (!acquireLock()) { log('SKIP locked'); return; }
  try {
    const queue = JSON.parse(fs.readFileSync(QUEUE_FILE, 'utf8'));
    const now = Date.now();
    const due = queue.articles.filter(a => a.status === 'pending' && a.scheduledAt && new Date(a.scheduledAt).getTime() <= now);
    const needMetrics = queue.articles.some(a => a.status === 'published' && a.postId && (!a.lastMetricAt || now - new Date(a.lastMetricAt).getTime() >= 6 * 60 * 60 * 1000));

    // 没有到期文章、也没有到 6 小时的互动回采时，不要刷新登录 token。
    // 本脚本和 geely-mqtt 共用同一个 refreshToken；每 5 分钟无条件刷新会把
    // geely-mqtt 手里的 access token 顶失效，导致 HomeKit 命令报 user-login-invalid-expired。
    if (!due.length && !needMetrics) {
      const next = queue.articles.filter(a => a.status === 'pending').sort((x, y) => new Date(x.scheduledAt) - new Date(y.scheduledAt))[0];
      log('NO_WORK', next ? `${next.key} @ ${next.scheduledAt}` : 'none');
      return;
    }

    await doRefreshToken();

    if (due.length) {
      const existing = await getExistingPublishedByContent();
      for (const a of due) {
        const alreadyId = existing.get(a.content.trim());
        if (alreadyId) {
          a.status = 'published';
          a.postId = alreadyId;
          a.publishedAt = a.publishedAt || new Date().toISOString();
          a.lastError = null;
          saveQueue(queue);
          log('ALREADY_EXISTS', a.key, alreadyId);
          continue;
        }
        a.attempts = Number(a.attempts || 0) + 1;
        try {
          const res = await publishArticle(a);
          if (res.ok && res.id) {
            a.status = 'published';
            a.postId = res.id;
            a.publishedAt = new Date().toISOString();
            a.lastError = null;
            log('PUBLISHED', a.key, a.postId, a.topicTitle || a.topicId);
          } else {
            a.lastError = `HTTP ${res.status || ''} ${String(res.raw || '').slice(0, 300)}`;
            if (a.attempts >= 3) a.status = 'failed';
            log('PUBLISH_FAIL', a.key, a.lastError);
          }
        } catch (e) {
          a.lastError = e.message;
          if (a.attempts >= 3) a.status = 'failed';
          log('PUBLISH_ERR', a.key, e.message);
        }
        saveQueue(queue);
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    } else {
      const next = queue.articles.filter(a => a.status === 'pending').sort((x, y) => new Date(x.scheduledAt) - new Date(y.scheduledAt))[0];
      log('NO_DUE', next ? `${next.key} @ ${next.scheduledAt}` : 'none');
    }

    // 回采已发布文章的互动数据（每 6 小时一次）
    const changed = await updateMetrics(queue);
    if (changed) saveQueue(queue);
  } finally {
    try { fs.unlinkSync(LOCK_FILE); } catch (e) {}
  }
})().catch(e => { console.error(new Date().toISOString(), 'FATAL', e.stack || e); process.exit(1); });
