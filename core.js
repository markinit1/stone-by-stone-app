// Dates, goals and the daily cairn. No screen or database code, so it can be tested alone.
(function (root) {
  const pad = (n) => String(n).padStart(2, '0');
  // Always the phone's own date. toISOString() would roll over in the afternoon.
  const dateStr = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return dateStr(d); };
  const dow = (s) => parse(s).getDay();
  const weekOf = (s) => { const first = addDays(s, -dow(s)); return Array.from({ length: 7 }, (_, i) => addDays(first, i)); };
  const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  const mealAt = (d) => { const t = d.getHours() + d.getMinutes() / 60; return t < 4 ? 'Snack' : t < 10.5 ? 'Breakfast' : t < 15 ? 'Lunch' : t < 17 ? 'Snack' : 'Dinner'; };
  const MAX_STONES = 7;

  const entries = (day) => Object.entries((day && day.foods) || {}).map(([id, f]) => ({ id, ...f })).sort((a, b) => (a.at || 0) - (b.at || 0));
  const mealsLogged = (day) => new Set(entries(day).map((f) => f.meal).filter((m) => m !== 'Snack')).size;
  const totals = (list) => list.reduce((t, f) => ({ cal: t.cal + (+f.cal || 0), p: t.p + (+f.p || 0), c: t.c + (+f.c || 0), f: t.f + (+f.f || 0) }), { cal: 0, p: 0, c: 0, f: 0 });

  // One goal on one day. "due" means it belongs in that day's cairn even if it isn't done yet.
  function goalState(goal, date, days) {
    const day = days[date] || {}, raw = +((day.goals || {})[goal.id] || 0), began = !goal.created || date >= goal.created;
    if (goal.kind === 'water') { const v = +day.water || 0; return { value: v, target: goal.count, done: v >= goal.count, due: began }; }
    if (goal.kind === 'meals') { const v = mealsLogged(day); return { value: Math.min(v, goal.count), target: goal.count, done: v >= goal.count, due: began }; }
    if (goal.type === 'finish') return { value: raw, target: 1, done: goal.finished === date, due: false, over: !!goal.finished };
    if (goal.type === 'week') {
      const week = weekOf(date), count = week.filter((d) => +(((days[d] || {}).goals || {})[goal.id] || 0) > 0).length;
      const need = goal.count - count, after = 6 - dow(date);
      // A rest day is fine while enough days are left to reach the week's number
      return { value: count, target: goal.count, done: raw > 0, due: began && raw <= 0 && need > after };
    }
    const target = goal.type === 'check' ? 1 : goal.count, on = !goal.days || goal.days[dow(date)] !== false;
    return { value: raw, target, done: raw >= target, due: began && on, off: !on };
  }

  function cairn(goals, ids, date, days) {
    const list = (ids || []).map((id) => goals.find((g) => g.id === id)).filter(Boolean).slice(0, MAX_STONES).map((g) => goalState(g, date, days));
    const done = list.filter((s) => s.done).length;
    return { done, total: list.filter((s) => s.done || s.due).length };
  }

  // What was earned is saved with the day, so changing a goal later doesn't rewrite the past
  const isDone = (g, date, days) => { const d = days[date]; return d && d.got ? !!d.got[g.id] : goalState(g, date, days).done; };
  const dayScore = (goals, ids, date, days) => { const d = days[date]; return d && d.got ? { done: +d.stones || 0, total: +d.of || 0 } : cairn(goals, ids, date, days); };
  function earned(goals, ids, date, days) {
    const got = {}; goals.forEach((g) => { if (goalState(g, date, days).done) got[g.id] = true; });
    const s = cairn(goals, ids, date, days); return { got, stones: s.done, of: s.total };
  }
  // Days (or weeks) in a row. "more" means the streak runs past the oldest day loaded.
  function streak(g, today, days, oldest) {
    if (g.type === 'finish') return { n: 0 };
    let n = 0;
    if (g.type === 'week') {
      const met = (first) => Array.from({ length: 7 }, (_, i) => addDays(first, i)).filter((d) => +(((days[d] || {}).goals || {})[g.id] || 0) > 0).length >= g.count;
      let w = weekOf(today)[0]; if (met(w)) n++;
      for (w = addDays(w, -7); w >= oldest; w = addDays(w, -7)) { if (!met(w)) return { n, unit: 'week' }; n++; }
      return { n, unit: 'week', more: n > 0 && (!g.created || oldest > g.created) };
    }
    if (isDone(g, today, days)) n++;
    let d = addDays(today, -1);
    for (; d >= oldest; d = addDays(d, -1)) { if (isDone(g, d, days)) n++; else if (g.created && d < g.created) return { n, unit: 'day' }; else if (goalState(g, d, days).due) return { n, unit: 'day' }; }
    return { n, unit: 'day', more: n > 0 && (!g.created || oldest > g.created) };
  }

  // True when protein, carbs and fat are far from the calories given
  const oddNumbers = (f) => { if (f.cal === null || f.cal === undefined || f.p === null || f.c === null || f.f === null) return false; const est = f.p * 4 + f.c * 4 + f.f * 9; return Math.abs(est - f.cal) > Math.max(20, f.cal * 0.15); };
  const round1 = (v) => Math.round((+v || 0) * 10) / 10;
  const scale = (f, k) => ({ cal: Math.round((+f.cal || 0) * k), p: round1(f.p * k), c: round1(f.c * k), f: round1(f.f * k) });
  const macrosFor = (cal) => ({ p: Math.round(cal * 0.25 / 4), c: Math.round(cal * 0.45 / 4), f: Math.round(cal * 0.3 / 9) });
  // What you usually eat at a meal: your own choice first, then a food logged at it three or more times
  function usual(profile, foods, meal) {
    const set = profile && profile.usual && profile.usual[meal];
    if (set && set.items && set.items.length) return { name: set.items.map((i) => i.name).join(', '), items: set.items, chosen: true };
    const top = foods.filter((f) => ((f.meals || {})[meal] || 0) >= 3).sort((a, b) => b.meals[meal] - a.meals[meal])[0];
    return top ? { name: top.name, items: top.items || [{ ...top, qty: top.per100 ? (top.lastGrams || 100) / 100 : 1, amt: top.per100 ? (top.lastGrams || 100) + ' g' : top.per }], foodId: top.id } : null;
  }
  const findFoods = (foods, q) => { const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean); return foods.filter((f) => { const n = ((f.name || '') + ' ' + (f.brand || '')).toLowerCase(); return words.every((w) => n.includes(w)); }).sort((a, b) => (b.uses || 0) - (a.uses || 0) || (b.last || 0) - (a.last || 0)); };

  root.Core = { dateStr, parse, addDays, dow, weekOf, MEALS, mealAt, MAX_STONES, entries, mealsLogged, totals, goalState, cairn, isDone, dayScore, earned, streak, oddNumbers, round1, scale, macrosFor, usual, findFoods };
})(typeof window === 'undefined' ? globalThis : window);
