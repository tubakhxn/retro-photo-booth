(() => {
'use strict';
const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ================= config ================= */
const SHOTS = 4, COUNT = 3;
const FRAME_W = 720, FRAME_H = 792;               // captured frame size (matches strip photo ratio)
const L = { W: 600, padX: 40, pw: 520, ph: 572, top: 70, gap: 54, bottom: 92, M: 16 };
L.H = L.top + SHOTS * L.ph + (SHOTS - 1) * L.gap + L.bottom;
const S = 1.5;                                     // strip render scale (output ≈ 942 x 4000 px)
const LABEL = 'PHOTOBOOTH \u2022 NYC';

const FILTERS = {
  classic: { contrast: 1.32, bright: -4,  black: 8,  white: 250, sat: .92, grain: 14, duo: null },
  amber:   { contrast: 1.18, bright: 0,   black: 6,  white: 255, sat: .8,  grain: 14, duo: { sh: [38, 21, 10], hi: [255, 233, 196], amt: 1 } },
  faded:   { contrast: .9,   bright: 4,   black: 38, white: 236, sat: .72, grain: 18, duo: { sh: [48, 42, 38], hi: [246, 240, 228], amt: .4 } },
  noir:    { contrast: 1.7,  bright: -14, black: 0,  white: 246, sat: .55, grain: 24, duo: null }
};
const settings = { mode: 'bw', filter: 'classic', wall: false };

/* ================= elements ================= */
const screens = { intro: $('#screen-intro'), booth: $('#screen-booth'), result: $('#screen-result') };
const video = $('#video'), freeze = $('#freeze'), countEl = $('#count'), flashEl = $('#flash');
const statusEl = $('#status'), pips = [...document.querySelectorAll('#pips i')];
const btnStart = $('#btn-start'), btnCancel = $('#btn-cancel'), btnSound = $('#btn-sound');
const errorBox = $('#error'), camWait = $('#camwait'), rec = $('#rec');
const tray = $('#tray'), stripCanvas = $('#strip');

let stream = null, frames = [], token = 0, running = false, sound = true, cameraReady = false;

/* ================= atmosphere: film grain tile ================= */
(function makeGrain() {
  const c = document.createElement('canvas'); c.width = c.height = 200;
  const g = c.getContext('2d'), id = g.createImageData(200, 200);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = Math.random() * 255;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
})();

/* ================= intro decorative strip ================= */
(function introStrip() {
  const poses = [-3, 4, -6, 2];
  const wrap = $('#intro-strip');
  wrap.innerHTML = poses.map((rot, i) => `
    <div class="fr"><svg viewBox="0 0 100 110" preserveAspectRatio="xMidYMid slice">
      <defs><pattern id="g${i}" width="5.2" height="5.2" patternUnits="userSpaceOnUse"><rect width="5.2" height="5.2" fill="#f1e9d6"/><rect x=".45" y=".45" width="4.3" height="4.3" fill="#1d1612"/></pattern>
      <radialGradient id="f${i}" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#d8d0bf"/><stop offset="1" stop-color="#8c8576"/></radialGradient></defs>
      <rect width="100" height="110" fill="url(#g${i})"/>
      <g transform="rotate(${rot} 50 100)">
        <path d="M6 112 C8 86 28 80 50 80 C72 80 92 86 94 112Z" fill="#0d0a08"/>
        <path d="M42 70h16v14c-4 4-12 4-16 0z" fill="#9b9484"/>
        <ellipse cx="50" cy="52" rx="19" ry="24" fill="url(#f${i})"/>
        <path d="M27 58 C22 20 38 12 52 13 C70 14 78 30 73 60 C72 44 66 34 50 33 C36 33 29 44 27 58Z" fill="#0d0a08"/>
        <path d="M32 30 C44 38 60 38 70 28 C68 20 60 14 50 14 C40 14 33 20 32 30Z" fill="#17110d"/>
      </g></svg></div>`).join('');
})();

/* ================= screens ================= */
function show(name) {
  for (const [k, el] of Object.entries(screens)) {
    el.hidden = k !== name;
    if (k === name) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  }
  window.scrollTo(0, 0);
}

/* ================= audio ================= */
let actx;
function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}
function tick(freq, dur = .09, vol = .05) {
  if (!sound) return; const c = audio(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + dur);
  o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + dur + .02);
}
function shutterSound() {
  if (!sound) return; const c = audio(); if (!c) return;
  const len = Math.floor(c.sampleRate * .22), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const click = (t < .05 || (t > .38 && t < .45)) ? 1 : .08;
    d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2) * click;
  }
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = .7;
  const g = c.createGain(); g.gain.value = .35;
  src.connect(f); f.connect(g); g.connect(c.destination); src.start();
  tick(120, .12, .08);
}
btnSound.addEventListener('click', () => {
  sound = !sound; btnSound.textContent = sound ? 'Sound on' : 'Sound off'; btnSound.setAttribute('aria-pressed', sound);
});

/* ================= camera ================= */
function showError(title, text) {
  $('#error-title').textContent = title; $('#error-text').textContent = text;
  errorBox.hidden = false; camWait.hidden = true; btnStart.disabled = true; cameraReady = false;
  setStatus('Camera needs your attention.');
}
function explain(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError')
    return ['Camera access blocked', 'Click the camera icon in your browser’s address bar, choose Allow, then try again.'];
  if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError')
    return ['No camera found', 'Plug in or enable a webcam, then try again.'];
  if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError')
    return ['Camera is busy', 'Another app or browser tab is using the camera. Close it, then try again.'];
  return ['Camera unavailable', 'Something went wrong starting the camera' + (e && e.message ? ': ' + e.message : '.')];
}
async function startCamera() {
  errorBox.hidden = true; camWait.hidden = false; camWait.textContent = 'Waiting for camera…';
  btnStart.disabled = true; cameraReady = false; setStatus('Allow camera access to begin.');
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showError('Camera needs a secure page', 'Open this site through http://localhost or HTTPS (START.bat does this for you).');
    return false;
  }
  try {
    stopCamera();
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = stream;
    await new Promise(res => { if (video.readyState >= 1) res(); else video.onloadedmetadata = () => res(); });
    await video.play();
    await new Promise(res => { const t = Date.now(); (function chk() { if (video.videoWidth > 0 || Date.now() - t > 3000) res(); else setTimeout(chk, 50); })(); });
    camWait.hidden = true; cameraReady = true; btnStart.disabled = false; rec.classList.add('on');
    setStatus('Camera ready. Press Start when you are.');
    return true;
  } catch (e) {
    const [t, m] = explain(e); showError(t, m); return false;
  }
}
function stopCamera() {
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; video.srcObject = null; rec.classList.remove('on');
}
$('#btn-retry').addEventListener('click', startCamera);

/* ================= session ================= */
function setStatus(t) { statusEl.textContent = t; }
function resetUI() {
  pips.forEach(p => p.className = '');
  tray.innerHTML = Array.from({ length: SHOTS }, () => '<div class="tslot"></div>').join('');
  countEl.innerHTML = ''; freeze.classList.remove('show');
  btnCancel.hidden = true; btnStart.hidden = false; btnStart.disabled = !cameraReady;
}
function grab() {
  const vw = video.videoWidth, vh = video.videoHeight, ar = FRAME_W / FRAME_H;
  let sw, sh; if (vw / vh > ar) { sh = vh; sw = vh * ar; } else { sw = vw; sh = vw / ar; }
  const c = document.createElement('canvas'); c.width = FRAME_W; c.height = FRAME_H;
  const g = c.getContext('2d');
  g.translate(FRAME_W, 0); g.scale(-1, 1);                         // mirror, like the preview
  g.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, FRAME_W, FRAME_H);
  return c;
}
function flash() { flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
function showCount(n) { countEl.innerHTML = `<span>${n}</span>`; }

async function runSession() {
  if (running || !cameraReady) return;
  running = true; const tok = ++token; audio();
  frames = []; resetUI(); btnStart.hidden = true; btnCancel.hidden = false;
  setStatus('Get ready…'); await wait(1300); if (tok !== token) return;

  for (let i = 0; i < SHOTS; i++) {
    pips[i].className = 'active';
    setStatus(`Photo ${i + 1} of ${SHOTS}. Look at the lens.`);
    for (let n = COUNT; n >= 1; n--) {
      showCount(n); tick(n === 1 ? 1175 : 880);
      await wait(1000); if (tok !== token) return;
    }
    countEl.innerHTML = '';
    const f = grab(); frames.push(f);                              // capture happens exactly when the countdown ends
    freeze.getContext('2d').drawImage(f, 0, 0); freeze.classList.add('show');
    flash(); shutterSound();
    pips[i].className = 'done';
    const slot = tray.children[i]; slot.appendChild(thumb(f));
    await wait(1100); if (tok !== token) return;
    freeze.classList.remove('show');
    if (i < SHOTS - 1) {
      setStatus('Nice one. Change your pose…');
      await wait(2000); if (tok !== token) return;
    }
  }
  setStatus('Developing your strip…'); await wait(1200); if (tok !== token) return;
  running = false;
  showResult();
}
function thumb(src) {
  const c = document.createElement('canvas'); c.width = 180; c.height = 198;
  c.getContext('2d').drawImage(src, 0, 0, 180, 198); return c;
}
function cancelSession() {
  token++; running = false; resetUI();
  setStatus(cameraReady ? 'Camera ready. Press Start when you are.' : 'Enter when you’re ready.');
}

/* ================= strip rendering ================= */
const RNG = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let paperCache = null;

function makePaper() {
  const w = Math.round(L.W * S), h = Math.round(L.H * S);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), r = RNG(77);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#efe5cd'); grd.addColorStop(.5, '#eadfc6'); grd.addColorStop(1, '#e1d4b6');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {                                    // age blotches
    const x = r() * w, y = r() * h, rad = (40 + r() * 200) * S, a = .02 + r() * .05;
    const rg = g.createRadialGradient(x, y, 0, x, y, rad);
    const col = r() < .5 ? '150,105,50' : '110,80,40';
    rg.addColorStop(0, `rgba(${col},${a})`); rg.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.lineWidth = 1;
  for (let i = 0; i < 2200; i++) {                                  // paper fibres
    const x = r() * w, y = r() * h, len = 4 + r() * 14 * S, ang = r() * Math.PI;
    g.strokeStyle = r() < .6 ? `rgba(120,90,50,${.04 + r() * .06})` : `rgba(255,255,255,${.05 + r() * .08})`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
  }
  const id = g.getImageData(0, 0, w, h), d = id.data;               // fine grain
  for (let i = 0; i < d.length; i += 4) { const n = (r() - .5) * 15; d[i] += n; d[i + 1] += n; d[i + 2] += n * .9; }
  g.putImageData(id, 0, 0);
  const e = 34 * S;                                                 // worn edges
  const sides = [[0, 0, 0, e, 0, 0, w, e], [0, h, 0, h - e, 0, h - e, w, e], [0, 0, e, 0, 0, 0, e, h], [w, 0, w - e, 0, w - e, 0, e, h]];
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of sides) {
    const lg = g.createLinearGradient(x0, y0, x1, y1);
    lg.addColorStop(0, 'rgba(110,78,38,.34)'); lg.addColorStop(1, 'rgba(110,78,38,0)');
    g.fillStyle = lg; g.fillRect(rx, ry, rw, rh);
  }
  return c;
}
function paperPath(g, seed) {
  const r = RNG(seed), j = () => (r() - .5) * 2.4, step = 13, W = L.W, H = L.H;
  g.beginPath(); g.moveTo(j(), j());
  for (let x = step; x <= W; x += step) g.lineTo(x, j());
  for (let y = step; y <= H; y += step) g.lineTo(W + j(), y);
  for (let x = W - step; x >= 0; x -= step) g.lineTo(x, H + j());
  for (let y = H - step; y >= 0; y -= step) g.lineTo(j(), y);
  g.closePath();
}
function processFrame(src, w, h, idx) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0, w, h);
  const f = FILTERS[settings.filter], bw = settings.mode === 'bw';
  const id = g.getImageData(0, 0, w, h), d = id.data, rnd = RNG(1234 + idx * 97);
  const con = f.contrast, br = f.bright / 255, lo = f.black, hi = f.white, sat = bw ? 0 : f.sat, gr = f.grain;
  const duo = f.duo, amt = duo ? (bw ? duo.amt : duo.amt * .5) : 0;
  const tone = v => lo + (((v / 255 - .5) * con + .5 + br) * 255) * (hi - lo) / 255;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], gg = d[i + 1], b = d[i + 2];
    const l = .299 * r + .587 * gg + .114 * b;
    r = tone(l + (r - l) * sat); gg = tone(l + (gg - l) * sat); b = tone(l + (b - l) * sat);
    if (amt) {
      const t = Math.min(1, Math.max(0, (.299 * r + .587 * gg + .114 * b) / 255));
      r += (duo.sh[0] + (duo.hi[0] - duo.sh[0]) * t - r) * amt;
      gg += (duo.sh[1] + (duo.hi[1] - duo.sh[1]) * t - gg) * amt;
      b += (duo.sh[2] + (duo.hi[2] - duo.sh[2]) * t - b) * amt;
    }
    const n = (rnd() - .5) * gr * 2;
    d[i] = r + n; d[i + 1] = gg + n; d[i + 2] = b + n;
  }
  g.putImageData(id, 0, 0);
  if (settings.wall) {                                              // perforated booth wall
    const cell = w / 36, sq = cell * .66;
    g.fillStyle = 'rgba(12,9,7,.34)';
    for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) g.fillRect(x + (cell - sq) / 2, y + (cell - sq) / 2, sq, sq);
  }
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
  return c;
}
function spaced(g, text, cx, y, size, spacing, alpha) {
  g.save();
  g.font = `700 ${size}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  const widths = [...text].map(ch => g.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let x = cx - total / 2;
  g.globalCompositeOperation = 'multiply';
  [...text].forEach((ch, i) => {
    g.fillStyle = `rgba(40,29,20,${alpha})`; g.fillText(ch, x, y);
    g.fillStyle = `rgba(40,29,20,${alpha * .4})`; g.fillText(ch, x + .35, y + .25);   // ink bleed
    x += widths[i] + spacing;
  });
  g.restore();
}
function renderStrip() {
  if (frames.length < SHOTS) return;
  const c = stripCanvas, cw = Math.round((L.W + L.M * 2) * S), ch = Math.round((L.H + L.M * 2) * S);
  c.width = cw; c.height = ch;
  const g = c.getContext('2d'); g.clearRect(0, 0, cw, ch);
  paperCache = paperCache || makePaper();
  const rng = RNG(4242);

  g.save(); g.scale(S, S); g.translate(L.M, L.M);
  g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 14 * S; g.shadowOffsetY = 4 * S;
  g.fillStyle = '#e6dbc2'; paperPath(g, 5); g.fill(); g.restore();

  g.save(); paperPath(g, 5); g.clip();
  g.drawImage(paperCache, 0, 0, L.W, L.H);

  spaced(g, LABEL, L.W / 2, L.top / 2 + 4, 15, 5.5, .8);
  for (let i = 0; i < SHOTS; i++) {
    const y = L.top + i * (L.ph + L.gap);
    if (i > 0) spaced(g, LABEL, L.W / 2, y - L.gap / 2, 15, 5.5, .8);
    const pc = processFrame(frames[i], Math.round(L.pw * S), Math.round(L.ph * S), i);
    g.save();
    g.translate(L.padX + L.pw / 2 + (rng() - .5) * 7, y + L.ph / 2 + (rng() - .5) * 3);
    g.rotate((rng() - .5) * .014);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(pc, -L.pw / 2, -L.ph / 2, L.pw, L.ph);               // multiply = ink printed on the paper
    g.globalCompositeOperation = 'source-over';
    g.lineWidth = 2.2; g.strokeStyle = 'rgba(22,15,10,.9)'; g.strokeRect(-L.pw / 2, -L.ph / 2, L.pw, L.ph);
    g.restore();
  }
  const by = L.top + SHOTS * L.ph + (SHOTS - 1) * L.gap + L.bottom / 2;
  const dt = new Date(), date = [dt.getDate(), dt.getMonth() + 1, dt.getFullYear()].map(n => String(n).padStart(2, '0')).join('.');
  spaced(g, date, L.W / 2, by - 8, 14, 6, .7);
  spaced(g, LABEL, L.W / 2, by + 16, 12, 5, .55);

  // aging: dust, scratches, soft sheen, crease
  const r2 = RNG(99);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(30,20,10,${.08 + r2() * .22})`; g.beginPath(); g.arc(r2() * L.W, r2() * L.H, .4 + r2() * 1.3, 0, 7); g.fill(); }
  g.lineWidth = .6;
  for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(255,255,255,${.1 + r2() * .12})`; const x = r2() * L.W, y = r2() * L.H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r2() - .5) * 10, y + 20 + r2() * 90); g.stroke(); }
  const sheen = g.createLinearGradient(0, 0, L.W, L.H * .35);
  sheen.addColorStop(0, 'rgba(255,255,255,.1)'); sheen.addColorStop(.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(90,50,10,.08)');
  g.fillStyle = sheen; g.fillRect(0, 0, L.W, L.H);
  const cr = g.createLinearGradient(0, L.H * .62 - 3, 0, L.H * .62 + 3);
  cr.addColorStop(0, 'rgba(0,0,0,0)'); cr.addColorStop(.5, 'rgba(255,255,255,.12)'); cr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = cr; g.fillRect(0, L.H * .62 - 3, L.W, 6);
  g.restore(); g.restore();
}

/* ================= result screen ================= */
function showResult() {
  stopCamera(); cameraReady = false;
  show('result'); renderStrip();
  stripCanvas.classList.remove('print'); void stripCanvas.offsetWidth; stripCanvas.classList.add('print');
}
function setActive(container, attr, val) {
  container.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset[attr] === val));
}
$('#seg-mode').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  settings.mode = b.dataset.mode; setActive($('#seg-mode'), 'mode', settings.mode); renderStrip();
});
$('#chips').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  settings.filter = b.dataset.filter; setActive($('#chips'), 'filter', settings.filter); renderStrip();
});
$('#wall').addEventListener('change', e => { settings.wall = e.target.checked; renderStrip(); });

$('#btn-download').addEventListener('click', () => {
  stripCanvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `photobooth-strip-${Date.now()}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, 'image/png');
});

/* ================= wiring ================= */
$('#btn-enter').addEventListener('click', async () => {
  audio(); show('booth'); resetUI(); await startCamera();
});
btnStart.addEventListener('click', runSession);
btnCancel.addEventListener('click', cancelSession);
$('#btn-back').addEventListener('click', () => {
  token++; running = false; stopCamera(); cameraReady = false; show('intro');
});
$('#btn-retake').addEventListener('click', async () => {
  token++; running = false; frames = []; show('booth'); resetUI(); await startCamera();
});
window.addEventListener('pagehide', stopCamera);

// test hook (used by automated checks)
window.__booth = { get frames() { return frames; }, settings };
})();
