// Live barcode camera. Scanner.start(video, onCode, onProblem), Scanner.stop(), Scanner.readPhoto(file)
(function () {
  const OPTIONS = { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 };
  let ready = null, stream = null;
  function load() {
    if (ready) return ready;
    ready = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'vendor/zxing-reader.js';
      s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p) => 'vendor/' + p }, fireImmediately: true }).then(ok, no); };
      s.onerror = no; document.head.append(s);
    });
    ready.catch(() => { ready = null; });
    return ready;
  }
  const read = async (image) => { const hit = (await ZXingWASM.readBarcodes(image, OPTIONS)).find((r) => r.isValid && r.text); return hit ? hit.text.replace(/\D/g, '') : null; };
  function stop() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; }
  async function start(video, onCode, onProblem) {
    stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return onProblem('This browser cannot open the camera here. Type the number instead.');
    let mine;
    try { mine = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
    catch (e) { return onProblem(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your phone settings, or type the number instead.' : 'The camera did not open. Type the number instead.'); }
    if (!video.isConnected) return mine.getTracks().forEach((t) => t.stop());
    stop(); stream = mine; video.srcObject = mine;
    video.play().catch(() => {});
    try { await load(); } catch (e) { stop(); return onProblem('The barcode reader did not load. Check your connection and try again.'); }
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    let last = '';
    while (stream === mine) {
      if (!video.isConnected) return stop();
      if (video.videoWidth) {
        const shown = Math.min(video.videoWidth, video.videoHeight * 4 / 3), w = shown * 0.92, h = shown * 0.45, k = Math.min(1, 1280 / w);
        canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
        ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
        let code = null;
        try { code = await read(ctx.getImageData(0, 0, canvas.width, canvas.height)); } catch (e) { stop(); return onProblem('The barcode reader stopped. Try again.'); }
        if (stream !== mine) return;
        if (code && code === last) { stop(); return onCode(code); } // two matching reads in a row
        if (code) last = code;
      }
      await new Promise((r) => setTimeout(r, 90));
    }
  }
  window.Scanner = { start, stop, running: () => !!stream };
})();
