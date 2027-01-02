// When to remind and what to say. Used by the app and by the server, so both agree.
(function (root) {
  const C = root.Core, two = (n) => String(n).padStart(2, '0');
  const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const hhmm = (n) => two(Math.floor(n / 60)) + ':' + two(n % 60);
  const valid = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
  const round15 = (t) => hhmm(Math.round(mins(t) / 15) * 15 % 1440);
  const clock = (t) => { const n = mins(t); return (Math.floor(n / 60) + 11) % 12 + 1 + ':' + two(n % 60) + (n < 720 ? ' AM' : ' PM'); };
  const WATER = { mode: 'off', gap: 90, from: '08:00', to: '20:00', times: ['10:00', '13:00', '16:00', '19:00'], skip: true };
  const waterPlan = (p) => ({ ...WATER, ...((p && p.water) || {}) });

  function waterSlots(w) {
    if (w.mode === 'times') return [...new Set(w.times.filter(valid))].sort();
    if (w.mode !== 'every' || !valid(w.from) || !valid(w.to)) return [];
    const out = [], gap = Math.max(30, +w.gap || 90);
    for (let t = mins(w.from); t <= mins(w.to); t += gap) out.push(hhmm(t));
    return out;
  }
  const canRemind = (g) => valid(g.remind) && g.kind !== 'water' && g.type !== 'finish';
  function slotsFor(profile, goals) {
    const water = goals.some((g) => g.kind === 'water') ? waterSlots(waterPlan(profile)) : [];
    return [...new Set([...water, ...goals.filter(canRemind).map((g) => g.remind)])].sort();
  }

  // ---- time zones
  function local(ms, tz) {
    const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  }
  // The moment a wall clock in that zone shows this date and time (right across daylight saving changes)
  function moment(date, time, tz) {
    const want = Date.parse(`${date}T${time}:00Z`); let ms = want;
    for (let i = 0; i < 3; i++) { const l = local(ms, tz), off = Date.parse(`${l.date}T${l.time}:00Z`) - want; if (!off) break; ms -= off; }
    return ms;
  }
  function nextAt(slots, tz, after) {
    const first = local(after, tz).date;
    for (let i = 0; i < 3; i++) for (const t of slots) { const ms = moment(C.addDays(first, i), t, tz); if (ms > after) return ms; }
    return null;
  }
  // Slots whose time has come since "from". Anything over 40 minutes late is dropped, not sent late.
  function dueSlots(slots, tz, from, now) {
    const today = local(now, tz).date, out = [];
    for (const date of [C.addDays(today, -1), today]) for (const t of slots) { const ms = moment(date, t, tz); if (ms >= from && ms <= now && now - ms <= 40 * 60000) out.push({ date, time: t }); }
    return out;
  }

  function messages(profile, goals, days, { date, time }) {
    const out = [], w = waterPlan(profile), ws = waterSlots(w), i = ws.indexOf(time), wg = goals.find((g) => g.kind === 'water');
    if (wg && i >= 0) {
      const have = +((days[date] || {}).water) || 0, ahead = have >= wg.count * (i + 1) / ws.length;
      if (have < wg.count && !(w.skip && ahead)) out.push({ title: 'Time for some water', body: `${have} of ${wg.count} oz so far today.`, tag: 'water' });
    }
    const open = goals.filter((g) => canRemind(g) && g.remind === time).filter((g) => { const s = C.goalState(g, date, days); return !s.done && !s.off && !(g.type === 'week' && s.value >= g.count); });
    if (open.length === 1) out.push({ title: open[0].name, body: 'A stone is waiting for you.', tag: 'goals' });
    else if (open.length) { const n = open.map((g) => g.name); out.push({ title: open.length + ' stones are waiting', body: n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1], tag: 'goals' }); }
    return out;
  }
  // What a time was for, and why nothing was sent: done, off or pace
  function about(profile, goals, days, { date, time }) {
    const names = [], why = [], wg = goals.find((g) => g.kind === 'water');
    if (wg && waterSlots(waterPlan(profile)).includes(time)) { names.push(wg.name || 'Water'); why.push((+((days[date] || {}).water) || 0) >= wg.count ? 'done' : 'pace'); }
    goals.filter((g) => canRemind(g) && g.remind === time).forEach((g) => { names.push(g.name); why.push(C.goalState(g, date, days).off ? 'off' : 'done'); });
    return { names: names.join(', ').slice(0, 120), why: [...new Set(why)].length === 1 ? why[0] : '' };
  }
  root.Reminders = { WATER, mins, hhmm, valid, round15, clock, waterPlan, waterSlots, slotsFor, local, moment, nextAt, dueSlots, messages, about };
})(typeof window === 'undefined' ? globalThis : window);
