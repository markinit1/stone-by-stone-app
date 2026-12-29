(function () {
  const $ = (id) => document.getElementById(id);
  const KEY = 'sbs-scan-test';
  const FORMATS = { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 };
  ZXingWASM.prepareZXingModule({ overrides: { locateFile: (path) => 'vendor/' + path }, fireImmediately: true });

  let stream = null, scanning = false, startedAt = 0, lastCode = '', busy = false, current = null, log = [];
  try { log = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { log = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch (e) { /* results still show until the page closes */ } };
  const say = (text) => { $('alert').hidden = !text; $('alert').textContent = text || ''; };

  const read = async (image) => {
    const hit = (await ZXingWASM.readBarcodes(image, FORMATS)).find((r) => r.isValid && r.text);
    return hit ? { code: hit.text.replace(/\D/g, ''), type: hit.format } : null;
  };

  // ---- camera
  async function start() {
    if (scanning) return stop();
    say('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return say('This browser cannot open the camera here. Open the page in Safari, or use a photo.');
    $('start').disabled = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      $('start').disabled = false;
      return say(e.name === 'NotAllowedError' ? 'The camera is blocked. In Safari, tap the page menu beside the address, open the website settings, and set Camera to Allow.' : 'The camera did not open (' + e.name + '). You can still use a photo or type the number.');
    }
    $('start').disabled = false;
    $('result').hidden = true; $('scanbox').hidden = false; $('view').hidden = false; $('start').textContent = 'Stop';
    $('video').srcObject = stream;
    try { await $('video').play(); } catch (e) { /* autoplay attribute covers this */ }
    const track = stream.getVideoTracks()[0], can = track.getCapabilities ? track.getCapabilities() : {};
    $('light').hidden = !can.torch; $('light').textContent = 'Light on';
    scanning = true; lastCode = ''; startedAt = performance.now();
    $('view').scrollIntoView({ block: 'center' });
    loop();
  }
  function stop() {
    scanning = false;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; $('video').srcObject = null; $('view').hidden = true; $('light').hidden = true; $('start').textContent = 'Start scanning';
  }
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  async function loop() {
    const mine = stream, v = $('video');
    while (scanning && stream === mine) {
      if (v.videoWidth) {
        // Read a little more than the box on screen. The picture is cropped to fill a 4:3 view.
        const shown = Math.min(v.videoWidth, v.videoHeight * 4 / 3), tall = shown * 3 / 4;
        const w = shown * 0.92, h = tall * 0.6, k = Math.min(1, 1280 / w);
        canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
        ctx.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
        let hit = null;
        try { hit = await read(ctx.getImageData(0, 0, canvas.width, canvas.height)); } catch (e) { stop(); return say('The barcode reader did not load. Refresh the page and try again.'); }
        if (!scanning || stream !== mine) return;
        // Two matching reads in a row guard against a misread
        if (hit && hit.code === lastCode) { const ms = performance.now() - startedAt; stop(); return show(hit.code, hit.type, 'camera', ms); }
        if (hit) lastCode = hit.code;
        if (performance.now() - startedAt > 12000) $('hint').textContent = 'Hold it steady, about a hand away';
        else $('hint').textContent = 'Fill the box with the barcode';
      }
      await new Promise((r) => setTimeout(r, 90));
    }
  }

  // ---- result
  async function show(code, type, how, ms) {
    if (busy) return;
    busy = true; say('');
    $('scanbox').hidden = true; $('result').hidden = false; $('facts').hidden = true; $('ask').hidden = true; $('next').hidden = true;
    $('name').textContent = 'Looking it up'; $('sub').textContent = 'Barcode ' + code; $('who').textContent = '';
    const r = await FoodLookup.lookup(code), f = r.food;
    const word = (x) => (x.state === 'error' ? 'could not be reached' : !x.food ? "doesn't have it" : x.food.cal === null ? 'has it without calories' : 'has it');
    const g = (v) => (v === null ? '?' : v + ' g');
    $('name').textContent = f ? f.name : r.off.state === 'error' && r.usda.state === 'error' ? 'Could not reach the food databases' : 'Barcode read, but no food found';
    $('sub').textContent = (f && f.brand ? f.brand + '. ' : '') + 'Barcode ' + code + (ms ? ', read in ' + (ms / 1000).toFixed(1) + ' seconds' : '');
    $('facts').hidden = $('ask').hidden = !f;
    if (f) { $('cal').textContent = f.cal === null ? '?' : Math.round(f.cal); $('per').textContent = 'Per ' + f.per; $('p').textContent = g(f.protein); $('c').textContent = g(f.carbs); $('f').textContent = g(f.fat); }
    $('who').textContent = 'Open Food Facts ' + word(r.off) + '. USDA ' + word(r.usda) + '.';
    $('verdict').textContent = 'Does this match the label?'; $('next').hidden = false;
    current = { code, type, how, sec: ms ? +(ms / 1000).toFixed(1) : null, name: f ? f.name : null, per: f ? f.per : null, cal: f ? f.cal : null, p: f ? f.protein : null, c: f ? f.carbs : null, f: f ? f.fat : null, used: r.best, off: word(r.off), usda: word(r.usda), verdict: f ? 'not checked' : 'no data' };
    log = [current, ...log.filter((x) => x.code !== code)];
    save(); draw(); busy = false;
    $('result').scrollIntoView({ block: 'start' });
  }
  function draw() {
    const words = { match: 'Matches label', off: 'Numbers are off', wrong: 'Wrong food', 'no data': 'No food found', 'not checked': 'Not checked' };
    $('history').hidden = !log.length; $('copybox').hidden = true;
    $('count').textContent = !log.length ? 'Scan about 10 things from your pantry.' : log.length + ' tested, ' + log.filter((x) => x.verdict === 'match').length + ' matched the label.';
    $('log').replaceChildren(...log.map((x) => {
      const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = x.name || x.code; b.textContent = words[x.verdict]; li.append(a, b); return li;
    }));
  }

  // ---- buttons
  $('start').onclick = start;
  $('next').onclick = () => { $('result').hidden = true; $('scanbox').hidden = false; start(); };
  $('light').onclick = async () => {
    const on = $('light').textContent === 'Light on';
    try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); $('light').textContent = on ? 'Light off' : 'Light on'; } catch (e) { $('light').hidden = true; }
  };
  $('photo').onchange = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    stop(); say('');
    let hit = null;
    try { hit = await read(file); } catch (err) { return say('That photo could not be read. Try another one.'); }
    if (hit) show(hit.code, hit.type, 'photo', 0); else say('No barcode found in that photo. Try closer, with the bars sharp and flat.');
  };
  $('typed').onsubmit = (e) => {
    e.preventDefault();
    let code = $('code').value.replace(/\D/g, '');
    if (code.length === 12) code = '0' + code;
    if (code.length !== 8 && code.length !== 13) return say('A barcode number has 8, 12 or 13 digits.');
    $('code').value = ''; $('code').blur(); stop(); show(code, '', 'typed', 0);
  };
  document.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { current.verdict = b.dataset.v; save(); draw(); $('verdict').textContent = 'Saved: ' + b.textContent.toLowerCase(); }; });
  $('copy').onclick = async () => {
    const text = 'Stone by Stone scanner test, ' + log.length + ' items\n' + navigator.userAgent + '\n' + log.map((x) => [x.code, x.type || '-', x.how, x.sec === null ? '-' : x.sec + 's', x.name || 'no food', 'per ' + x.per, x.cal + ' cal', 'P' + x.p + ' C' + x.c + ' F' + x.f, 'used ' + x.used, 'OFF ' + x.off, 'USDA ' + x.usda, x.verdict].join(' | ')).join('\n');
    try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy results for Claude'; }, 2000); }
    catch (e) { $('copybox').hidden = false; $('copybox').value = text; $('copybox').select(); }
  };
  $('clear').onclick = () => { if (confirm('Clear all your test results?')) { log = []; save(); draw(); $('result').hidden = true; $('scanbox').hidden = false; } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  draw();
})();
