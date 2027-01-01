// GET: is it set up, and the public key phones need. POST (signed in): send yourself a test alert.
const { whoIs } = require('../lib/signin.js'), { account, alertKeys, database, send } = require('../lib/server.js');
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
exports.handler = async (event) => {
  const a = account();
  if (event.httpMethod === 'GET') {
    if (!a) return reply(200, { ready: false });
    // When the sender last ran, as counts only
    let lastRun = null; try { const d = await database(a).get('system/reminders'); lastRun = d && d.data; } catch (e) { lastRun = { error: e.message }; }
    return reply(200, { ready: true, key: alertKeys(a).publicKey, lastRun });
  }
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use GET or POST.' });
  if (!a) return reply(503, { error: 'Reminders are not set up on the server yet.' });
  try {
    const uid = await whoIs(String((event.headers || {}).authorization || '').replace(/^Bearer /, '')); if (!uid) return reply(401, { error: 'Please sign in again.' });
    const db = database(a), doc = await db.get('push/' + uid);
    const r = await send(a, db, uid, doc && doc.data.subs, [{ title: 'Stone by Stone', body: 'Reminders are working.', tag: 'test' }]);
    if (r.sent) return reply(200, { sent: r.sent });
    console.error('test alert:', r.problems.join()); return reply(502, { error: r.problems.length ? 'The phone company turned the alert away. Turn alerts off and on again.' : 'No phone is signed up yet. Turn alerts on first.' });
  } catch (e) { console.error('alerts:', e.message); return reply(502, { error: 'Could not send the test. Try again in a moment.' }); }
};
