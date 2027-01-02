(function () {
  'use strict';
  firebase.initializeApp({
    apiKey: 'AIzaSyBTHWK3MGOAPZWZSTS3wuHxTPtdU59pZFw', authDomain: 'stone-by-stone-7ac81.firebaseapp.com', projectId: 'stone-by-stone-7ac81',
    storageBucket: 'stone-by-stone-7ac81.firebasestorage.app', messagingSenderId: '919222064897', appId: '1:919222064897:web:f73b9bdd2851b7696ded00'
  });
  const auth = firebase.auth(), db = firebase.firestore(), FV = firebase.firestore.FieldValue, C = Core, R = Reminders;
  try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) { /* works online only */ }

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const fmt = (n) => Math.round(+n || 0).toLocaleString('en-US');
  const g1 = (n) => String(C.round1(n));
  const val = (id) => ($(id) ? $(id).value.trim() : '');
  const numIn = (id, max) => { const t = val(id).replace(/,/g, ''); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN; };
  const newId = () => db.collection('x').doc().id;
  // Only #app scrolls. iPhones misplace pinned bars when the page itself scrolls and a keyboard closes.
  const scrollTo = (x, y) => { $('app').scrollTop = y; }, where = () => $('app').scrollTop;
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const S = { user: undefined, profile: undefined, goals: [], days: {}, foods: [], date: C.dateStr(new Date()), today: C.dateStr(new Date()), screen: 'today', sheet: null, err: '', busy: false, auth: 'in', food: null, form: null, setup: null, shown: 0, past: {}, weights: {}, prog: null, push: null };
  const meDoc = () => db.collection('users').doc(S.user.uid);
  const pushDoc = () => db.collection('push').doc(S.user.uid), allDays = () => ({ ...S.past, ...S.days });
  let unsub = [], weekUnsub = null, weekKey = '';

  // ---------- drawing
  const svg = (d, size = 24, w = 2.2, box = 24) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"></path></svg>`;
  const ROCK = [['#D6C6B4', '#A08D7C', '#54443B'], ['#BFB5AE', '#857A74', '#403632'], ['#E3C3A2', '#B58A68', '#60412F'], ['#CBBDB1', '#94857A', '#4B3E38'], ['#EBDDC9', '#BCA68F', '#6A5342'], ['#C0AFA6', '#8B7369', '#48362F'], ['#F0DFC6', '#C6A788', '#70533D']];
  const SIZES = [[140, 33, 0, -1], [120, 29, -6, 2], [106, 28, 5, -2], [88, 25, -4, 3], [73, 23, 4, -3], [56, 20, -2, 2], [38, 17, 2, -4]];
  // Water-worn outline: a flattened oval with a few seeded bumps
  function stonePath(w, h, seed) {
    const p = [], n = 14;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r = 1 + 0.035 * Math.sin(2 * a + seed) + 0.03 * Math.sin(3 * a + seed * 2.3) + 0.018 * Math.sin(5 * a + seed * 1.7);
      p.push([w / 2 + Math.sign(c) * Math.pow(Math.abs(c), 0.8) * w / 2 * r * 0.96, h / 2 + Math.sign(s) * Math.pow(Math.abs(s), 0.72) * h / 2 * r * 0.96]);
    }
    const at = (i) => p[(i + n) % n], f = (v) => v.toFixed(1);
    let d = 'M' + f(p[0][0]) + ' ' + f(p[0][1]);
    for (let i = 0; i < n; i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; d += ' C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(f).join(' '); }
    return d + ' Z';
  }
  function stone(key, w, h, i, rough) {
    const [a, b, c] = ROCK[i % 7], id = key + i, d = stonePath(w, h, i * 1.9 + 0.6);
    return `<svg aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;overflow:visible"><defs><linearGradient id="g${id}" x1=".3" y1="0" x2=".55" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>${rough ? `<filter id="f${id}" x="-5%" y="-10%" width="110%" height="120%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".22 .3" numOctaves="5" seed="${i * 7 + 3}" result="n"/><feDiffuseLighting in="n" surfaceScale="1.5" diffuseConstant="1.2" lighting-color="#fff" result="l"><feDistantLight azimuth="240" elevation="56"/></feDiffuseLighting><feComposite in="l" in2="SourceGraphic" operator="in" result="c"/><feBlend in="SourceGraphic" in2="c" mode="multiply"/></filter>` : ''}</defs><path d="${d}" fill="url(#g${id})"${rough ? ` filter="url(#f${id})"` : ''}/></svg>`;
  }
  const hollow = (w, h, i, color) => `<svg aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;overflow:visible"><path d="${stonePath(w, h, i * 1.9 + 0.6)}" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="4 4"/></svg>`;
  const LAND = `<svg class="land" aria-hidden="true" viewBox="0 0 390 290" preserveAspectRatio="none"><path d="M0 206 L58 170 L104 196 L170 146 L236 200 L300 174 L390 214 V290 H0Z" fill="#DE9058"/><path d="M0 226 L70 206 L140 224 L214 200 L300 222 L390 204 V290 H0Z" fill="#B9623C"/><path d="M0 246 C70 226 130 240 200 238 C270 234 330 228 390 240 V290 H0Z" fill="#54302A"/></svg>`;
  const SUN = '<div class="sun" aria-hidden="true"></div>';
  const SHADE = '<div style="width:160px;height:14px;border-radius:50%;background:#331B17;left:-72px;bottom:-6px"></div>';
  function cairnArt(done, total, dropLast) {
    let y = 0;
    return SHADE + SIZES.slice(0, total).map(([w, h, dx, turn], i) => {
      const at = `left:${-w / 2 + dx}px;bottom:${y}px;transform:rotate(${turn}deg)`; y += h - 2;
      return `<div style="${at}"${dropLast && i === done - 1 ? ' class="drop"' : ''}>${i < done ? stone('c', w, h, i, true) : hollow(w, h, i, '#8A4B30')}</div>`;
    }).join('');
  }
  const BRAND = `<span class="brand"><svg aria-hidden="true" width="22" height="20" viewBox="0 0 22 20" fill="currentColor"><rect y="13.5" width="22" height="6.5" rx="3.2"/><rect x="3" y="6.5" width="16" height="6" rx="3"/><rect x="6.5" y=".5" width="9" height="5" rx="2.5"/></svg>Stone by Stone</span>`;
  const err = () => (S.err ? `<p class="err" role="alert">${esc(S.err)}</p>` : '');
  const chip = (act, v, label, on) => `<button class="chip" data-a="${act}" data-v="${esc(v)}" aria-pressed="${!!on}">${esc(label)}</button>`;

  // ---------- screens
  function signIn() {
    const up = S.auth === 'up', forgot = S.auth === 'forgot';
    return `<div class="welcome"><div class="hero"><div class="stage">${SUN}${LAND}<div class="left">${BRAND}<h1 style="margin-top:10px">${up ? 'Start your cairn' : 'Small steps, stacked daily'}</h1></div><div id="cairn">${cairnArt(5, 5)}</div></div></div>
    <main class="wrap">${err()}${S.note ? `<p class="warn" role="status">${esc(S.note)}</p>` : ''}
    <form class="card" data-f="auth">
      ${up ? '<label class="field">Your first name<input id="a-name" autocomplete="given-name" maxlength="40" required></label>' : ''}
      <label class="field">Email<input id="a-email" type="email" autocomplete="email" autocapitalize="off" required></label>
      ${forgot ? '' : `<label class="field">Password<input id="a-pass" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="6" required></label>`}
      <button class="btn sun wide"${S.busy ? ' disabled' : ''}>${forgot ? 'Send reset email' : up ? 'Create account' : 'Sign in'}</button>
      ${up || forgot ? '' : '<button type="button" class="link" data-a="authMode" data-v="forgot">Forgot your password?</button>'}
    </form>
    ${forgot ? '' : '<button class="btn wide line" data-a="google">Continue with Google</button>'}
    <button class="link" data-a="authMode" data-v="${up || forgot ? 'in' : 'up'}">${up || forgot ? 'Back to sign in' : 'New here? Create an account'}</button></main></div>`;
  }

  const IDEAS = {
    Water: { kind: 'water', type: 'amount', count: 80, unit: 'oz' }, 'Meals logged': { kind: 'meals', type: 'amount', count: 2, unit: 'meals' },
    'Bible reading': { type: 'check', verb: 'I read' }, Prayer: { type: 'check', verb: 'I prayed' }, Walk: { type: 'amount', count: 30, unit: 'minutes' },
    Run: { type: 'week', count: 3 }, 'Read a book': { type: 'amount', count: 20, unit: 'pages' }, Workout: { type: 'week', count: 3 }, Stretch: { type: 'check' }, 'Finish a 5K': { type: 'finish' }
  };
  const makeGoal = (name, o) => ({ name, type: 'check', count: 1, unit: '', days: DAYS.map(() => true), remind: '', created: S.today, ...o });
  function setup() {
    const s = S.setup || (S.setup = { picks: ['Water', 'Meals logged'], meals: 2, noCal: false });
    return `<div class="top"><div class="wrap"><h1>Set up your cairn</h1><p>Each goal you finish in a day sets one stone. You can change all of this later.</p></div></div><main class="wrap">${err()}
    <section class="card"><label class="field">What should we call you?<input id="s-name" maxlength="40" autocomplete="given-name" value="${esc(s.name !== undefined ? s.name : (S.user.displayName || '').split(' ')[0])}"></label></section>
    <section class="card"><div class="stack"><h2>Pick your stones</h2><p class="soft">Choose up to seven. ${s.picks.length} picked.</p></div><div class="chips">${Object.keys(IDEAS).filter((k) => IDEAS[k].type !== 'finish').map((k) => chip('pick', k, k, s.picks.includes(k))).join('')}</div></section>
    ${s.picks.includes('Meals logged') ? `<section class="card"><div class="stack"><h2>Meals I plan each day</h2><p class="soft">Log that many and your food stone is set. Snacks are a bonus.</p></div><div class="chips even">${[2, 3].map((n) => chip('setupMeals', n, n + ' meals', s.meals === n)).join('')}</div></section>` : ''}
    <section class="card"><label class="field">Daily calorie goal, if you want one<input id="s-cal" inputmode="numeric" placeholder="Leave empty to only track" value="${esc(s.cal || '')}"></label></section>
    <button class="btn sun wide" data-a="finishSetup"${S.busy ? ' disabled' : ''}>Start building</button><button class="link" data-a="signOut">Sign out</button></main>`;
  }

  const dayDoc = () => S.days[S.date] || {};
  const dayName = () => (S.date === S.today ? 'Today' : S.date === C.addDays(S.today, -1) ? 'Yesterday' : C.parse(S.date).toLocaleDateString('en-US', { weekday: 'long' }));
  const cairnIds = () => (S.profile.cairn || []).filter((id) => S.goals.some((g) => g.id === id)).slice(0, C.MAX_STONES);

  function today() {
    const day = dayDoc(), list = C.entries(day), t = C.totals(list), target = S.profile.calories, m = S.profile.macros;
    const { done, total } = C.cairn(S.goals, cairnIds(), S.date, S.days);
    const dropLast = S.shownDate === S.date && done > S.shown; S.shown = done; S.shownDate = S.date;
    const h = new Date().getHours(), hi = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const water = S.goals.find((g) => g.kind === 'water'), wv = +day.water || 0, n = 10;
    const colors = { p: '#A5401A', c: '#D79A35', f: '#7A5648' };
    const macro = (k, name) => `<div><b>${name}</b>${m ? `<div class="bar"><i style="width:${Math.min(100, m[k] ? t[k] / m[k] * 100 : 0)}%;background:${colors[k]}"></i></div>` : ''}<span class="soft">${g1(t[k])}${m ? ' of ' + m[k] : ''} g</span></div>`;
    const rows = S.goals.filter((g) => !g.kind && !(g.type === 'finish' && g.finished && g.finished !== S.date)).sort(byCairn).map((g, i) => goalRow(g, i)).join('');
    const left = target ? target - t.cal : 0;
    return `<div class="hero"><div class="stage">${SUN}${LAND}
      <div class="left">${BRAND}<div class="day"><button class="icon" data-a="day" data-v="-1" aria-label="Day before">${svg('M15 5 L8 12 L15 19', 20)}</button><span>${esc(C.parse(S.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }))}</span><button class="icon" data-a="day" data-v="1" aria-label="Day after"${S.date >= S.today ? ' style="visibility:hidden"' : ''}>${svg('M9 5 L16 12 L9 19', 20)}</button></div>
      <h1>${S.date === S.today ? `${hi}, ${esc(S.profile.name || 'friend')}` : esc(dayName())}</h1></div>
      <div id="cairn">${cairnArt(done, total, dropLast)}</div>
      <p class="count"><span class="big">${done} of ${total}</span>${total && done >= total ? 'stones. Cairn complete!' : 'stones set'}</p></div></div>
    <main class="wrap">${err()}
    <section class="card"><div class="row"><button class="stack" data-a="go" data-v="day" style="border:0;background:none;padding:0;text-align:left"><span class="big cal">${target ? fmt(Math.abs(left)) : fmt(t.cal)}</span><span class="soft">${target ? (left < 0 ? 'calories past ' : 'calories left of ') + fmt(target) : 'calories logged'}</span></button><button class="btn dark" data-a="go" data-v="food">Log food</button></div>
      <div class="macros">${macro('p', 'Protein')}${macro('c', 'Carbs')}${macro('f', 'Fat')}</div>
      ${list.length ? `<button class="link" data-a="go" data-v="day" style="align-self:flex-start;margin:-6px 0 -10px -4px">See ${list.length === 1 ? 'the food' : 'all ' + list.length + ' foods'} logged</button>` : ''}</section>
    ${water ? `<section class="card"><div class="row"><div class="stack"><h2>Water: ${fmt(wv)} of ${fmt(water.count)} oz</h2><span class="soft">${wv >= water.count ? 'Goal reached' : fmt(water.count - wv) + ' oz to go'}</span></div><button class="btn water" data-a="water" data-v="8">+8 oz</button></div>
      <div class="cups" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${wv / water.count * n >= i + 1 - 0.01 ? ' class="on"' : ''}></i>`).join('')}</div>
      <button class="link" data-a="sheet" data-v="water" style="align-self:flex-start;margin:-6px 0 -10px -4px">Other amount</button></section>` : ''}
    ${rows ? `<section class="card list">${rows}</section>` : ''}
    <button class="btn wide line" data-a="newGoal">Add a goal</button></main>`;
  }
  const byCairn = (a, b) => { const ids = cairnIds(), x = ids.indexOf(a.id), y = ids.indexOf(b.id); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || (a.name > b.name ? 1 : -1); };
  function detail(g, s) {
    if (g.type === 'finish') return s.over ? 'Finished!' : g.by ? 'Finish by ' + C.parse(g.by).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'Finish line';
    if (g.type === 'week') return `${s.value} of ${g.count} this week`;
    if (g.type === 'amount') return `${fmt(s.value)} of ${fmt(g.count)} ${g.unit}` + (s.off ? ', day off' : '');
    return s.done ? 'Done' : s.off ? 'Day off' : 'Not yet';
  }
  function goalRow(g, i) {
    const s = C.goalState(g, S.date, S.days);
    const check = `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5 L6.5 12 L13 4.5"/></svg>`;
    return `<button class="item" data-a="tapGoal" data-v="${esc(g.id)}"${g.type === 'amount' ? '' : ` aria-pressed="${s.done}"`}><span class="pebble">${s.done ? stone('r', 40, 28, i) + check : hollow(40, 28, i, '#A08470')}</span><span class="stack grow"><b>${esc(g.name)}</b><span>${esc(detail(g, s))}</span></span><span class="go${s.done ? ' done' : ''}">${s.done ? 'Done' : g.type === 'amount' ? 'Log it' : g.type === 'finish' ? 'I did it' : esc(g.verb || 'Done today')}</span></button>`;
  }

  // ---------- food
  const freshFood = (meal) => ({ meal: meal || (S.date === S.today ? C.mealAt(new Date()) : 'Dinner'), method: 'scan', item: null, qty: 1, q: '', edit: false, text: '' });
  function food() {
    const f = S.food || (S.food = freshFood()), u = C.usual(S.profile, S.foods, f.meal);
    const uc = u && C.totals(u.items.map((i) => ({ ...C.scale(i, i.qty || 1) })));
    return `<div class="top"><div class="wrap"><div class="row"><h1>Add food</h1><span id="left" style="font-weight:600;font-size:15px">${leftText()}</span></div>${S.date === S.today ? '' : `<p style="font-weight:600">Logging for ${esc(dayName().toLowerCase())}</p>`}
      <div class="chips even">${C.MEALS.map((m) => chip('meal', m, m, f.meal === m)).join('')}</div></div></div>
    <main class="wrap">${err()}
    ${u && !f.item ? `<section class="card row" style="flex-direction:row"><div class="stack grow"><h2>${u.chosen ? 'Usual ' : 'Frequent '}${f.meal.toLowerCase()}</h2><span class="soft">${esc(u.name)}, ${fmt(uc.cal)} cal</span></div><button class="btn sun" data-a="addUsual">Add</button></section>` : ''}
    ${f.item ? itemCard(f) : `<section class="card"><div class="tabs">${[['scan', 'Scan'], ['photo', 'Photo'], ['text', 'Describe']].map(([k, n]) => `<button data-a="method" data-v="${k}" aria-pressed="${f.method === k}">${n}</button>`).join('')}</div>${method(f)}</section>`}
    <section class="card" style="padding-bottom:6px;gap:6px"><h2>My foods</h2>${S.foods.length ? `<input id="q" type="search" aria-label="Search my foods and meals" placeholder="Search foods and meals" value="${esc(f.q)}" autocomplete="off">` : ''}<div id="found">${foundList(f.q)}</div></section><button class="btn wide line" data-a="go" data-v="day">See ${S.date === S.today ? "today's" : "this day's"} food</button></main>`;
  }
  function method(f) {
    if (S.busy) return `<div class="shot" role="status" style="cursor:default">${S.busy === 'code' ? 'Looking it up' : 'Working out the numbers'}</div>`;
    if (f.method === 'photo') return `<label class="shot">${svg('M4 8 H7.5 L9 5.5 H15 L16.5 8 H20 V19 H4 Z M12 16.5 A3.3 3.3 0 1 0 12 9.9 A3.3 3.3 0 1 0 12 16.5', 40, 1.8)}Take a photo of your food<input type="file" accept="image/*" data-c="photo" aria-label="Take or choose a photo of your food"></label>`;
    if (f.method === 'scan' && f.rest) return `<button class="shot" data-a="method" data-v="scan">${svg('M4 5 V19 M8 5 V19 M11 5 V19 M15 5 V19 M17 5 V19 M20 5 V19', 40, 1.8)}Scan another</button>`;
    if (f.method === 'scan') return `<div class="view"><video id="cam" playsinline muted autoplay></video><i></i></div><p class="soft" style="text-align:center">Fill the box with the barcode</p><form data-f="code" class="row"><input id="code" inputmode="numeric" autocomplete="off" aria-label="Barcode number" placeholder="Or type the number"><button class="btn">Look up</button></form>${f.missing ? `<div class="warn">No food found for ${esc(f.missing)}. Photograph its nutrition label and I'll remember it for next time.</div><label class="btn sun wide" style="position:relative;overflow:hidden">Photograph the label<input type="file" accept="image/*" data-c="label" aria-label="Photograph the nutrition label" style="position:absolute;inset:0;opacity:0;height:100%"></label>` : ''}`;
    return `<form data-f="text" style="display:flex;flex-direction:column;gap:12px"><label class="field">What did you eat?<textarea id="desc" maxlength="500" placeholder="Two eggs and a slice of toast with butter">${esc(f.text)}</textarea></label><button class="btn sun wide">Estimate it</button></form>`;
  }
  const leftText = () => { const t = C.totals(C.entries(dayDoc())).cal, goal = S.profile.calories; return goal ? (t > goal ? fmt(t - goal) + ' cal past goal' : fmt(goal - t) + ' cal left') : fmt(t) + ' cal logged'; };
  const factor = (f) => (f.item.per100 ? (f.grams || 0) / 100 : f.qty);
  function factsHtml(f) {
    const i = f.item, s = C.scale(i, factor(f)), show = (v, n) => (v === null ? '?' : g1(n));
    return `<p><span class="big cal">${i.cal === null ? '?' : fmt(s.cal)}</span> <b>calories</b></p><div class="facts"><span><b>${show(i.p, s.p)} g</b> protein</span><span><b>${show(i.c, s.c)} g</b> carbs</span><span><b>${show(i.f, s.f)} g</b> fat</span></div>`;
  }
  function itemCard(f) {
    const i = f.item, est = i.src === 'estimate';
    const facts = `<div class="row"><span class="stack grow"><h2>${esc(i.name)}</h2><span class="soft">${esc(est ? 'Estimate. Adjust it if it looks off.' : [i.brand, i.per100 ? 'Listed per 100 g' : i.per].filter(Boolean).join(', '))}</span></span><button class="icon" data-a="dropItem" aria-label="Cancel">${svg('M6 6 L18 18 M18 6 L6 18')}</button></div>`;
    if (f.edit) return `<section class="card">${`<div class="row"><h2>Fix the numbers</h2><button class="link" data-a="stopEdit">Cancel</button></div>`}<label class="field">Name<input id="e-name" maxlength="60" value="${esc(i.name)}"></label>${i.per100 ? '<p class="soft">Enter the amounts for 100 g.</p>' : `<label class="field">Serving<input id="e-per" maxlength="60" value="${esc(i.per)}"></label>`}<div class="fields">${numField('e-cal', 'Calories', i.cal)}${numField('e-p', 'Protein (g)', i.p)}${numField('e-c', 'Carbs (g)', i.c)}${numField('e-f', 'Fat (g)', i.f)}</div><button class="btn dark wide" data-a="saveEdit">Use these numbers</button></section>`;
    return `<section class="card">${facts}
      <div id="facts" style="display:flex;flex-direction:column;gap:14px">${factsHtml(f)}</div>
      ${i.parts && i.parts.length > 1 ? `<p class="soft">${i.parts.map((p) => esc(`${p.name}, ${p.amount} (${p.cal})`)).join('<br>')}</p>` : ''}
      ${i.cal === null ? '<p class="warn">The calories are missing. Tap Fix the numbers and copy them from the label.</p>' : !est && C.oddNumbers(i) ? "<p class=\"warn\">These numbers don't quite add up. Check them against the label.</p>" : est && i.sure === 'low' ? '<p class="warn">This one was hard to judge, so give the numbers a second look.</p>' : ''}
      ${i.per100 ? `<label class="field">How much did you have, in grams?<input id="grams" inputmode="decimal" value="${esc(f.grams || '')}" placeholder="Such as 30"></label>` : `<div class="step"><button data-a="qty" data-v="-0.5" aria-label="Less">−</button><b>${f.qty} ${f.qty === 1 ? 'serving' : 'servings'}</b><button data-a="qty" data-v="0.5" aria-label="More">+</button></div>`}
      <button class="btn dark wide" data-a="addItem"${i.cal === null ? ' disabled' : ''}>Add to ${f.meal.toLowerCase()}</button><button class="link" data-a="startEdit">Fix the numbers</button></section>`;
  }
  const numField = (id, label, v) => `<label class="field">${label}<input id="${id}" inputmode="decimal" value="${v === null || v === undefined ? '' : esc(v)}"></label>`;
  function foundList(q) {
    if (!S.foods.length) return '<p class="soft" style="padding-bottom:12px">Everything you log is saved here, so next time it takes one tap.</p>';
    const hits = C.findFoods(S.foods, q).slice(0, q.trim() ? 25 : 8);
    if (!hits.length) return '<p class="soft" style="padding:10px 0 14px">Nothing saved by that name yet. Add it by scan, photo or description and it will be here next time.</p>';
    return hits.map((x) => `<div class="item"><button class="stack grow" data-a="openFood" data-v="${esc(x.id)}" style="border:0;background:none;padding:0;text-align:left;min-height:44px;justify-content:center"><b>${esc(x.name)}</b><span>${fmt(x.cal)} cal, ${esc(x.items ? x.items.length + ' foods' : x.per)}</span></button><button class="add" data-a="quick" data-v="${esc(x.id)}" aria-label="Add ${esc(x.name)}">${svg('M12 4 V20 M4 12 H20', 20, 2.6)}</button></div>`).join('');
  }
  function dayFoods() {
    const list = C.entries(dayDoc()), t = C.totals(list);
    return `<div class="top"><div class="wrap"><div class="row" style="justify-content:flex-start"><button class="icon" data-a="go" data-v="today" aria-label="Back to Today" style="margin-left:-10px">${svg('M15 4 L7 12 L15 20', 24, 2.6)}</button><h1>${esc(dayName())}'s food</h1></div><p style="font-weight:600">${fmt(t.cal)} cal, ${g1(t.p)} g protein, ${g1(t.c)} g carbs, ${g1(t.f)} g fat</p></div></div><main class="wrap">${err()}
    ${C.MEALS.map((m) => { const x = list.filter((e) => e.meal === m); return x.length ? `<section class="card" style="padding-bottom:8px;gap:8px"><div class="row"><h2>${m}</h2><span class="soft">${fmt(C.totals(x).cal)} cal</span></div><div>${x.map((e) => `<button class="item" data-a="sheet" data-v="entry:${esc(e.id)}"><span class="stack grow"><b>${esc(e.name)}</b><span>${esc(e.amt || '')}</span></span><span class="soft">${fmt(e.cal)} cal</span></button>`).join('')}</div><div class="row" style="justify-content:flex-start;gap:14px;border-top:1px solid var(--line)"><button class="link" data-a="makeUsual" data-v="${m}">Make this my usual</button>${x.length > 1 ? `<button class="link" data-a="sheet" data-v="meal:${m}">Save as a meal</button>` : ''}</div></section>` : ''; }).join('') || '<section class="card"><p>Nothing logged yet.</p></section>'}
    <button class="btn sun wide" data-a="go" data-v="food">Add food</button></main>`;
  }

  // ---------- goals
  function goals() {
    const ids = cairnIds(), inC = S.goals.filter((g) => ids.includes(g.id)).sort(byCairn), rest = S.goals.filter((g) => !ids.includes(g.id)).sort(byCairn);
    const what = (g) => (g.type === 'check' ? (g.days && g.days.some((d) => !d) ? g.days.filter(Boolean).length + ' days a week' : 'Every day') : g.type === 'week' ? (g.count === 1 ? 'Once a week' : g.count + ' times a week') : g.type === 'finish' ? detail(g, { over: !!g.finished }) : `${fmt(g.count)} ${g.unit} a day`);
    const row = (g, extra) => `<div class="item"><button class="stack grow" data-a="editGoal" data-v="${esc(g.id)}" style="border:0;background:none;padding:0;text-align:left;min-height:50px;justify-content:center"><b>${esc(g.name)}</b><span>${esc(what(g))}</span></button>${extra}</div>`;
    return `<div class="top"><div class="wrap"><div class="row"><div class="stack"><h1>Goals</h1><span style="font-size:15px;font-weight:500">${ids.length} of 7 stones chosen</span></div><button class="btn dark" data-a="newGoal">Add a goal</button></div></div></div><main class="wrap">${err()}
    <section class="card list">${inC.map((g) => row(g, `<button class="link" data-a="unstone" data-v="${esc(g.id)}">Take out</button>`)).join('') || '<p style="padding:14px 0">No stones yet. Add a goal to start your cairn.</p>'}</section>
    ${rest.length ? `<section class="card" style="gap:6px;padding-bottom:6px"><div class="stack"><h2>Also tracking</h2><p class="soft">These count, but don't hold up your cairn.</p></div><div>${rest.map((g) => row(g, g.type === 'finish' ? '' : `<button class="btn" data-a="stone" data-v="${esc(g.id)}">Give it a stone</button>`)).join('')}</div></section>` : ''}</main>`;
  }
  const part = (t) => (!t ? 0 : t < '11:00' ? 1 : t < '17:00' ? 2 : 3);
  const UNITS = { pages: [5, 20], minutes: [5, 30], oz: [8, 64], miles: [1, 2], steps: [500, 8000], times: [1, 3] };
  function goalForm() {
    const f = S.form, special = !!f.kind, amt = f.type === 'amount';
    const used = S.goals.map((g) => g.kind).filter(Boolean);
    return `<div class="top"><div class="wrap"><div class="row" style="justify-content:flex-start"><button class="icon" data-a="go" data-v="goals" aria-label="Back to Goals" style="margin-left:-10px">${svg('M15 4 L7 12 L15 20', 24, 2.6)}</button><h1>${f.id ? 'Change goal' : 'Add a goal'}</h1></div></div></div><main class="wrap">${err()}
    <section class="card">${f.id ? '' : `<h2>Start with an idea</h2><div class="chips">${Object.keys(IDEAS).filter((k) => !IDEAS[k].kind || !used.includes(IDEAS[k].kind)).map((k) => chip('idea', k, k, f.name === k)).join('')}</div>`}<label class="field">${f.id ? 'Name' : 'Or name your own'}<input id="g-name" maxlength="40" value="${esc(f.name)}"></label></section>
    <section class="card">${special ? `<h2>${f.kind === 'water' ? 'Daily water' : 'Meals I plan each day'}</h2>` : `<h2>How will you track it?</h2><div class="types">${[['check', 'Check it off', 'Prayer, stretching'], ['amount', 'Daily amount', '20 pages, 30 minutes'], ['week', 'Times a week', '3 runs, 2 workouts'], ['finish', 'Finish line', 'A 5K, a whole book']].map(([k, n, e]) => `<button data-a="gtype" data-v="${k}" aria-pressed="${f.type === k}"><b>${n}</b>${e}</button>`).join('')}</div>`}
      ${amt || f.type === 'week' ? `<div class="step"><button data-a="gcount" data-v="-1" aria-label="Less">−</button><b><span class="big">${fmt(f.count)}</span>${f.type === 'week' ? (f.count === 1 ? 'time a week' : 'times a week') : esc(f.unit) + ' a day'}</b><button data-a="gcount" data-v="1" aria-label="More">+</button></div>` : ''}
      ${amt && !special ? `<div class="chips">${Object.keys(UNITS).map((u) => chip('gunit', u, u, f.unit === u)).join('')}</div>` : ''}
      ${(amt && !special) || f.type === 'check' ? `<div class="chips even">${DAYS.map((d, i) => `<button class="chip" data-a="gday" data-v="${i}" aria-label="${d}" aria-pressed="${f.days[i]}">${d[0]}</button>`).join('')}</div>` : ''}
      ${f.type === 'finish' ? `<label class="field">Finish by, if you have a date<input id="g-by" type="date" min="${S.today}" value="${esc(f.by || '')}"></label>` : ''}
      <p class="soft">${f.kind === 'meals' ? 'Snacks add to your calories but are never required.' : f.kind === 'water' ? 'You can log any amount from Today.' : f.type === 'week' ? 'Any days you like. A rest day never holds up your cairn.' : f.type === 'finish' ? 'One big goal to celebrate. It sits under Also tracking.' : 'On days you turn off, this stone is left out of your cairn.'}</p></section>
    ${f.type === 'finish' || f.kind === 'water' ? '' : `<section class="card"><h2>Remind me</h2><div class="chips even">${[['', 'None'], ['07:00', 'Morning'], ['12:00', 'Midday'], ['19:00', 'Evening']].map(([v, n]) => chip('gremind', v, n, part(f.remind) === part(v))).join('')}</div>${f.remind ? `<label class="field row" style="flex-direction:row">Exact time<input id="g-at" type="time" step="900" value="${esc(f.remind)}" style="width:150px"></label>${pushOn() ? '' : '<p class="soft">Turn on alerts in Settings to get this on your phone.</p>'}` : ''}</section>`}
    ${f.kind === 'water' ? '<p class="soft">Water reminders are in Settings.</p>' : ''}
    <button class="btn sun wide" data-a="saveGoal"${S.busy ? ' disabled' : ''}>${f.id ? 'Save changes' : 'Set this goal'}</button>${f.id ? '<button class="link" data-a="sheet" data-v="delGoal">Delete this goal</button>' : ''}</main>`;
  }

  function settings() {
    const p = S.profile, m = p.macros || {};
    return `<div class="top"><div class="wrap"><h1>Settings</h1></div></div><main class="wrap">${err()}
    <section class="card"><label class="field">Name<input id="p-name" maxlength="40" value="${esc(p.name)}"></label></section>
    <section class="card"><div class="stack"><h2>Daily food goals</h2><p class="soft">Leave calories empty to track without a goal.</p></div><label class="field">Calories<input id="p-cal" inputmode="numeric" value="${esc(p.calories || '')}"></label><div class="fields" style="grid-template-columns:repeat(3,minmax(0,1fr))">${numField('p-p', 'Protein (g)', m.p)}${numField('p-c', 'Carbs (g)', m.c)}${numField('p-f', 'Fat (g)', m.f)}</div><button class="link" data-a="fillMacros" style="align-self:flex-start">Fill in protein, carbs and fat for me</button></section>
    <button class="btn sun wide" data-a="saveSettings">Save</button>
    <div id="rem" style="display:flex;flex-direction:column;gap:12px">${remCards()}</div>
    <section class="card"><p>Signed in as <b style="overflow-wrap:anywhere">${esc(S.user.email)}</b></p><button class="btn line wide" data-a="signOut">Sign out</button></section>
    <p class="soft">Barcode data comes from <a href="https://openfoodfacts.org" target="_blank" rel="noopener" style="color:inherit">Open Food Facts</a> (ODbL) and USDA FoodData Central. Photos and descriptions go to Claude, an AI, for the estimate and aren't saved in the app. Estimates can be wrong, so don't rely on them for medical decisions.</p></main>`;
  }

  // ---------- reminders on this phone
  const device = (() => { try { return localStorage.sbsDevice || (localStorage.sbsDevice = 'd' + Math.random().toString(36).slice(2, 12)); } catch (e) { return 'd' + Math.random().toString(36).slice(2, 12); } })();
  const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isPhoneTab = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
  const pushOn = () => canPush() && Notification.permission === 'granted' && !!(S.push && S.push.subs && S.push.subs[device]);
  const waterNow = () => S.water || (S.water = R.waterPlan(S.profile));
  function waterNote(w) {
    const n = R.waterSlots(w);
    if (w.mode === 'off') return 'No water reminders.';
    if (!n.length) return w.mode === 'times' ? 'Add a time to get your first reminder.' : 'Pick an end time that is later than the start.';
    return `${n.length} ${n.length === 1 ? 'reminder' : 'reminders'} a day${w.mode === 'every' ? ', the last at ' + R.clock(n[n.length - 1]) : ''}. They stop once you reach your goal. Changes here save right away.`;
  }
  const dayWord = (ms) => { const d = C.dateStr(new Date(ms)); return d === S.today ? 'today' : d === C.addDays(S.today, 1) ? 'tomorrow' : d === C.addDays(S.today, -1) ? 'yesterday' : short(d); };
  const clockAt = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const nextText = () => { const n = R.nextAt(R.slotsFor(S.profile, S.goals), zone(), Date.now()); return n ? `Next check: ${dayWord(n)} at ${clockAt(n)}.` : 'No reminder times are set yet.'; };
  function history() {
    const l = S.push ? S.push.log || (S.push.last ? [S.push.last] : []) : []; if (!l.length) return '';
    const say = (x) => ({ sent: 'Sent', quiet: 'Not sent, ' + ({ done: 'already done', off: 'day off', pace: 'on pace' }[x.why] || 'on pace or already done'), failed: 'Not delivered' + (x.why ? ' (code ' + x.why + ')' : ''), late: 'Skipped, running too late', retry: 'Trouble sending, trying again' }[x.what] || x.what);
    return `<div class="stack" style="gap:8px;border-top:1px solid var(--line);padding-top:12px"><b>Recent reminders</b>${l.slice(0, 6).map((x) => `<div class="row" style="align-items:flex-start"><span class="stack"><span>${esc(x.names || 'Reminder')}</span><span class="soft">${esc(say(x))}</span></span><span class="soft" style="flex:none">${esc((dayWord(x.at) === 'today' ? '' : dayWord(x.at) + ' ') + (x.time ? R.clock(x.time) : clockAt(x.at)))}</span></div>`).join('')}</div>`;
  }
  function remCards() {
    const w = waterNow(), h = Math.floor(w.gap / 60), m = w.gap % 60, on = pushOn();
    const alerts = on ? `<div class="stack"><p>Alerts are on for this phone.</p><p class="soft">${esc(nextText())}</p></div>` + '<div class="row"><button class="btn grow" data-a="testPush">Send a test</button><button class="btn line grow" data-a="pushOff">Turn off</button></div>' + history()
      : isPhoneTab() ? '<p>On an iPhone, alerts only work from the Home Screen. In Safari, tap Share, then Add to Home Screen, and open Stone by Stone from there.</p>'
      : !canPush() ? "<p>This browser can't show alerts.</p>"
      : Notification.permission === 'denied' ? '<p>Alerts are blocked for this app. Turn them on in your phone settings under Notifications, then come back.</p>'
      : `<p class="soft">Get your water and goal reminders on this phone.</p><button class="btn dark wide" data-a="pushOn"${S.pushBusy ? ' disabled' : ''}>${S.pushBusy ? 'Turning on' : 'Turn on alerts'}</button>`;
    return `<section class="card"><h2>Alerts</h2>${S.pushMsg ? `<p class="warn" role="status">${esc(S.pushMsg)}</p>` : ''}${alerts}</section>
    ${S.goals.some((g) => g.kind === 'water') ? `<section class="card"><h2>Water reminders</h2><div class="chips even" style="grid-auto-columns:auto">${[['every', 'Every so often'], ['times', 'At set times'], ['off', 'Off']].map(([k, n]) => chip('wmode', k, n, w.mode === k)).join('')}</div>
      ${w.mode === 'every' ? `<div class="step"><button data-a="wgap" data-v="-15" aria-label="15 minutes less">−</button><b>Every ${[h ? h + ' hr' : '', m ? m + ' min' : ''].filter(Boolean).join(' ')}</b><button data-a="wgap" data-v="15" aria-label="15 minutes more">+</button></div><div class="fields"><label class="field">From<input id="w-from" type="time" step="900" value="${esc(w.from)}"></label><label class="field">Until<input id="w-to" type="time" step="900" value="${esc(w.to)}"></label></div>` : ''}
      ${w.mode === 'times' ? `<div class="chips">${R.waterSlots(w).map((t) => `<button class="chip" data-a="wdrop" data-v="${t}" aria-label="Remove ${R.clock(t)}" style="display:flex;align-items:center;gap:8px">${R.clock(t)}${svg('M3 3 L11 11 M11 3 L3 11', 14, 2.2, 14)}</button>`).join('')}</div><div class="row"><input id="w-new" type="time" step="900" aria-label="New reminder time" value="${esc(S.newTime || '12:00')}"><button class="btn sun" data-a="wadd">Add time</button></div>` : ''}
      <p class="soft" id="w-note">${esc(waterNote(w))}</p>
      ${w.mode === 'off' ? '' : `<button class="switch" role="switch" aria-checked="${!!w.skip}" data-a="wskip"><span class="stack grow"><b>Skip when I'm on pace</b><span class="soft">No reminder if you've had enough for that time of day.</span></span><i></i></button>`}</section>` : ''}`;
  }
  const drawRem = () => { if ($('rem')) $('rem').innerHTML = remCards(); };
  // News from the server must not close a time wheel that is open
  const softRem = () => { const a = document.activeElement; if (!(a && a.tagName === 'INPUT' && $('rem') && $('rem').contains(a))) drawRem(); };
  function saveWater(change, redraw = true) { S.water = { ...waterNow(), ...change }; meDoc().set({ water: S.water }, { merge: true }).catch(fail); if (redraw) drawRem(); else if ($('w-note')) $('w-note').textContent = waterNote(S.water); }
  const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function signUpPhone() {
    const r = await fetch('/.netlify/functions/alerts', { cache: 'no-store' }), d = await r.json();
    if (!d.ready) throw new Error('say:Reminders are not set up on the server yet.');
    const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
    const has = sub && sub.options && sub.options.applicationServerKey, same = sub && (!has || String(new Uint8Array(sub.options.applicationServerKey)) === String(bytes(d.key)));
    if (sub && !same) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(d.key) });
    const j = sub.toJSON(), old = S.push && S.push.subs && S.push.subs[device];
    if (old && old.endpoint === j.endpoint) return;
    await pushDoc().set({ ...schedule(), subs: { [device]: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth } } }, { merge: true });
  }
  const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';
  const schedule = () => { const slots = R.slotsFor(S.profile, S.goals), tz = zone(), now = Date.now(), was = S.push && S.push.next;
    // A reminder the server is about to send must not be skipped by a change made this minute
    const waiting = was && was <= now && now - was < 40 * 60000 && slots.some((t) => R.local(was, tz).time === t);
    return { slots, tz, next: waiting ? was : R.nextAt(slots, tz, now) }; };
  let syncT;
  // Keeps the server's list of times matching the goals and settings
  function syncPush() {
    clearTimeout(syncT);
    syncT = setTimeout(() => { if (!S.user || !S.profile || !S.goalsIn || !S.push || !Object.keys(S.push.subs || {}).length) return; const n = schedule(); if (String(n.slots) !== String(S.push.slots) || n.tz !== S.push.tz || (n.next && !S.push.next)) pushDoc().set(n, { merge: true }).catch(fail); }, 400);
  }
  let checkedPhone = false;
  function checkPhone() { if (checkedPhone || !pushOn()) return; checkedPhone = true; signUpPhone().catch((e) => console.error(e)); }

  // ---------- progress
  const freshProg = () => ({ range: 'week', day: null, cal: null, water: null, w: null });
  let pastFrom = '';
  async function loadPast() {
    const uid = S.user.uid, id = firebase.firestore.FieldPath.documentId();
    try {
      for (let back = 90; back <= 720; back += 90) {
        const from = C.addDays(S.today, -back), snap = await (pastFrom ? meDoc().collection('days').where(id, '>=', from).where(id, '<', pastFrom) : meDoc().collection('days').where(id, '>=', from)).get();
        if (!S.user || S.user.uid !== uid) return;
        snap.forEach((d) => { S.past[d.id] = d.data(); }); pastFrom = from;
        if (!S.goals.some((g) => C.streak(g, S.today, allDays(), from).more)) break;
      }
      const w = await meDoc().collection('weights').where(id, '>=', C.addDays(S.today, -120)).get();
      if (!S.user || S.user.uid !== uid) return;
      S.weights = {}; w.forEach((d) => { S.weights[d.id] = d.data().lb; });
      S.pastIn = true;
    } catch (e) { denied(e); return; }
    if (S.screen === 'progress') { const y = where(); render(); scrollTo(0, y); }
  }
  const short = (d) => C.parse(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  function miniCairn(done, total) {
    const n = Math.max(done, total);
    if (!n) return '<i style="width:6px;height:6px;border-radius:3px;background:#A08470;margin-bottom:2px"></i>';
    return Array.from({ length: n }, (_, k) => { const i = n - 1 - k; return `<i style="width:${44 - i * 4.6}px;height:10px;margin-top:-1px;border-radius:52% 48% 46% 54%/60% 56% 44% 40%;${i < done ? 'background:' + ROCK[i][1] : 'border:1px dashed #C9A088'}"></i>`; }).join('');
  }
  function bars(key, name, unit, list, goal, color, faint) {
    const p = S.prog, full = list.filter((x) => x.v !== null && !x.partial), avg = full.length ? full.reduce((t, x) => t + x.v * (x.n || 1), 0) / full.reduce((t, x) => t + (x.n || 1), 0) : null;
    const top = Math.max(goal ? goal * 1.25 : 0, ...list.map((x) => (x.v || 0) * 1.08), 1), sel = p[key] !== null ? list[p[key]] : null;
    const say = (x) => `${x.name}: ${x.v === null ? 'nothing logged' : fmt(x.v) + ' ' + unit + (x.partial ? ' so far' : x.n ? ' a day' : '')}`;
    return `<h2>${name}</h2><div class="stack" style="margin-top:-8px"><p><span class="big" style="font-size:32px;line-height:1.1;font-weight:700">${avg === null ? 'No days yet' : fmt(avg)}</span>${avg === null ? '' : ` <b>${unit} a day</b>`}</p><p class="soft" role="status">${esc(sel ? say(sel) : (avg === null ? 'Your average shows up after your first full day.' : 'Average of the days you logged. Today is not counted yet.'))}</p></div>
      <div class="chart"><div class="cols">${list.map((x, i) => `<button data-a="bar" data-v="${key}:${i}" aria-label="${esc(say(x))}" aria-pressed="${p[key] === i}"><i style="height:${x.v === null ? 0 : Math.max(2, x.v / top * 116)}px;background:${x.partial ? faint : color}"></i><span>${esc(x.label)}</span></button>`).join('')}</div>${goal ? `<div class="goal" style="bottom:${22 + goal / top * 116}px"><span>Goal</span></div>` : ''}</div>`;
  }
  function progress() {
    const p = S.prog || (S.prog = freshProg()), days = allDays(), ids = cairnIds(), week = p.range === 'week';
    if (!S.pastIn) return '<div class="top"><div class="wrap"><h1>Progress</h1></div></div><p class="loading" style="padding-top:20vh">Gathering your stones</p>';
    const last = week ? Array.from({ length: 7 }, (_, i) => C.addDays(S.today, i - 6)) : Array.from({ length: 28 }, (_, i) => C.addDays(C.weekOf(S.today)[0], i - 21));
    const score = (d) => (d > S.today ? null : C.dayScore(S.goals, ids, d, days)), list = last.map(score);
    const total = list.reduce((t, x) => t + (x ? x.done : 0), 0), fullDays = list.filter((x) => x && x.total && x.done >= x.total).length;
    const long = (d) => C.parse(d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }), told = (i) => `${long(last[i])}: ${list[i].total ? list[i].done + ' of ' + list[i].total + ' stones' : 'no stones'}${last[i] === S.today ? ' so far' : ''}`;
    const shade = (x) => (!x || !x.done ? ['transparent', '#5A3427'] : [['#FBE3C4', '#3A231C'], ['#F2BC8A', '#3A231C'], ['#A95527', '#fff'], ['#7A3016', '#fff']][Math.min(3, Math.floor(x.done / Math.max(1, x.total) * 3.001))]);
    const trail = week ? `<div class="trail"><svg aria-hidden="true" viewBox="0 0 390 142" preserveAspectRatio="none"><path d="M0 74 L60 44 L118 72 L196 34 L270 70 L330 50 L390 72 V142 H0 Z" fill="#E9A66E"/><path d="M0 102 C80 92 150 106 220 100 C290 94 340 104 390 98 V142 H0 Z" fill="#54302A"/></svg><div>${last.map((d, i) => `<button data-a="pday" data-v="${i}" aria-label="${esc(told(i))}">${miniCairn(list[i].done, list[i].total)}<span${p.day === i ? ' style="font-weight:700;text-decoration:underline"' : ''}>${d === S.today ? 'Today' : C.parse(d).toLocaleDateString('en-US', { weekday: 'short' })}</span></button>`).join('')}</div></div>`
      : `<div class="cal4">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<b aria-hidden="true">${d}</b>`).join('')}${last.map((d, i) => (list[i] ? `<button data-a="pday" data-v="${i}" aria-label="${esc(told(i))}" style="background:${shade(list[i])[0]};color:${shade(list[i])[1]};${list[i].done ? '' : 'border:1px dashed #B98A62'}">${list[i].done}</button>` : '<span></span>')).join('')}</div>`;
    const food = (d) => { const l = C.entries(days[d]); return l.length ? C.totals(l) : null; }, water = S.goals.find((g) => g.kind === 'water');
    const daily = (f) => last.map((d) => ({ name: long(d), label: d === S.today ? 'Today' : C.parse(d).toLocaleDateString('en-US', { weekday: 'narrow' }), v: f(d), partial: d === S.today }));
    const weekly = (f) => [0, 1, 2, 3].map((w) => { const v = last.slice(w * 7, w * 7 + 7).filter((d) => d < S.today).map(f).filter((x) => x !== null); return { name: 'Week of ' + short(last[w * 7]), label: short(last[w * 7]), v: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, n: v.length || 1 }; });
    const series = week ? daily : weekly, fd = last.filter((d) => d < S.today).map(food).filter(Boolean), mean = (k) => g1(fd.reduce((t, x) => t + x[k], 0) / fd.length);
    const streaks = S.goals.map((g) => ({ g, s: C.streak(g, S.today, days, pastFrom) })).filter((x) => x.s.n > 0).sort((a, b) => b.s.n * (b.s.unit === 'week' ? 7 : 1) - a.s.n * (a.s.unit === 'week' ? 7 : 1)).slice(0, 6);
    return `<div class="top" style="padding-bottom:${week ? 0 : 16}px"><div class="wrap"><div class="row"><h1>Progress</h1><div class="chips">${chip('range', 'week', 'Week', week)}${chip('range', 'month', '4 weeks', !week)}</div></div><div class="stack"><p class="big" style="font-size:22px;line-height:1.2">${total} ${total === 1 ? 'stone' : 'stones'} set</p><p style="font-size:15px;color:#5A3427" role="status">${esc(p.day !== null && list[p.day] ? told(p.day) : fullDays ? `${fullDays} full ${fullDays === 1 ? 'cairn' : 'cairns'} in the last ${week ? '7 days' : '4 weeks'}` : 'Tap a day to see it')}</p></div>${trail}</div></div>
    <main class="wrap">${err()}
    <section class="card"><h2>Current streaks</h2>${streaks.length ? `<div class="fields" style="gap:16px 12px">${streaks.map(({ g, s }) => `<div class="stack"><p><span class="big" style="font-size:30px;line-height:1.05;font-weight:700">${s.n}${s.more ? '+' : ''}</span> <b>${s.unit}${s.n === 1 ? '' : 's'}</b></p><span class="soft">${esc(g.name)}</span></div>`).join('')}</div><p class="soft">Planned rest days never break a streak.</p>` : '<p class="soft">Finish a goal today and your first streak starts here.</p>'}</section>
    <section class="card">${bars('cal', 'Calories', 'calories', series((d) => { const t = food(d); return t ? t.cal : null; }), S.profile.calories, '#B9623C', '#E3B89C')}${fd.length ? `<div class="facts" style="border-top:1px solid var(--line);padding-top:12px"><span><b>${mean('p')} g</b> protein</span><span><b>${mean('c')} g</b> carbs</span><span><b>${mean('f')} g</b> fat</span></div>` : ''}</section>
    ${water ? `<section class="card">${bars('water', 'Water', 'oz', series((d) => +((days[d] || {}).water) || null), water.count, '#2F6F80', '#A9C4CB')}</section>` : ''}
    ${weightCard()}</main>`;
  }
  function weightCard() {
    if (!S.profile.weight) return '<section class="card"><div class="row"><h2>Weight</h2><button class="link" data-a="weightOn" data-v="1">Turn on</button></div><p class="soft">Off. Turn it on if you want to track it. Only you can see it.</p></section>';
    const d = Object.keys(S.weights).sort().slice(-12), v = d.map((x) => S.weights[x]), i = S.prog.w !== null && d[S.prog.w] ? S.prog.w : d.length - 1;
    const lo = Math.min(...v), hi = Math.max(...v), pad = Math.max(1, (hi - lo) * 0.15), t0 = d.length && C.parse(d[0]), span = d.length > 1 ? C.parse(d[d.length - 1]) - t0 : 1, x = (k) => (d.length > 1 ? 10 + (C.parse(d[k]) - t0) / span * 302 : 161), y = (n) => 10 + (hi + pad - n) / (hi - lo + pad * 2) * 88, diff = v.length > 1 ? C.round1(v[v.length - 1] - v[0]) : 0;
    return `<section class="card"><div class="row"><h2>Weight</h2><button class="link" data-a="weightOn" data-v="">Hide</button></div>${d.length ? `<div class="stack" style="margin-top:-8px"><p><span class="big" style="font-size:32px;line-height:1.1;font-weight:700">${g1(v[i])}</span> <b>lb</b></p><p class="soft" role="status">${S.prog.w !== null || d.length < 2 ? short(d[i]) : `${diff ? (diff < 0 ? 'Down ' : 'Up ') + g1(Math.abs(diff)) + ' lb' : 'No change'} since ${short(d[0])}`}</p></div>${d.length > 1 ? `<div class="line"><svg viewBox="0 0 322 108" aria-hidden="true"><path d="M0 10H322M0 54H322M0 98H322" stroke="#EBDCCB"/><path d="${v.map((n, k) => (k ? 'L' : 'M') + x(k).toFixed(1) + ' ' + y(n).toFixed(1)).join(' ')}" fill="none" stroke="#B9623C" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(i)}" cy="${y(v[i])}" r="6" fill="#B9623C" stroke="#FFFAF3" stroke-width="2"/></svg><div>${d.map((k, j) => `<button data-a="wpoint" data-v="${j}" aria-label="${short(k)}, ${g1(v[j])} pounds"></button>`).join('')}</div><p class="row soft" style="font-size:13px"><span>${short(d[0])}</span><span>${short(d[d.length - 1])}</span></p></div>` : ''}` : '<p class="soft">Nothing logged yet.</p>'}<button class="btn wide" data-a="sheet" data-v="weight">Log my weight</button></section>`;
  }

  // ---------- sheets
  function sheet() {
    const [k, id] = (S.sheet || '').split(':');
    const head = (t) => `<div class="row"><h2>${esc(t)}</h2><button class="icon" data-a="sheet" data-v="" aria-label="Close" style="margin:-10px -10px -10px 0">${svg('M6 6 L18 18 M18 6 L6 18')}</button></div>${err()}`;
    if (k === 'water') return head('Add water') + `<div class="chips">${[4, 12, 16, 20, 24, 32].map((n) => `<button class="chip" data-a="water" data-v="${n}">+${n} oz</button>`).join('')}</div><button class="btn line wide" data-a="water" data-v="-8">Take off 8 oz</button>`;
    if (k === 'goal') {
      const g = S.goals.find((x) => x.id === id); if (!g) return '';
      const s = C.goalState(g, S.date, S.days), step = (UNITS[g.unit] || [1])[0], left = Math.max(0, g.count - s.value);
      const adds = [...new Set([step, step * 2, step * 4])].filter((n) => n !== left);
      return head(g.name) + `<p><span class="big cal">${fmt(s.value)}</span> <b>of ${fmt(g.count)} ${esc(g.unit)}</b></p>${left ? `<button class="btn sun wide" data-a="addAmount" data-v="${left}">I did all ${fmt(g.count)}</button>` : ''}<div class="chips">${adds.map((n) => `<button class="chip" data-a="addAmount" data-v="${n}">+${fmt(n)}</button>`).join('')}</div><form data-f="amount" class="row"><input id="amt" inputmode="decimal" autocomplete="off" aria-label="Total ${esc(g.unit)} for the day" placeholder="Or type the day's total"><button class="btn">Set</button></form>`;
    }
    if (k === 'entry') {
      const e = C.entries(dayDoc()).find((x) => x.id === id); if (!e) return '';
      return head('Change this food') + `<label class="field">Name<input id="n-name" maxlength="60" value="${esc(e.name)}"></label><div class="fields">${numField('n-cal', 'Calories', e.cal)}${numField('n-p', 'Protein (g)', e.p)}${numField('n-c', 'Carbs (g)', e.c)}${numField('n-f', 'Fat (g)', e.f)}</div><div class="chips even">${C.MEALS.map((m) => chip('entryMeal', m, m, (S.entryMeal || e.meal) === m)).join('')}</div><button class="btn dark wide" data-a="saveEntry">Save</button><button class="link" data-a="removeEntry">Remove it</button>`;
    }
    if (k === 'weight') return head('Log my weight') + `<form data-f="weight" style="display:flex;flex-direction:column;gap:14px"><label class="field">Pounds, today<input id="lb" inputmode="decimal" autocomplete="off" value="${esc(S.weights[S.today] || '')}"></label><button class="btn dark wide">Save</button>${S.weights[S.today] ? '<button type="button" class="link" data-a="dropWeight">Remove today\'s weight</button>' : ''}</form>`;
    if (k === 'meal') return head('Save as a meal') + `<label class="field">Name this meal<input id="m-name" maxlength="60" placeholder="Taco night"></label><button class="btn dark wide" data-a="saveMeal">Save to My foods</button>`;
    if (k === 'swap') { const g = S.goals.find((x) => x.id === id); return g ? head('Your seven stones are full') + `<p>Which one should make room for ${esc(g.name)}?</p><div class="list" style="padding:0">${S.goals.filter((x) => cairnIds().includes(x.id)).sort(byCairn).map((x) => `<button class="item" data-a="swap" data-v="${esc(x.id)}"><b class="grow" style="font-weight:600">${esc(x.name)}</b><span class="go">Swap</span></button>`).join('')}</div>` : ''; }
    if (k === 'delGoal') return head('Delete this goal?') + `<p>${esc(S.form && S.form.name)} will be gone from your goals. This can't be undone.</p><button class="btn dark wide" data-a="deleteGoal">Delete it</button><button class="btn wide" data-a="sheet" data-v="">Keep it</button>`;
    if (k === 'delFood') return head('Remove from My foods?') + '<p>Anything you already logged stays in your days.</p><button class="btn dark wide" data-a="deleteFood">Remove it</button>';
    return '';
  }
  const TABS = [['today', 'Today', '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="16" width="18" height="6" rx="3"/><rect x="5.5" y="9.5" width="13" height="5.5" rx="2.7"/><rect x="8" y="3.5" width="8" height="5" rx="2.5"/></svg>'], ['goals', 'Goals', svg('M6 21 V4 H18 L15 8.5 L18 13 H6')], ['food', '', ''], ['progress', 'Progress', svg('M5 20 V13 M12 20 V8 M19 20 V4', 24, 2.6)], ['settings', 'Settings', svg('M3 7 H12 M18 7 H21 M3 17 H6 M12 17 H21 M12 7 A3 3 0 1 0 18 7 A3 3 0 1 0 12 7 M6 17 A3 3 0 1 0 12 17 A3 3 0 1 0 6 17')]];
  const drawNav = () => { const on = S.user && S.profile && !S.locked; $('nav').hidden = !on; $('nav').innerHTML = on ? nav() : ''; };
  const nav = () => `<div class="wrap">${TABS.map(([k, n, i]) => (k === 'food' ? `<button class="plus" data-a="go" data-v="food" aria-label="Add food">${svg('M12 4 V20 M4 12 H20', 26, 2.8)}</button>` : `<button data-a="go" data-v="${k}"${S.screen === k || (k === 'today' && S.screen === 'day') || (k === 'goals' && S.screen === 'form') ? ' aria-current="page"' : ''}>${i}${n}</button>`)).join('')}</div>`;

  function render() {
    let page;
    if (S.locked) page = `<main class="wrap"><p class="err" role="alert">${esc(S.locked)}</p><button class="btn wide" data-a="reload">Try again</button><button class="link" data-a="signOut">Sign out</button></main>`;
    else if (S.user === undefined || (S.user && S.profile === undefined)) page = '<p class="loading">Loading Stone by Stone</p>';
    else if (!S.user) page = signIn();
    else if (S.profile === null) page = setup();
    else page = ({ today, food, day: dayFoods, goals, form: goalForm, settings, progress })[S.screen]();
    $('app').innerHTML = page; drawNav();
    drawSheet();
    if (S.screen === 'food' && S.food && S.food.method === 'scan' && !S.food.item && !S.busy && $('cam')) Scanner.start($('cam'), lookup, (m) => { S.err = m; S.food.method = S.food.method === 'scan' ? 'scan' : S.food.method; showErr(); });
    else Scanner.stop();
  }
  const showErr = () => { const m = document.querySelector('main'); if (!m) return; const old = m.querySelector('.err'); if (old) old.remove(); if (S.err) m.insertAdjacentHTML('afterbegin', err()); };
  function drawSheet() { const body = S.sheet ? sheet() : ''; if (body) $('toast').hidden = true; $('sheet').hidden = !body; $('sheet').innerHTML = body ? `<div role="dialog" aria-modal="true">${body}</div>` : ''; }
  // New data arriving must not wipe something being typed
  function refresh() {
    if (S.user && S.profile && !S.locked) {
      if (S.screen === 'settings') { softRem(); return; }
      if (S.screen === 'form') return;
      if (S.screen === 'food') { if ($('found')) { $('found').innerHTML = foundList(S.food.q); $('left').textContent = leftText(); } return; }
      if (S.sheet && $('sheet').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return render0();
    }
    render();
  }
  function render0() { const page = ({ today, day: dayFoods, goals, progress })[S.screen]; if (page) { $('app').innerHTML = page(); drawNav(); } }

  let toastT;
  function toast(text, undo) { clearTimeout(toastT); S.undo = undo; $('toast').hidden = false; $('toast').innerHTML = `<span>${esc(text)}</span>${undo ? '<button class="link" data-a="undo">Undo</button>' : ''}`; toastT = setTimeout(() => { $('toast').hidden = true; }, 6000); }
  const fail = (e) => { console.error(e); S.err = e && e.code === 'permission-denied' ? 'The database would not allow that. The rules may not be set up yet.' : 'That did not save. Check your connection and try again.'; if (S.sheet) drawSheet(); else showErr(); };

  // ---------- data
  const write = (date, data) => { const p = meDoc().collection('days').doc(date).set(data, { merge: true }).catch(fail); setTimeout(() => keepEarned(date), 80); return p; };
  function keepEarned(date) {
    const d = S.days[date]; if (!S.user || !S.profile || !S.goalsIn || !d) return;
    const e = C.earned(S.goals, cairnIds(), date, S.days), same = d.got && Object.keys(d.got).sort().join() === Object.keys(e.got).sort().join() && d.stones === e.stones && d.of === e.of;
    if (!same) meDoc().collection('days').doc(date).update(e).catch((x) => console.error(x));
  }
  function watchWeek() {
    const w = C.weekOf(S.date); if (weekKey === S.user.uid + w[0]) return;
    if (weekUnsub) weekUnsub(); weekKey = S.user.uid + w[0];
    const id = firebase.firestore.FieldPath.documentId();
    weekUnsub = meDoc().collection('days').where(id, '>=', w[0]).where(id, '<=', w[6]).onSnapshot((snap) => { const next = {}; snap.forEach((d) => { next[d.id] = d.data(); }); S.days = next; if (S.pastIn) Object.assign(S.past, next); keepEarned(S.today); refresh(); }, denied);
  }
  const denied = (e) => { console.error(e); S.locked = e.code === 'permission-denied' ? 'You are signed in, but the database is still locked. Publish the Firestore rules, then try again.' : 'Could not load your data. Check your connection and try again.'; render(); };
  function watch() {
    watchWeek();
    unsub = [
      meDoc().onSnapshot({ includeMetadataChanges: true }, (d) => {
        if (d.exists) { const first = !S.profile; S.profile = d.data(); syncPush(); if (first) render(); else refresh(); }
        else if (!d.metadata.fromCache && S.profile !== null) { S.profile = null; render(); }
      }, denied),
      meDoc().collection('goals').onSnapshot((s) => { S.goals = s.docs.map((d) => ({ ...d.data(), id: d.id })); S.goalsIn = true; keepEarned(S.today); syncPush(); if (S.profile) refresh(); }, denied),
      pushDoc().onSnapshot((d) => { S.push = d.exists ? d.data() : null; syncPush(); checkPhone(); if (S.screen === 'settings') softRem(); }, (e) => { console.error(e); }),
      meDoc().collection('foods').orderBy('last', 'desc').limit(400).onSnapshot((s) => { S.foods = s.docs.map((d) => ({ ...d.data(), id: d.id })); if (S.profile) refresh(); }, denied)
    ];
  }
  auth.onAuthStateChanged((u) => {
    unsub.forEach((f) => f()); unsub = []; if (weekUnsub) weekUnsub(); weekUnsub = null; weekKey = '';
    Object.assign(S, { user: u, profile: u ? undefined : null, goals: [], days: {}, foods: [], screen: 'today', sheet: null, err: '', busy: false, food: null, form: null, setup: S.setup && u ? S.setup : null, locked: '', shown: 0, shownDate: '', past: {}, pastIn: false, goalsIn: false, weights: {}, prog: null, push: null, water: null, pushMsg: '', pushBusy: false }); pastFrom = ''; checkedPhone = false;
    if (u) watch();
    render();
  });
  const authMsg = (e) => ({ 'auth/invalid-credential': 'That email and password do not match.', 'auth/wrong-password': 'That email and password do not match.', 'auth/user-not-found': 'That email and password do not match.', 'auth/email-already-in-use': 'There is already an account with that email. Sign in instead.', 'auth/weak-password': 'Use at least 6 characters for the password.', 'auth/invalid-email': 'That email address does not look right.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes, or reset your password.', 'auth/network-request-failed': 'No connection. Check your internet and try again.', 'auth/popup-blocked': 'Your browser blocked the Google window. Allow it, or use email.', 'auth/unauthorized-domain': 'This web address is not on the approved list in Firebase yet.', 'auth/operation-not-allowed': 'That way of signing in is not turned on in Firebase yet.' })[e.code] || 'Sign in did not work. Please try again.';

  function logFoods(list, meal) {
    const date = S.date, foods = {}, now = Date.now();
    list.forEach((x, i) => { foods[newId()] = { name: x.name, meal, cal: Math.round(+x.cal || 0), p: C.round1(x.p), c: C.round1(x.c), f: C.round1(x.f), amt: x.amt || '', at: now + i }; });
    write(date, { foods });
    return { date, ids: Object.keys(foods) };
  }
  const unlog = ({ date, ids }) => write(date, { foods: Object.fromEntries(ids.map((id) => [id, FV.delete()])) });
  const used = (id, meal) => meDoc().collection('foods').doc(id).set({ uses: FV.increment(1), last: Date.now(), meals: { [meal]: FV.increment(1) } }, { merge: true }).catch(fail);
  const amount = (i, qty, grams) => (i.per100 ? grams + ' g' : qty === 1 ? i.per || '1 serving' : qty + ' x ' + (i.per || '1 serving'));
  function added(what, meal, undo) {
    const before = C.cairn(S.goals, cairnIds(), S.date, S.days).done;
    setTimeout(() => { const now = C.cairn(S.goals, cairnIds(), S.date, S.days).done; toast(`${what} added to ${meal.toLowerCase()}${now > before ? '. Food stone set!' : ''}`, undo); }, 60);
  }
  function addSaved(x, meal) {
    const list = x.items ? x.items.map((i) => ({ ...i, ...C.scale(i, i.qty || 1), amt: i.amt || i.per })) : [{ ...x, ...(x.per100 ? C.scale(x, (x.lastGrams || 100) / 100) : {}), amt: amount(x, 1, x.lastGrams || 100) }];
    const log = logFoods(list, meal);
    if (x.id) used(x.id, meal);
    added(x.name, meal, () => { unlog(log); if (x.id) meDoc().collection('foods').doc(x.id).set({ uses: FV.increment(-1), meals: { [meal]: FV.increment(-1) } }, { merge: true }).catch(fail); });
  }
  async function lookup(code) {
    code = code.replace(/\D/g, ''); if (code.length === 12) code = '0' + code;
    if (code.length !== 8 && code.length !== 13) { S.err = 'A barcode number has 8, 12 or 13 digits.'; return showErr(); }
    const f = S.food, mine = S.foods.find((x) => x.code === code);
    S.err = ''; f.missing = null;
    if (mine) return openFood(mine);
    S.busy = 'code'; render();
    const r = await FoodLookup.lookup(code);
    S.busy = false; if (S.food !== f) return;
    if (!r.food) { if (r.off.state === 'error' && r.usda.state === 'error') S.err = 'Could not reach the food databases. Try again in a moment.'; else f.missing = code; return render(); }
    const x = r.food; f.qty = 1; f.grams = '';
    f.item = { name: x.name.slice(0, 60), brand: x.brand, per: x.per, per100: !!x.per100, cal: x.cal === null ? null : Math.round(x.cal), p: x.protein, c: x.carbs, f: x.fat, src: 'barcode', code };
    render();
  }
  const shrink = async (file) => {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82).split(',')[1];
    } finally { URL.revokeObjectURL(url); }
  };
  async function estimate(mode, body) {
    const f = S.food; S.err = ''; S.busy = 'est'; render();
    try {
      if (body.file) { try { body.image = await shrink(body.file); } catch (e) { throw new Error('say:That photo could not be opened. Try another one.'); } delete body.file; }
      const token = await auth.currentUser.getIdToken();
      const r = await fetch('/.netlify/functions/estimate', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ mode, ...body }) });
      let d = null; try { d = await r.json(); } catch (e) { /* handled below */ }
      if (!r.ok || !d) throw new Error('say:' + ((d && d.error) || 'The estimate did not come back. Try again in a moment.'));
      if (S.food !== f) return;
      f.qty = 1; f.item = { name: d.name, per: d.per, per100: false, cal: d.cal, p: d.p, c: d.c, f: d.f, parts: d.parts, sure: d.sure, src: mode === 'label' ? 'label' : 'estimate', ...(mode === 'label' && f.missing ? { code: f.missing } : {}) };
      f.missing = null;
    } catch (e) { S.err = e.message.startsWith('say:') ? e.message.slice(4) : 'No connection. Check your internet and try again.'; }
    finally { S.busy = false; if (S.food === f && S.screen === 'food') render(); }
  }
  function openFood(x) {
    const f = S.food; S.err = '';
    if (x.items) { addSaved(x, f.meal); return; }
    f.item = { ...x, foodId: x.id, src: x.src || 'saved', parts: null }; f.qty = 1; f.grams = x.lastGrams || ''; f.edit = false; render(); scrollTo(0, 0);
  }
  function go(name) { S.screen = name; S.err = ''; S.sheet = null; if (name === 'food') S.food = freshFood(); if (name === 'settings') { S.water = null; S.pushMsg = ''; } if (name === 'progress') { S.prog = freshProg(); if (!S.pastIn) loadPast(); } render(); scrollTo(0, 0); }
  function moveDay(n) { const d = C.addDays(S.date, n); if (d > S.today) return; S.date = d; watchWeek(); render(); }
  function checkDay() { const now = C.dateStr(new Date()); if (now === S.today) return; const was = S.today; S.today = now; if (S.date === was) { S.date = now; if (S.user) watchWeek(); } if (S.user && S.profile) refresh(); }
  const setCairn = (ids) => meDoc().set({ cairn: ids }, { merge: true }).catch(fail);
  const setGoalDay = (g, v) => write(S.date, { goals: { [g.id]: v } });
  const keepForm = () => { if (S.form && $('g-name')) S.form.name = $('g-name').value; if (S.form && $('g-by')) S.form.by = $('g-by').value; if (S.form && $('g-at')) S.form.remind = R.valid($('g-at').value) ? R.round15($('g-at').value) : ''; };
  const keepSetup = () => { S.setup.name = val('s-name'); S.setup.cal = val('s-cal'); };
  async function dropPhone() {
    try { await pushDoc().set({ subs: { [device]: FV.delete() } }, { merge: true }); const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { console.error(e); }
  }
  const LOW = 'For a goal under 1,200 calories, please talk with your doctor first. You can also leave it empty.';
  function calGoal(id) { const n = numIn(id, 9999); if (n === null) return null; if (Number.isNaN(n)) throw new Error('Enter calories as a number, such as 2100.'); if (n < 1200) throw new Error(LOW); return Math.round(n); }

  const A = {
    reload: () => location.reload(),
    authMode: (v) => { S.auth = v; S.err = ''; S.note = ''; render(); },
    google: async () => { S.err = ''; S.note = ''; const p = new firebase.auth.GoogleAuthProvider(); try { await auth.signInWithPopup(p); } catch (e) { if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) { S.err = authMsg(e); render(); } } },
    signOut: async () => { if (S.push && S.push.subs && S.push.subs[device]) await Promise.race([dropPhone(), new Promise((r) => setTimeout(r, 2000))]); auth.signOut(); },
    pick: (v) => { keepSetup(); const p = S.setup.picks; if (p.includes(v)) S.setup.picks = p.filter((x) => x !== v); else if (p.length < 7) p.push(v); else S.err = 'Seven is the most. Take one off first.'; const y = where(); render(); S.err = ''; scrollTo(0, y); },
    setupMeals: (v) => { keepSetup(); S.setup.meals = +v; const y = where(); render(); scrollTo(0, y); },
    finishSetup: async () => {
      keepSetup(); const s = S.setup; let cal;
      try { cal = calGoal('s-cal'); if (!s.name) throw new Error('Add a name first.'); if (!s.picks.length) throw new Error('Pick at least one goal to start.'); } catch (e) { S.err = e.message; render(); return scrollTo(0, 0); }
      S.err = ''; const b = db.batch(), ids = [];
      s.picks.forEach((k) => { const ref = meDoc().collection('goals').doc(); ids.push(ref.id); b.set(ref, makeGoal(k, { ...IDEAS[k], ...(k === 'Meals logged' ? { count: s.meals } : {}) })); });
      b.set(meDoc(), { name: s.name, calories: cal, macros: cal ? C.macrosFor(cal) : null, cairn: ids, usual: {}, created: S.today });
      S.busy = true; render();
      try { await b.commit(); S.setup = null; } catch (e) { fail(e); } S.busy = false; render(); showErr();
    },
    go, day: (v) => moveDay(+v), newGoal: () => { S.form = makeGoal('', {}); go('form'); },
    water: (v) => { const now = +dayDoc().water || 0, n = Math.max(-now, +v); if (!n) return; S.sheet = null; write(S.date, { water: FV.increment(n) }); drawSheet(); },
    tapGoal: (id) => {
      const g = S.goals.find((x) => x.id === id); if (!g) return; const s = C.goalState(g, S.date, S.days);
      if (g.type === 'amount') { S.err = ''; S.sheet = 'goal:' + id; return drawSheet(); }
      if (g.type === 'finish') { meDoc().collection('goals').doc(id).update({ finished: g.finished ? null : S.date }).catch(fail); if (!g.finished) toast(`You finished ${g.name}!`, () => meDoc().collection('goals').doc(id).update({ finished: null }).catch(fail)); return; }
      setGoalDay(g, s.done ? 0 : 1);
    },
    addAmount: (v) => { const g = S.goals.find((x) => x.id === S.sheet.split(':')[1]); S.sheet = null; write(S.date, { goals: { [g.id]: FV.increment(+v) } }); drawSheet(); },
    sheet: (v) => { S.err = ''; S.sheet = v || null; S.entryMeal = null; drawSheet(); },
    undo: () => { $('toast').hidden = true; if (S.undo) S.undo(); S.undo = null; },
    // food
    meal: (v) => { if ($('desc')) S.food.text = $('desc').value; S.food.meal = v; render(); },
    method: (v) => { if ($('desc')) S.food.text = $('desc').value; S.food.method = v; S.food.rest = false; S.food.missing = null; S.err = ''; render(); },
    dropItem: () => { S.food.item = null; S.food.rest = true; S.food.edit = false; render(); },
    qty: (v) => { S.food.qty = Math.min(20, Math.max(0.5, S.food.qty + +v)); render(); },
    startEdit: () => { S.food.edit = true; render(); }, stopEdit: () => { S.food.edit = false; S.err = ''; render(); },
    saveEdit: () => { const n = { cal: numIn('e-cal', 20000), p: numIn('e-p', 2000), c: numIn('e-c', 2000), f: numIn('e-f', 2000) }; if (!val('e-name') || n.cal === null || Object.values(n).some(Number.isNaN)) { S.err = 'Add a name and calories, using numbers only.'; showErr(); return scrollTo(0, 0); } const i = S.food.item; Object.assign(i, { name: val('e-name'), cal: Math.round(n.cal), p: n.p || 0, c: n.c || 0, f: n.f || 0, parts: null, fixed: true, src: i.src === 'estimate' ? 'fixed' : i.src }); if ($('e-per')) i.per = val('e-per') || '1 serving'; S.food.edit = false; S.err = ''; render(); },
    addItem: () => {
      const f = S.food, i = f.item, meal = f.meal;
      if (i.per100) { const g = numIn('grams', 5000); if (!g) { S.err = 'Add how many grams you had.'; showErr(); return scrollTo(0, 0); } f.grams = g; }
      const log = logFoods([{ name: i.name, ...C.scale(i, factor(f)), amt: amount(i, f.qty, f.grams) }], meal);
      const old = i.foodId ? S.foods.find((x) => x.id === i.foodId) : S.foods.find((x) => !x.items && (i.code ? x.code === i.code : x.name.toLowerCase() === i.name.toLowerCase()));
      const ref = old ? meDoc().collection('foods').doc(old.id) : meDoc().collection('foods').doc();
      ref.set({ name: i.name, brand: i.brand || '', per: i.per || '1 serving', per100: !!i.per100, cal: i.cal, p: i.p || 0, c: i.c || 0, f: i.f || 0, src: i.src, code: i.code || (old && old.code) || '', ...(i.per100 ? { lastGrams: f.grams } : {}), uses: FV.increment(1), last: Date.now(), meals: { [meal]: FV.increment(1) } }, { merge: true }).catch(fail);
      // Stay on the same tab, with the camera resting so it can't read the same barcode again
      S.food = { ...freshFood(meal), method: S.food.method, rest: true }; S.err = ''; render(); scrollTo(0, 0);
      added(i.name, meal, () => { unlog(log); (old ? ref.set({ uses: FV.increment(-1), meals: { [meal]: FV.increment(-1) } }, { merge: true }) : ref.delete()).catch(fail); });
    },
    openFood: (id) => { const x = S.foods.find((y) => y.id === id); if (x) openFood(x); },
    quick: (id) => { const x = S.foods.find((y) => y.id === id); if (x) addSaved(x, S.food.meal); },
    addUsual: () => { const u = C.usual(S.profile, S.foods, S.food.meal); if (u) addSaved({ name: 'Usual ' + S.food.meal.toLowerCase(), items: u.items.map((i) => ({ ...i, amt: i.amt || i.per })) }, S.food.meal); },
    makeUsual: (m) => { const items = C.entries(dayDoc()).filter((e) => e.meal === m).map((e) => ({ name: e.name, cal: e.cal, p: e.p, c: e.c, f: e.f, amt: e.amt || '', qty: 1 })), old = (S.profile.usual || {})[m] || null; meDoc().update({ ['usual.' + m]: { items } }).catch(fail); toast(`Saved as your usual ${m.toLowerCase()}`, () => meDoc().update({ ['usual.' + m]: old }).catch(fail)); },
    saveMeal: () => { const m = S.sheet.split(':')[1], name = val('m-name'); if (!name) { S.err = 'Give the meal a name.'; return drawSheet(); } const items = C.entries(dayDoc()).filter((e) => e.meal === m).map((e) => ({ name: e.name, cal: e.cal, p: e.p, c: e.c, f: e.f, amt: e.amt || '', qty: 1 })), t = C.totals(items); meDoc().collection('foods').add({ name, per: '1 meal', cal: t.cal, p: C.round1(t.p), c: C.round1(t.c), f: C.round1(t.f), items, uses: 0, last: Date.now(), meals: {} }).catch(fail); S.sheet = null; S.err = ''; drawSheet(); toast(`${name} saved to My foods`); },
    entryMeal: (v) => { S.entryMeal = v; document.querySelectorAll('[data-a=entryMeal]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === v)); },
    saveEntry: () => { const id = S.sheet.split(':')[1], e = C.entries(dayDoc()).find((x) => x.id === id), n = { cal: numIn('n-cal', 20000), p: numIn('n-p', 2000), c: numIn('n-c', 2000), f: numIn('n-f', 2000) }; if (!val('n-name') || n.cal === null || Object.values(n).some(Number.isNaN)) { S.err = 'Add a name and calories, using numbers only.'; return drawSheet(); } write(S.date, { foods: { [id]: { name: val('n-name'), meal: S.entryMeal || e.meal, cal: Math.round(n.cal), p: n.p || 0, c: n.c || 0, f: n.f || 0 } } }); S.sheet = null; S.err = ''; drawSheet(); },
    removeEntry: () => { const id = S.sheet.split(':')[1], date = S.date, { id: _, ...e } = C.entries(dayDoc()).find((x) => x.id === id); S.sheet = null; unlog({ date, ids: [id] }); drawSheet(); toast(`${e.name} removed`, () => write(date, { foods: { [id]: e } })); },
    // goals
    editGoal: (id) => { const g = S.goals.find((x) => x.id === id); S.form = { ...makeGoal('', {}), ...g }; go('form'); },
    idea: (v) => { S.form = makeGoal(v, IDEAS[v]); render(); },
    gtype: (v) => { keepForm(); const f = S.form; f.type = v; if (v === 'week') f.count = 3; if (v === 'amount') { f.unit = UNITS[f.unit] ? f.unit : 'minutes'; f.count = UNITS[f.unit][1]; } const y = where(); render(); scrollTo(0, y); },
    gunit: (v) => { keepForm(); S.form.unit = v; S.form.count = UNITS[v][1]; const y = where(); render(); scrollTo(0, y); },
    gcount: (v) => { keepForm(); const f = S.form, step = f.type === 'week' || f.kind === 'meals' ? 1 : (UNITS[f.unit] || [1])[0], max = f.type === 'week' ? 7 : f.kind === 'meals' ? 3 : 100000; f.count = Math.min(max, Math.max(step, f.count + v * step)); const y = where(); render(); scrollTo(0, y); },
    gremind: (v) => { keepForm(); S.form.remind = v; const y = where(); render(); scrollTo(0, y); },
    gday: (v) => { keepForm(); const d = S.form.days.map((x, i) => (i === +v ? !x : x)); if (d.some(Boolean)) S.form.days = d; const y = where(); render(); scrollTo(0, y); },
    saveGoal: async () => {
      keepForm(); const f = S.form; f.name = f.name.trim(); if (!f.name) { S.err = 'Give your goal a name.'; render(); return scrollTo(0, 0); }
      const { id, ...g } = f, ref = id ? meDoc().collection('goals').doc(id) : meDoc().collection('goals').doc(), ids = cairnIds();
      if (g.type !== 'finish') delete g.by; else g.remind = '';
      const room = !id && g.type !== 'finish' && ids.length < C.MAX_STONES;
      ref.set(g).catch(fail);
      if (room) setCairn([...ids, ref.id]); else if (id && g.type === 'finish' && ids.includes(id)) setCairn(ids.filter((x) => x !== id));
      go('goals'); toast(id ? 'Goal saved' : room ? `${g.name} is in your cairn` : g.type === 'finish' ? `${g.name} is set` : `Your seven stones are full, so ${g.name} is under Also tracking`);
    },
    deleteGoal: () => { const id = S.form.id; setCairn(cairnIds().filter((x) => x !== id)); meDoc().collection('goals').doc(id).delete().catch(fail); go('goals'); toast('Goal deleted'); },
    stone: (id) => { const ids = cairnIds(); if (ids.length < C.MAX_STONES) return void setCairn([...ids, id]); S.sheet = 'swap:' + id; drawSheet(); },
    unstone: (id) => { const ids = cairnIds(); setCairn(ids.filter((x) => x !== id)); toast('Moved to Also tracking', () => setCairn(ids)); },
    swap: (out) => { const id = S.sheet.split(':')[1]; setCairn(cairnIds().map((x) => (x === out ? id : x))); S.sheet = null; drawSheet(); },
    // reminders
    pushOn: async () => {
      S.pushMsg = '';
      const p = Notification.requestPermission(); S.pushBusy = true; drawRem(); // asking must come straight from the tap
      try { if ((await p) !== 'granted') { S.pushMsg = 'Alerts were not allowed, so nothing changed.'; return; } await signUpPhone(); checkedPhone = true; S.pushMsg = R.slotsFor(S.profile, S.goals).length ? '' : 'Now choose when to be reminded: below for water, or on each goal.'; }
      catch (e) { console.error(e); S.pushMsg = String(e.message).startsWith('say:') ? e.message.slice(4) : e.code === 'permission-denied' ? 'The database would not allow that. Publish the newest Firestore rules first.' : 'Alerts did not turn on. Check your connection and try again.'; }
      finally { S.pushBusy = false; drawRem(); }
    },
    pushOff: async () => { S.pushMsg = ''; await dropPhone(); drawRem(); },
    testPush: async () => {
      S.pushMsg = 'Sending a test'; drawRem();
      try { const t = await auth.currentUser.getIdToken(), r = await fetch('/.netlify/functions/alerts', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }), d = await r.json(); S.pushMsg = r.ok ? 'Sent. It should show up in a few seconds.' : d.error; } catch (e) { S.pushMsg = 'Could not send the test. Try again in a moment.'; }
      drawRem();
    },
    wmode: (v) => saveWater({ mode: v }), wskip: () => saveWater({ skip: !waterNow().skip }),
    wgap: (v) => saveWater({ gap: Math.min(240, Math.max(30, waterNow().gap + +v)) }),
    wadd: () => { const t = $('w-new').value; if (R.valid(t)) saveWater({ times: [...new Set([...waterNow().times, R.round15(t)])].sort() }); },
    wdrop: (v) => saveWater({ times: waterNow().times.filter((t) => t !== v) }),
    // progress
    range: (v) => { S.prog = { ...freshProg(), range: v }; render(); },
    pday: (v) => { S.prog.day = S.prog.day === +v ? null : +v; render(); },
    bar: (v) => { const [k, i] = v.split(':'); S.prog[k] = S.prog[k] === +i ? null : +i; const y = where(); render(); scrollTo(0, y); },
    wpoint: (v) => { S.prog.w = S.prog.w === +v ? null : +v; const y = where(); render(); scrollTo(0, y); },
    weightOn: (v) => { meDoc().set({ weight: !!v }, { merge: true }).catch(fail); },
    dropWeight: () => { delete S.weights[S.today]; meDoc().collection('weights').doc(S.today).delete().catch(fail); S.sheet = null; render(); },
    fillMacros: () => { const n = numIn('p-cal', 9999); if (!n) { S.err = 'Add your calories first.'; showErr(); return scrollTo(0, 0); } const m = C.macrosFor(n); $('p-p').value = m.p; $('p-c').value = m.c; $('p-f').value = m.f; },
    saveSettings: () => { let cal; const m = { p: numIn('p-p', 2000), c: numIn('p-c', 2000), f: numIn('p-f', 2000) }, some = Object.values(m).some((x) => x !== null); try { cal = calGoal('p-cal'); if (!val('p-name')) throw new Error('Add a name first.'); if (Object.values(m).some(Number.isNaN)) throw new Error('Use numbers only for protein, carbs and fat.'); } catch (e) { S.err = e.message; showErr(); return scrollTo(0, 0); } S.err = ''; showErr(); meDoc().set({ name: val('p-name'), calories: cal, macros: some ? { p: m.p || 0, c: m.c || 0, f: m.f || 0 } : null }, { merge: true }).catch(fail); toast('Settings saved'); }
  };
  const F = {
    weight: () => { const n = numIn('lb', 1500); if (!n) { S.err = 'Enter your weight as a number.'; return drawSheet(); } S.err = ''; S.sheet = null; S.prog.w = null; S.weights[S.today] = C.round1(n); meDoc().collection('weights').doc(S.today).set({ lb: C.round1(n) }).catch(fail); const y = where(); render(); scrollTo(0, y); },
    auth: async () => {
      const email = val('a-email'), pass = $('a-pass') ? $('a-pass').value : '', name = val('a-name'); S.err = ''; S.note = '';
      try {
        if (S.auth === 'forgot') { await auth.sendPasswordResetEmail(email); S.auth = 'in'; S.note = 'If that email has an account, a reset link is on its way. Check your spam folder too.'; return render(); }
        if (S.auth === 'up') { S.setup = { picks: ['Water', 'Meals logged'], meals: 2, name }; await auth.createUserWithEmailAndPassword(email, pass); } else await auth.signInWithEmailAndPassword(email, pass);
      } catch (e) { S.err = authMsg(e); render(); if ($('a-email')) $('a-email').value = email; if ($('a-name')) $('a-name').value = name; }
    },
    code: () => { const v = val('code'); if (v) { Scanner.stop(); lookup(v); } },
    text: () => { const t = val('desc'); S.food.text = t; if (t) estimate('text', { text: t }); },
    amount: () => { const n = numIn('amt', 1000000), g = S.goals.find((x) => x.id === S.sheet.split(':')[1]); if (n === null || Number.isNaN(n)) { S.err = 'Enter a number.'; return drawSheet(); } S.sheet = null; setGoalDay(g, n); drawSheet(); }
  };
  document.addEventListener('click', (e) => { if (e.target.id === 'sheet') return A.sheet(''); const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset.v); });
  document.addEventListener('submit', (e) => { const f = e.target.dataset.f; if (f) { e.preventDefault(); F[f](); } });
  document.addEventListener('input', (e) => { if (e.target.id === 'w-new') S.newTime = e.target.value; if (e.target.id === 'q') { S.food.q = e.target.value; $('found').innerHTML = foundList(S.food.q); }
    // Update in place: redrawing here would swallow the next tap
    if (e.target.id === 'grams') { const n = numIn('grams', 5000); S.food.grams = Number.isNaN(n) || !n ? '' : n; $('facts').innerHTML = factsHtml(S.food); } });
  document.addEventListener('change', (e) => {
    const c = e.target.dataset.c, file = e.target.files && e.target.files[0];
    if (c && file) return void estimate(c, { file });
    // The time wheel is still open here, so only the note below it may change
    if ((e.target.id === 'w-from' || e.target.id === 'w-to') && R.valid(e.target.value)) saveWater({ [e.target.id.slice(2)]: R.round15(e.target.value) }, false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.sheet) A.sheet(''); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) Scanner.stop(); else { checkDay(); if (S.screen === 'food' && S.food && S.food.method === 'scan' && !S.food.item && $('cam')) render(); } });
  // After the keyboard closes, undo any leftover shift of the whole page
  const settle = () => { const v = window.visualViewport, a = document.activeElement; if (a && /INPUT|TEXTAREA/.test(a.tagName)) return; if (window.scrollY || (v && v.offsetTop > 0)) window.scrollTo(0, 0); };
  document.addEventListener('focusout', () => { setTimeout(settle, 60); setTimeout(settle, 400); });
  if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(settle, 60));
  setInterval(checkDay, 60000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.__sbs = S;
})();
