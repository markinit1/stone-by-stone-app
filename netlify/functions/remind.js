// Runs every 15 minutes (see netlify.toml) and sends the reminders whose time has come.
require('../../core.js'); require('../../reminders.js');
const { account, database, send } = require('../lib/server.js');
async function one(a, db, doc, now, codes) {
  const p = doc.data, slots = Array.isArray(p.slots) ? p.slots.filter(Reminders.valid).slice(0, 96) : [];
  let next; try { next = Reminders.nextAt(slots, p.tz, now); } catch (e) { next = null; }
  if (!(await db.claim(doc, next)) || next === null) return 0;
  // Shown in Settings, so a missing reminder can be explained
  const note = (what, time, why) => db.patch('push/' + doc.id, { last: { at: now, what, time: time || '', why: why || '' } }).catch((e) => console.error('note:', e.message));
  const due = Reminders.dueSlots(slots, p.tz, p.next, now); if (!due.length) { await note('late'); return 0; }
  const me = 'users/' + doc.id, profile = await db.get(me); if (!profile) return 0;
  const goals = (await db.list(me + '/goals')).map((g) => ({ ...g.data, id: g.id }));
  const slot = due[due.length - 1], days = {}, need = goals.some((g) => g.type === 'week') ? Core.weekOf(slot.date).filter((d) => d <= slot.date) : [slot.date];
  await Promise.all(need.map(async (d) => { const x = await db.get(`${me}/days/${d}`); if (x) days[d] = x.data; }));
  const msgs = Reminders.messages(profile.data, goals, days, slot);
  if (!msgs.length) { await note('quiet', slot.time); return 0; }
  const r = await send(a, db, doc.id, p.subs, msgs); codes.push(...r.problems); await note(r.sent ? 'sent' : 'failed', slot.time, r.problems.join()); return r.sent;
}
exports.handler = async () => {
  const a = account(); if (!a) { console.log('Reminders are waiting for FIREBASE_SERVICE_ACCOUNT'); return { statusCode: 200, body: 'not set up' }; }
  const db = database(a), now = Date.now(); let sent = 0, bad = 0, list = [], error = ''; const codes = [];
  try { list = await db.due(now, 300); } catch (e) { error = e.message; console.error(e.message); }
  const due = list.length;
  while (list.length && Date.now() - now < 22000) (await Promise.allSettled(list.splice(0, 10).map((d) => one(a, db, d, now, codes)))).forEach((r) => { if (r.status === 'fulfilled') sent += r.value; else { bad++; console.error(r.reason && r.reason.message); } });
  await db.patch('system/reminders', { ranAt: now, due, sent, bad, error, refused: codes.slice(0, 10).join() }).catch((e) => console.error('run note:', e.message));
  console.log(`sent ${sent}, problems ${bad}, left over ${list.length}`); return { statusCode: 200, body: 'ok' };
};
