// The server's own access to the database, and sending alerts.
// Netlify setting: FIREBASE_SERVICE_ACCOUNT, the whole JSON file from Firebase (plain or base64).
const crypto = require('crypto'), webpush = require('web-push');
function account() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim(); if (!raw) return null;
  try { const a = JSON.parse(raw[0] === '{' ? raw : Buffer.from(raw, 'base64').toString()); return a.private_key && a.client_email && a.project_id ? a : null; } catch (e) { return null; }
}
// The alert signing key is derived from the service account, so there is only one secret to look after.
// If that account is ever replaced, phones pick up the new key the next time the app opens.
function alertKeys(a) {
  const ec = crypto.createECDH('prime256v1'), secret = crypto.createHmac('sha256', a.private_key).update('stone-by-stone alerts v1').digest();
  ec.setPrivateKey(secret); return { publicKey: ec.getPublicKey('base64url'), privateKey: secret.toString('base64url') };
}
let tok = null, tokUntil = 0;
async function token(a) {
  if (tok && Date.now() < tokUntil) return tok;
  const now = Math.floor(Date.now() / 1000), b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b({ iss: a.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + crypto.sign('RSA-SHA256', Buffer.from(head), a.private_key).toString('base64url') }) });
  if (!r.ok) throw new Error('Google sign-in for the server failed: ' + r.status);
  const d = await r.json(); tok = d.access_token; tokUntil = Date.now() + (d.expires_in - 120) * 1000; return tok;
}
const plain = (v) => ('mapValue' in v ? fields(v.mapValue.fields) : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain) : 'integerValue' in v ? Number(v.integerValue) : 'nullValue' in v ? null : Object.values(v)[0]);
const wrap = (v) => (v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map(wrap) } } : typeof v === 'number' ? { integerValue: String(Math.round(v)) } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wrap(x)])) } } : { stringValue: String(v) });
const fields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, plain(v)]));
const tidy = (d) => ({ id: d.name.split('/').pop(), updateTime: d.updateTime, data: fields(d.fields) });
function database(a) {
  const base = `https://firestore.googleapis.com/v1/projects/${a.project_id}/databases/(default)/documents`;
  const call = async (path, method = 'GET', body) => { const r = await fetch(base + path, { method, headers: { Authorization: 'Bearer ' + await token(a), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); if (r.status === 404 && method === 'GET') return null; if (!r.ok) { const e = new Error('database ' + method + ' ' + r.status); e.status = r.status; throw e; } return r.json(); };
  return {
    get: async (path) => { const d = await call('/' + path); return d ? tidy(d) : null; },
    list: async (path) => { const out = []; let page = ''; do { const d = await call(`/${path}?pageSize=200${page && '&pageToken=' + encodeURIComponent(page)}`); (d && d.documents || []).forEach((x) => out.push(tidy(x))); page = d && d.nextPageToken || ''; } while (page); return out; },
    due: async (now, limit) => (await call(':runQuery', 'POST', { structuredQuery: { from: [{ collectionId: 'push' }], where: { fieldFilter: { field: { fieldPath: 'next' }, op: 'LESS_THAN_OR_EQUAL', value: { integerValue: String(now) } } }, orderBy: [{ field: { fieldPath: 'next' } }], limit } })).filter((x) => x.document).map((x) => tidy(x.document)),
    // Only if nobody changed it meanwhile, so two runs can never both send
    claim: async (doc, next) => { try { return await call(`/push/${doc.id}?updateMask.fieldPaths=next&currentDocument.updateTime=${encodeURIComponent(doc.updateTime)}`, 'PATCH', { fields: { next: next === null ? { nullValue: null } : { integerValue: String(next) } } }); } catch (e) { if ([400, 404, 409, 412].includes(e.status)) return null; throw e; } },
    // Changes only the named fields
    patch: (path, o) => call(`/${path}?` + Object.keys(o).map((k) => 'updateMask.fieldPaths=' + k).join('&'), 'PATCH', { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, wrap(v)])) }),
    dropPhone: (uid, key) => call(`/push/${uid}?updateMask.fieldPaths=${encodeURIComponent('subs.`' + key.replace(/[^\w-]/g, '') + '`')}&currentDocument.exists=true`, 'PATCH', { fields: {} })
  };
}
// Alerts may only go to the real phone and browser alert services
const SERVICES = [/^[\w.-]+\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[\w.-]+\.notify\.windows\.com$/];
const okService = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && SERVICES.some((s) => s.test(x.hostname)); } catch (e) { return false; } };
// Apple only accepts a Topic that is valid base64url, so its length matters: "test" passed while "water" and "goals" (5 letters) were refused
const topic = (tag) => Buffer.from(tag).toString('base64url').padEnd(16, 'A').slice(0, 16);
async function send(a, db, uid, subs, msgs) {
  const k = alertKeys(a); let sent = 0; const problems = [];
  for (const [key, s] of Object.entries(subs || {}).slice(0, 6)) {
    if (!s || !okService(s.endpoint) || !s.p256dh || !s.auth) continue;
    for (const m of msgs) {
      try {
        const to = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, text = JSON.stringify(m), how = { vapidDetails: { subject: 'https://stonebystone-app.netlify.app', ...k }, TTL: 2400, urgency: 'high', timeout: 8000 };
        // The Topic only tidies up undelivered alerts, so never lose an alert over it
        try { await webpush.sendNotification(to, text, { ...how, topic: topic(m.tag) }); }
        catch (e) { if (e.statusCode !== 400) throw e; problems.push('label refused'); console.error('label refused:', String(e.body).slice(0, 200)); await webpush.sendNotification(to, text, how); }
        sent++;
      } catch (e) {
        problems.push(e.statusCode || e.code || 'error'); console.error('alert refused:', e.statusCode || e.code, String(e.body || e.message).slice(0, 200));
        if (e.statusCode === 404 || e.statusCode === 410) { await db.dropPhone(uid, key).catch(() => {}); break; }
      }
    }
  }
  return { sent, problems };
}
module.exports = { account, alertKeys, database, send, okService, topic };
