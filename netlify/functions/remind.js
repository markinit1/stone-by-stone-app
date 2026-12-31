// Runs every 15 minutes (see netlify.toml) and sends the reminders whose time has come.
require('../../core.js'); require('../../reminders.js');
const { account, database, send } = require('../lib/server.js');
async function one(a, db, doc, now) {
  const p = doc.data, slots = Array.isArray(p.slots) ? p.slots.filter(Reminders.valid).slice(0, 96) : [];
  let next; try { next = Reminders.nextAt(slots, p.tz, now); } catch (e) { next = null; }
  if (!(await db.claim(doc, next)) || next === null) return 0;
  const due = Reminders.dueSlots(slots, p.tz, p.next, now); if (!due.length) return 0;
  const me = 'users/' + doc.id, profile = await db.get(me); if (!profile) return 0;
  const goals = (await db.list(me + '/goals')).map((g) => ({ ...g.data, id: g.id }));
  const slot = due[due.length - 1], days = {}, need = goals.some((g) => g.type === 'week') ? Core.weekOf(slot.date).filter((d) => d <= slot.date) : [slot.date];
  await Promise.all(need.map(async (d) => { const x = await db.get(`${me}/days/${d}`); if (x) days[d] = x.data; }));
  const msgs = Reminders.messages(profile.data, goals, days, slot);
  return msgs.length ? (await send(a, db, doc.id, p.subs, msgs)).sent : 0;
}
exports.handler = async () => {
  const a = account(); if (!a) { console.log('Reminders are waiting for FIREBASE_SERVICE_ACCOUNT'); return { statusCode: 200, body: 'not set up' }; }
  const db = database(a), now = Date.now(), list = await db.due(now, 300); let sent = 0, bad = 0;
  while (list.length && Date.now() - now < 22000) (await Promise.allSettled(list.splice(0, 10).map((d) => one(a, db, d, now)))).forEach((r) => { if (r.status === 'fulfilled') sent += r.value; else { bad++; console.error(r.reason && r.reason.message); } });
  console.log(`sent ${sent}, problems ${bad}, left over ${list.length}`); return { statusCode: 200, body: 'ok' };
};
