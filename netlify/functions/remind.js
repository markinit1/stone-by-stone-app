// Runs every 15 minutes (see netlify.toml) and sends the reminders whose time has come.
require('../../core.js'); require('../../reminders.js');
const { account, database, send } = require('../lib/server.js');
async function one(a, db, doc, now, codes) {
  const p = doc.data, slots = Array.isArray(p.slots) ? p.slots.filter(Reminders.valid).slice(0, 96) : [];
  let next; try { next = Reminders.nextAt(slots, p.tz, now); } catch (e) { next = null; }
  if (!(await db.claim(doc, next))) return 0;
  // A short history, shown in Settings so a missing reminder can be explained
  const save = (rows, more) => { const log = [...rows, ...(Array.isArray(p.log) ? p.log : [])].slice(0, 12); return db.patch('push/' + doc.id, { last: log[0], log, ...more }); };
  if (next === null) return 0;
  const due = Reminders.dueSlots(slots, p.tz, p.next, now); if (!due.length) { await save([{ at: now, what: 'late', time: '', why: '', names: '' }]); return 0; }
  const rows = []; let sent = 0, again = null;
  for (const slot of due) {
    try {
      const me = 'users/' + doc.id, profile = await db.get(me); if (!profile) return 0;
      const goals = (await db.list(me + '/goals')).map((g) => ({ ...g.data, id: g.id }));
      const days = {}, need = goals.some((g) => g.type === 'week') ? Core.weekOf(slot.date).filter((d) => d <= slot.date) : [slot.date];
      await Promise.all(need.map(async (d) => { const x = await db.get(`${me}/days/${d}`); if (x) days[d] = x.data; }));
      const msgs = Reminders.messages(profile.data, goals, days, slot), info = Reminders.about(profile.data, goals, days, slot), row = { at: now, time: slot.time, names: info.names };
      if (!msgs.length) { rows.unshift({ ...row, what: 'quiet', why: info.why }); continue; }
      const r = await send(a, db, doc.id, p.subs, msgs); codes.push(...r.problems); sent += r.sent;
      if (!r.sent && r.problems.some((c) => !(c >= 400 && c < 500))) throw new Error('alert service: ' + r.problems.join());
      rows.unshift({ ...row, what: r.sent ? 'sent' : 'failed', why: r.problems.join() });
    } catch (e) { // a passing problem: put this time back so the next run tries it again
      console.error('will retry:', e.message); codes.push('retry'); again = Reminders.moment(slot.date, slot.time, p.tz); rows.unshift({ at: now, time: slot.time, names: '', what: 'retry', why: String(e.message).slice(0, 80) }); break;
    }
  }
  await save(rows, again ? { next: again } : {}).catch(async (e) => { console.error('note:', e.message); if (again) await db.patch('push/' + doc.id, { next: again }); });
  return sent;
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
