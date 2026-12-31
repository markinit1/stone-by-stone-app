const crypto = require('crypto');
const PROJECT = 'stone-by-stone-7ac81';
const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certs = null, certsUntil = 0;

// Checks that the caller is signed in to this app. Returns their user id, or null.
async function whoIs(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  let head, body;
  try { [head, body] = parts.slice(0, 2).map((p) => JSON.parse(Buffer.from(p, 'base64url'))); } catch (e) { return null; }
  if (head.alg !== 'RS256') return null;
  if (!certs || Date.now() > certsUntil) {
    const r = await fetch(CERTS);
    if (!r.ok) throw new Error('certs');
    certs = await r.json(); certsUntil = Date.now() + 3600e3;
  }
  if (!Object.prototype.hasOwnProperty.call(certs, head.kid)) return null;
  const good = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), certs[head.kid], Buffer.from(parts[2], 'base64url'));
  const now = Date.now() / 1000;
  if (!good || body.aud !== PROJECT || body.iss !== 'https://securetoken.google.com/' + PROJECT || !(body.exp > now) || !(body.iat <= now + 60) || !body.sub) return null;
  return body.sub;
}
module.exports = { whoIs, PROJECT };
