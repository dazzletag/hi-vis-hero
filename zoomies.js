'use strict';
/* The zoomies. Tap Ammo three times and he nods off and dreams of an agility run in the park.
   Tap (or press space) to jump; hold for a bigger jump. Clear the obstacles, go through the hoops, eat the treats.
   Like the lake, this is an overlay on top of the main game: #app and the game state underneath are left untouched,
   so the Exit sign drops you back exactly where you were. Uses save, persist, Music and G from game.js. */

const Zoomies = (() => {
  const GRAV = 1900, JUMP = 620, CUT = 250, SPEED0 = 300, SPEED1 = 560, LIVES = 3;
  const R = Math.random, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pickOne = a => a[Math.floor(R() * a.length)];
  /* Obstacles: w and h are the box Ammo has to clear, in the same units as the jump (a full jump peaks at about 100). */
  const KINDS = { cone: { w: 24, h: 32 }, sign: { w: 28, h: 42 }, hurdle: { w: 12, h: 46 }, high: { w: 12, h: 70 }, hoop: { w: 10, h: 32 }, puddle: { w: 96, h: 0 } };
  const TREATS = { bone: 10, sausage: 25, cream: 100 };

  let root = null, cv, cx, W = 0, H = 0, sc = 1, WL = 0, GY = 0, DOGX = 0, raf = 0, last = 0, T = 0, Z = null, awaySince = 0, held = false;

  /* ---------- bouncy music and noises ---------- */
  const Tune = (() => {
    const STEP = 60 / 152 / 2;          // quavers at 152 beats a minute
    const LEAD = [72, 76, 79, 76, 72, 76, 79, 84, 83, 79, 76, 79, 83, 79, 76, 0, 77, 81, 84, 81, 77, 81, 84, 81, 79, 83, 86, 83, 79, 77, 76, 74,
      72, 0, 76, 79, 84, 0, 79, 76, 81, 0, 76, 72, 69, 72, 76, 81, 77, 77, 81, 84, 81, 77, 76, 74, 79, 0, 83, 0, 86, 83, 79, 0];
    const ROOT = [48, 48, 53, 55, 48, 45, 53, 55], CHORD = { 48: [60, 64, 67], 53: [60, 65, 69], 55: [59, 62, 67], 45: [60, 64, 69] };
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    let ctx, out, noise, timer = null, next = 0, step = 0;
    function init() {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      ctx = new AC(); out = ctx.createGain(); out.gain.value = .55;
      const comp = ctx.createDynamicsCompressor(); out.connect(comp); comp.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .3), ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
      return true;
    }
    function tone(type, f, t, peak, dur, from) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
      o.frequency.setValueAtTime(from || f, t); if (from) o.frequency.exponentialRampToValueAtTime(f, t + Math.min(.05, dur * .5));
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .03);
    }
    function hiss(t, peak, dur, type, f) {
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; fl.type = type; fl.frequency.value = f;
      g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + dur + .03);
    }
    function schedule(i, t) {
      const s = i % 8, root = ROOT[Math.floor(i / 8) % 8], n = LEAD[i % 64], hi = Math.floor(i / 64) % 2;     // every other time round, the tune goes up an octave
      if (s & 1) t += STEP * .16;                                                                  // a little swing, for the bounce
      tone('triangle', hz(root + (s & 1 ? 12 : 0)), t, .2, .17);                                    // bass hopping between octaves
      if (n) { const f = hz(n + (hi ? 12 : 0)); tone('square', f, t, .045, STEP * .85, f * .94); tone('triangle', f, t, .1, STEP * .9, f * .94); }   // each note scoops up into pitch: boing
      if (s === 2 || s === 6) { CHORD[root].forEach(m => tone('triangle', hz(m), t, .035, .11)); hiss(t, .1, .07, 'bandpass', 1800); }
      if (s % 4 === 0) tone('sine', 50, t, .5, .13, 150);
      if (s & 1) hiss(t, .05, .03, 'highpass', 7000);
    }
    function pump() { if (next < ctx.currentTime) next = ctx.currentTime + .05; while (next < ctx.currentTime + .2) { schedule(step++, next); next += STEP; } }
    return {
      prime() { try { if (!save.mute && (ctx || init())) ctx.resume(); } catch (e) { /* silent */ } },
      start() { try { if (save.mute || (!ctx && !init())) return; ctx.resume(); if (!timer) { next = ctx.currentTime + .08; step = 0; timer = setInterval(pump, 50); } } catch (e) { /* silent */ } },
      stop() { clearInterval(timer); timer = null; },
      sfx(kind, n) {
        if (!ctx || save.mute) return;
        try {
          const t = ctx.currentTime;
          if (kind === 'jump') tone('sine', 620, t, .12, .13, 330);
          else if (kind === 'treat') { const f = 988 * Math.pow(2, Math.min(n || 0, 7) / 12); tone('triangle', f, t, .1, .06); tone('triangle', f * 1.335, t + .055, .1, .1); }
          else if (kind === 'cream') [1047, 1319, 1568, 2093].forEach((f, i) => tone('triangle', f, t + i * .06, .1, .16));
          else if (kind === 'hoop') [784, 988, 1175].forEach((f, i) => tone('square', f, t + i * .05, .05, .1));
          else if (kind === 'yelp') { tone('sawtooth', 320, t, .14, .22, 760); hiss(t, .15, .08, 'lowpass', 900); }
          else if (kind === 'splash') hiss(t, .3, .25, 'lowpass', 1400);
          else if (kind === 'bark') { tone('sawtooth', 210, t, .13, .09, 320); tone('sawtooth', 200, t + .14, .13, .1, 330); }
          else if (kind === 'over') [659, 523, 440, 392].forEach((f, i) => tone('triangle', f, t + i * .16, .1, .3));
        } catch (e) { /* ignore */ }
      }
    };
  })();

  /* ---------- the run ---------- */
  function reset() {
    Z = { phase: 'ready', x: 0, speed: SPEED0, y: 0, vy: 0, air: false, buffer: 0, lives: LIVES, score: 0, treats: 0, cleared: 0, combo: 0, chain: 0, chainT: 0,
      hurt: 0, tumble: 0, overT: 0, ph: 0, obs: [], bits: [], parts: [], pops: [], nextAt: 0, lastKind: '', newBest: false };
    Z.nextAt = WL + 260;
    root.querySelector('.lk-card').hidden = true; root.querySelector('.zm-hint').hidden = false; tally();
  }
  const mult = () => Math.min(5, 1 + Math.floor(Z.combo / 5));
  function tally() {
    const best = (save.zoomies && save.zoomies.best) || 0, m = Z ? mult() : 1;
    root.querySelector('.lk-tally').innerHTML = `<b>Zoomies</b> ${Z ? Z.score : 0}${m > 1 ? ` · ×${m}` : ''} · best ${Math.max(best, Z ? Z.score : 0)}`;
  }
  const pop = (text, wx, h) => Z.pops.push({ text, wx, h, t: 0 });
  function puff(wx, h, n, col, up) { for (let i = 0; i < n; i++) Z.parts.push({ wx: wx + (R() - .5) * 16, h, vx: (R() - .7) * 140, vy: (up || 60) + R() * 140, life: .5 + R() * .3, t: 0, col, r: 2 + R() * 3 }); }

  /* The next obstacle, with treats laid over it along the line of a good jump, and sometimes a few on the ground on the way. */
  function spawn() {
    const n = Z.cleared, pool = ['cone', 'sign', 'hurdle'];
    if (n >= 3) pool.push('hoop', 'puddle', 'hurdle');
    if (n >= 7) pool.push('high', 'hoop');
    if (n >= 14) pool.push('high', 'pair');
    let kind = pickOne(pool); if (kind === Z.lastKind) kind = pickOne(pool);
    Z.lastKind = kind;
    const wx = Z.nextAt, add = (k, x) => Z.obs.push(Object.assign({ kind: k, wx: x, hit: false, passed: false }, KINDS[k]));
    const treat = (k, x, h) => Z.bits.push({ kind: k, wx: x, h, ph: R() * 7 });
    let wide = 0;
    if (kind === 'pair') { add('cone', wx); add('cone', wx + 34); wide = 34; } else add(kind, wx);
    const k = KINDS[kind === 'pair' ? 'cone' : kind], mid = wx + wide / 2;
    if (kind === 'hoop') treat('sausage', wx, 82);
    else if (kind === 'puddle') [-36, 0, 36].forEach((dx, i) => treat('bone', wx + dx, i === 1 ? 62 : 46));
    else if (R() < .8) { const top = k.h + 44, span = Z.speed * .2; [-1, 0, 1].forEach(i => treat(i === 0 && R() < .25 ? 'sausage' : 'bone', mid + i * span, top - Math.abs(i) * 26)); }
    if (R() < .1 && n >= 5) treat('cream', mid + (R() < .5 ? -1 : 1) * Z.speed * .05, 128);
    const gap = Math.max(Z.speed * .65 * 1.3, Z.speed * (.85 + R() * .75)) + k.w + wide;
    if (gap > Z.speed * 1.15 && R() < .7) for (let i = 0; i < 3; i++) treat('bone', wx + gap * .5 + (i - 1) * 34, 24);
    Z.nextAt = wx + gap;
  }

  function press() {
    if (!Z || Z.phase === 'over') return;
    held = true;
    if (Z.phase === 'ready') { Z.phase = 'run'; root.querySelector('.zm-hint').hidden = true; Tune.start(); Tune.sfx('bark'); }
    if (Z.air) Z.buffer = .14; else jump();
  }
  function jump() { Z.vy = JUMP; Z.air = true; Z.buffer = 0; Tune.sfx('jump'); puff(Z.x - 10, 2, 4, '#e8dcc0'); }
  function release() {
    held = false; if (Z && Z.air && Z.vy > CUT) Z.vy = CUT;
    if (Z && Z.phase === 'run') Tune.start();   // phones only let sound start when a finger lifts, not when it lands, so the tune is (re)started here too
  }
  function stumble(o) {
    o.hit = true;
    Z.lives--; Z.hurt = 1.5; Z.tumble = .6; Z.combo = 0; Z.speed = Math.max(SPEED0 * .85, Z.speed * .75);
    Tune.sfx('yelp'); puff(Z.x + 10, 20, 10, '#ffffff', 160); pop(pickOne(['Oof!', 'Whoops!', 'Bonk!']), Z.x, 90);
    if (Z.lives <= 0) { Z.phase = 'over'; Z.overT = 1.1; held = false; }
    tally();
  }
  function finish() {
    Tune.stop(); Tune.sfx('over');
    const s = save.zoomies = save.zoomies || { best: 0, runs: 0, treats: 0 };
    Z.newBest = Z.score > s.best; s.best = Math.max(s.best, Z.score); s.runs++; s.treats += Z.treats; persist();
    const card = root.querySelector('.lk-card'), m = Math.round(Z.x / 40);
    card.innerHTML = `<h2>${Z.score >= 1500 ? 'Best in show' : Z.score >= 600 ? 'Good boy' : Z.score >= 200 ? 'Good effort' : 'A short nap'}</h2>
      <p class="lk-wt">${Z.score} points${Z.newBest ? (s.runs > 1 ? ' · new personal best' : ' · first run on the board') : ''}</p>
      <p class="lk-tip">${Z.treats} treat${Z.treats === 1 ? '' : 's'} eaten, ${Z.cleared} obstacle${Z.cleared === 1 ? '' : 's'} cleared, ${m} metres run. Ammo's legs are still going in his sleep.</p>
      <button class="lk-main" data-zm="again">Run again</button><button class="lk-btn zm-wake" data-zm="exit">Wake him up</button>`;
    card.hidden = false; tally();
  }

  function update(dt) {
    T += dt;
    Z.parts = Z.parts.filter(p => { p.t += dt; p.wx += p.vx * dt; p.h += p.vy * dt; p.vy -= 500 * dt; return p.t < p.life; });
    Z.pops = Z.pops.filter(p => { p.t += dt; return p.t < 1; });
    if (Z.phase === 'ready') { Z.ph += dt * 9; return; }
    if (Z.phase === 'over') { Z.tumble = Math.max(0, Z.tumble - dt); Z.speed = Math.max(0, Z.speed - 700 * dt); Z.x += Z.speed * dt; fall(dt);
      if (Z.overT > 0) { Z.overT -= dt; if (Z.overT <= 0) finish(); } return; }
    Z.speed = Math.min(SPEED1, Z.speed + 3 * dt); Z.x += Z.speed * dt; Z.ph += dt * (7 + Z.speed / 45);
    Z.hurt = Math.max(0, Z.hurt - dt); Z.tumble = Math.max(0, Z.tumble - dt); Z.chainT -= dt; if (Z.chainT <= 0) Z.chain = 0;
    fall(dt);
    while (Z.nextAt < Z.x + WL + 120) spawn();
    const left = Z.x - 22, right = Z.x + 26;
    for (const o of Z.obs) {
      if (o.hit || o.passed) continue;
      const a = o.wx - o.w / 2, b = o.wx + o.w / 2;
      if (b < left) {                                         // behind him, untouched: that's a clear
        o.passed = true; Z.cleared++; Z.combo++;
        const pts = (o.kind === 'hoop' ? 30 : 10) * mult(); Z.score += pts;
        if (o.kind === 'hoop') { Tune.sfx('hoop'); pop('Through the hoop! +' + pts, Z.x, 120); } else pop('+' + pts, Z.x, 80);
        if (Z.combo % 5 === 0 && Z.combo <= 20) pop('×' + mult() + ' streak!', Z.x, 150);
        tally();
      } else if (a < right) {
        if (o.kind === 'puddle') { if (!Z.air) { o.hit = true; Z.combo = 0; Tune.sfx('splash'); puff(Z.x + 6, 2, 14, '#bfe6f7', 180); pop('Splash!', Z.x, 70); tally(); } }
        else if (Z.hurt > 0) o.hit = true;                    // still tumbling: no clear, no second knock
        else if (Z.y < o.h - 4) stumble(o);
      }
    }
    for (const t of Z.bits) {
      if (t.got || Math.abs(t.wx - Z.x) > 32 || t.h < Z.y - 10 || t.h > Z.y + 60) continue;
      t.got = true; Z.treats++; Z.chain++; Z.chainT = 1.2;
      const pts = TREATS[t.kind] * mult(); Z.score += pts;
      Tune.sfx(t.kind === 'cream' ? 'cream' : 'treat', Z.chain); puff(t.wx, t.h, t.kind === 'cream' ? 12 : 5, t.kind === 'cream' ? '#ffe11a' : '#fff6d8', 120);
      if (t.kind !== 'bone') pop('+' + pts, t.wx, t.h + 20);
      tally();
    }
    const gone = Z.x - DOGX - 160;
    Z.obs = Z.obs.filter(o => o.wx > gone); Z.bits = Z.bits.filter(t => !t.got && t.wx > gone);
  }
  function fall(dt) {
    if (!Z.air) return;
    Z.buffer = Math.max(0, Z.buffer - dt);
    Z.vy -= GRAV * dt; Z.y += Z.vy * dt;
    if (Z.y <= 0) { Z.y = 0; Z.vy = 0; Z.air = false; puff(Z.x - 6, 2, 3, '#e8dcc0'); if (Z.buffer > 0 && Z.phase === 'run') { jump(); if (!held) Z.vy = Math.min(Z.vy, JUMP * .72); } }
  }

  /* ---------- drawing ---------- */
  const hash = n => { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; return ((Math.imul(n, 0xc2b2ae35) >>> 0) % 1000) / 1000; };
  const rect = (col, x, y, w, h) => { cx.fillStyle = col; cx.fillRect(x, y, w, h); };
  const oval = (col, x, y, rx, ry) => { cx.fillStyle = col; cx.beginPath(); cx.ellipse(x, y, rx, ry, 0, 0, 7); cx.fill(); };
  const shape = (col, pts) => { cx.fillStyle = col; cx.beginPath(); pts.forEach(([x, y], i) => i ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.closePath(); cx.fill(); };
  /* Things that scroll past at a fraction of Ammo's speed: fn(x, n) is called for each one on screen, n being its number along the track. */
  function strip(speed, every, fn) {
    const off = Z.x * speed, first = Math.floor(off / every) - 1;
    for (let n = first; (n * every - off) < WL + every; n++) fn(n * every - off, n);
  }
  function boneShape(x, y, len, th, col) { rect(col, x - len / 2, y - th / 2, len, th); for (const sx of [-1, 1]) for (const sy of [-1, 1]) oval(col, x + sx * len / 2, y + sy * th * .55, th * .62, th * .62); }

  function draw() {
    const sky = cx.createLinearGradient(0, 0, 0, GY); sky.addColorStop(0, '#6ec3f4'); sky.addColorStop(.7, '#c9ecfb'); sky.addColorStop(1, '#fdf3d0');
    cx.fillStyle = sky; cx.fillRect(0, 0, WL, GY);
    const sx = WL * .78, sy = GY * .22;
    const glow = cx.createRadialGradient(sx, sy, 10, sx, sy, 130); glow.addColorStop(0, 'rgba(255,246,190,.9)'); glow.addColorStop(1, 'rgba(255,246,190,0)');
    cx.fillStyle = glow; cx.fillRect(sx - 130, sy - 130, 260, 260); oval('#fff6c8', sx, sy, 30, 30);
    strip(.06, 260, (x, n) => {                               // clouds, and now and then one shaped like a bone: it is his dream
      const y = GY * (.12 + hash(n) * .32) + Math.sin(T * .4 + n) * 4;
      if (n % 4 === 0) boneShape(x, y, 70, 20, 'rgba(255,255,255,.9)');
      else { oval('rgba(255,255,255,.9)', x, y, 46, 14); oval('rgba(255,255,255,.9)', x - 22, y - 10, 24, 13); oval('rgba(255,255,255,.9)', x + 16, y - 13, 28, 16); }
    });
    cx.fillStyle = '#a9dba0'; cx.beginPath(); cx.moveTo(0, GY);
    for (let x = 0; x <= WL + 20; x += 20) cx.lineTo(x, GY - 70 - Math.sin((x + Z.x * .12) * .006) * 34 - Math.sin((x + Z.x * .12) * .017) * 12);
    cx.lineTo(WL + 20, GY); cx.fill();
    cx.fillStyle = '#7fc77d'; cx.beginPath(); cx.moveTo(0, GY);
    for (let x = 0; x <= WL + 20; x += 20) cx.lineTo(x, GY - 34 - Math.sin((x + Z.x * .25) * .009 + 2) * 20);
    cx.lineTo(WL + 20, GY); cx.fill();
    strip(.45, 210, (x, n) => {                               // trees
      const h = 70 + hash(n) * 60, w = 34 + hash(n + 9) * 20;
      rect('#7a5636', x - 5, GY - h * .5, 10, h * .5); oval('#4f9f5c', x, GY - h * .72, w, h * .36); oval('#62b56a', x - w * .3, GY - h * .8, w * .55, h * .24);
    });
    rect('#6cc06a', 0, GY, WL, H / sc - GY); rect('#58ad5a', 0, GY, WL, 6); rect('#e9d9a8', 0, GY + 14, WL, 26); rect('#dcc98f', 0, GY + 38, WL, 3);
    strip(1, 90, (x, n) => {                                  // flowers and tufts along the verge
      const y = GY + 52 + hash(n) * 22;
      if (n % 3) { oval(['#ff8fb0', '#ffe11a', '#ffffff'][Math.abs(n) % 3], x, y - 6, 4, 4); rect('#3f8f4a', x - .8, y - 3, 1.6, 7); }
      else shape('#4f9f52', [[x - 6, y], [x - 3, y - 9], [x, y], [x + 3, y - 11], [x + 6, y]]);
    });

    const X = wx => wx - Z.x + DOGX;
    for (const o of Z.obs) obstacle(o, X(o.wx), false);
    for (const t of Z.bits) treatShape(t, X(t.wx), GY - t.h - Math.sin(T * 4 + t.ph) * 3);
    if (!(Z.hurt > 0 && Z.phase === 'run' && Math.floor(T * 14) % 2)) {
      oval('rgba(0,0,0,.18)', DOGX, GY + 3, 30 - Z.y * .08, 5 - Z.y * .015);
      cx.save(); cx.translate(DOGX, GY - Z.y); ammo(); cx.restore();
    }
    for (const o of Z.obs) if (o.kind === 'hoop') obstacle(o, X(o.wx), true);
    for (const p of Z.parts) { cx.globalAlpha = 1 - p.t / p.life; oval(p.col, X(p.wx), GY - Math.max(0, p.h), p.r, p.r); } cx.globalAlpha = 1;
    cx.textAlign = 'center'; cx.font = '700 22px "Barlow Condensed", "Arial Narrow", sans-serif';
    for (const p of Z.pops) { cx.globalAlpha = 1 - p.t; cx.lineWidth = 4; cx.strokeStyle = '#1f4a3a'; cx.strokeText(p.text, X(p.wx), GY - p.h - p.t * 40); cx.fillStyle = '#fff'; cx.fillText(p.text, X(p.wx), GY - p.h - p.t * 40); } cx.globalAlpha = 1;
    for (let i = 0; i < LIVES; i++) paw(22 + i * 30, 84 / sc, i < Z.lives);
  }
  function paw(x, y, on) {
    const col = on ? '#3a2a20' : 'rgba(58,42,32,.22)';
    oval(col, x, y + 3, 7.5, 6.5); for (const [dx, dy] of [[-8, -5], [-3, -10], [3, -10], [8, -5]]) oval(col, x + dx, y + dy, 3, 3.6);
  }
  function obstacle(o, x, front) {
    cx.save(); cx.translate(x, GY);
    if (o.kind === 'hoop') {                                  // drawn in two halves, so Ammo passes between them
      cx.lineWidth = 9; cx.lineCap = 'butt';
      if (!front) { rect('#8a93a6', -3, -46, 6, 46); rect('#6d7688', -16, -5, 32, 5); }
      for (let i = 0; i < 8; i++) { cx.strokeStyle = i % 2 ? '#ffffff' : '#e5484d'; cx.beginPath();
        const a0 = (front ? Math.PI / 2 : -Math.PI / 2) + i * Math.PI / 8; cx.ellipse(0, -95, 15, 50, 0, a0, a0 + Math.PI / 8 + .02); cx.stroke(); }
    } else if (o.kind === 'cone') { rect('#e26f12', -14, -5, 28, 5); shape('#ff8a1f', [[-11, -5], [-3.5, -34], [3.5, -34], [11, -5]]); shape('#ffffff', [[-8, -15], [-5.6, -24], [5.6, -24], [8, -15]]); }
    else if (o.kind === 'sign') { shape('#ffe11a', [[-15, 0], [-5, -44], [5, -44], [15, 0]]); shape('#1b1b1b', [[0, -34], [-7, -14], [7, -14]]); rect('#ffe11a', -1, -29, 2, 9); rect('#ffe11a', -1, -19, 2, 2.4); }
    else if (o.kind === 'puddle') { oval('#6ec3e8', 0, 4, 48, 6); oval('rgba(255,255,255,.6)', -14, 2.5, 14, 1.6); if (o.hit) oval('#58add4', 4, 4, 30, 4); }
    else { const h = o.h;                                      // a hurdle: striped bar between two posts
      rect('#f4f7fb', -9, -h - 8, 5, h + 8); rect('#f4f7fb', 7, -h - 8, 5, h + 8); rect('#8a93a6', -13, -3, 12, 3); rect('#8a93a6', 3, -3, 12, 3);
      for (let i = 0; i < 4; i++) rect(i % 2 ? '#ffffff' : (o.kind === 'high' ? '#3b6fd4' : '#e5484d'), -12 + i * 7, -h - 1, 7, 8);
      if (o.kind === 'high') for (let i = 0; i < 4; i++) rect(i % 2 ? '#3b6fd4' : '#ffffff', -12 + i * 7, -h * .55, 7, 6); }
    cx.restore();
  }
  function treatShape(t, x, y) {
    if (t.kind === 'bone') { boneShape(x, y, 18, 9, '#8a5a2b'); boneShape(x, y, 17, 6, '#fff8e1'); }
    else if (t.kind === 'sausage') { cx.save(); cx.translate(x, y); cx.rotate(-.4 + Math.sin(T * 3 + t.ph) * .15); cx.strokeStyle = '#b5552f'; cx.lineWidth = 9; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(-9, 0); cx.quadraticCurveTo(0, 5, 9, 0); cx.stroke();
      cx.strokeStyle = '#e08a5c'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(-7, -2); cx.quadraticCurveTo(0, 2, 6, -2); cx.stroke(); cx.restore(); }
    else { oval('rgba(255,225,26,.35)', x, y, 22 + Math.sin(T * 6) * 3, 22 + Math.sin(T * 6) * 3); rect('#e9b93f', x - 12, y - 8, 24, 16); rect('#fff3c4', x - 9, y - 5, 18, 10); rect('#e9b93f', x - 6, y - 2, 12, 4); }
  }
  /* Ammo, side on and facing right, with his feet at (0, 0). Dark sable shepherd, tan legs, hi-vis harness. */
  function ammo() {
    const DARK = '#2b2623', BLACK = '#141110', SABLE = '#6e6153', TAN = '#c48d50', TAN2 = '#a87840', air = Z.air, ph = Z.ph;
    const spin = Z.tumble > 0 ? (1 - Z.tumble / .6) * Math.PI * 2 : air ? clamp(-Z.vy / 2600, -.28, .28) : Math.sin(ph) * .04;
    cx.translate(0, -38 + (air ? 0 : -Math.abs(Math.sin(ph)) * 3)); cx.rotate(spin); cx.translate(0, 38);
    cx.lineCap = 'round'; cx.lineJoin = 'round';
    const leg = (hx, hy, a, col, w) => { const kx = hx + Math.sin(a) * 17, ky = hy + Math.cos(a) * 17, b = a + (a > 0 ? -.55 : .35), px = kx + Math.sin(b) * 17, py = ky + Math.cos(b) * 17;
      cx.strokeStyle = col; cx.lineWidth = w; cx.beginPath(); cx.moveTo(hx, hy); cx.lineTo(kx, ky); cx.lineTo(px, py); cx.lineTo(px + 5, py); cx.stroke(); };
    leg(20, -36, air ? .85 : Math.sin(ph + .9) * .85, TAN2, 7); leg(-24, -36, air ? -.8 : Math.sin(ph + Math.PI + .9) * .85, TAN2, 7);
    const wag = Math.sin(ph * 2);
    cx.strokeStyle = BLACK; cx.lineWidth = 9; cx.beginPath(); cx.moveTo(-30, -44); cx.quadraticCurveTo(-52, -48 + wag * 4, -64, -36 + wag * 8 - (air ? 16 : 0)); cx.stroke();
    oval(DARK, -2, -42, 33, 15); oval(BLACK, -6, -48, 27, 8);
    shape(SABLE, [[10, -55], [30, -68], [42, -54], [27, -33], [13, -35]]); oval(TAN, 22, -35, 8, 9);
    shape('#ffe11a', [[3, -57], [12, -58], [15, -28], [6, -28]]); shape('#e9edf3', [[4.5, -46], [13.2, -46.5], [13.6, -42], [5, -41.5]]);
    leg(22, -34, air ? 1.05 : Math.sin(ph) * .85, TAN, 8); leg(-26, -34, air ? -1 : Math.sin(ph + Math.PI) * .85, TAN, 8);
    const flap = air ? clamp(Z.vy / 160, -5, 5) : wag * 2;
    shape(BLACK, [[27, -73], [28, -95 - flap], [38, -77]]); shape(BLACK, [[35, -75], [41, -96 - flap], [47, -75]]); shape('#b98a72', [[37, -77], [41, -90 - flap], [44, -77]]);
    oval(DARK, 40, -68, 13, 11.5); shape(BLACK, [[45, -75], [63, -70], [66, -63], [48, -59]]); oval('#000', 65, -66.5, 2.8, 2.6);
    shape('#1c1513', [[48, -60], [62, -62], [55, -54]]);
    cx.save(); cx.translate(54, -57); cx.rotate(.3 + Math.sin(ph * 2) * .35); oval('#f08aa0', 0, 5, 3, 6.5); cx.restore();
    oval('#d6952f', 45, -71, 2.6, 2.4); oval('#120d08', 45.6, -71, 1.3, 1.3); oval('#fff', 46.2, -71.7, .5, .5);
    cx.strokeStyle = BLACK; cx.lineWidth = 1.8; cx.beginPath(); cx.moveTo(41, -75); cx.quadraticCurveTo(45, -77, 49, -74.5); cx.stroke();
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(280, root.clientWidth); H = Math.max(240, root.clientHeight);
    sc = Math.min(H / 420, W / 560); WL = W / sc; GY = H / sc - 96; DOGX = Math.min(150, WL * .24);
    cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000 || 0, 0, .035); last = now;
    update(dt); draw();
  }

  /* ---------- open and close ---------- */
  function open() {
    if (root) return;
    awaySince = Date.now(); Music.stop();
    root = document.createElement('div'); root.id = 'zoomies';
    root.innerHTML = `<canvas></canvas>
      <div class="lk-top"><p class="lk-tally"></p><span class="sp"></span>
        <button class="lk-btn" data-zm="sound" aria-pressed="${!save.mute}">Sound ${save.mute ? 'off' : 'on'}</button>
        <button class="lk-exit" data-zm="exit" aria-label="Exit, back to reality"><b>Exit</b><small>back to reality</small></button></div>
      <p class="zm-hint">Tap to jump<small>Hold for a bigger jump. Clear the obstacles, go through the hoops, eat everything.</small></p>
      <div class="lk-card" hidden></div>`;
    document.body.appendChild(root); document.documentElement.style.overflow = 'hidden';
    cv = root.querySelector('canvas'); cx = cv.getContext('2d'); held = false;
    resize(); reset();
    root.addEventListener('click', onClick); root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release); window.addEventListener('resize', resize);
    document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp);
    last = performance.now(); raf = requestAnimationFrame(frame);
  }
  function close() {
    if (!root) return;
    cancelAnimationFrame(raf); Tune.stop();
    window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); window.removeEventListener('resize', resize);
    document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp);
    root.remove(); root = null; Z = null; document.documentElement.style.overflow = '';
    if (typeof G !== 'undefined' && G && G.mode === 'door') { if (!G.res) G.t0 += Date.now() - awaySince; Music.start(); }   // time spent dreaming doesn't count against the door
  }
  function onDown(e) { if (!e.target.closest('[data-zm]') && !e.target.closest('.lk-card')) { e.preventDefault(); press(); } }
  function onKey(e) {
    if (e.key === 'Escape') return close();
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); if (!e.repeat) { if (Z && Z.phase === 'over' && Z.overT <= 0) reset(); else press(); } }
  }
  function onKeyUp(e) { if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') release(); }
  function onClick(e) {
    const b = e.target.closest('[data-zm]'); if (!b) return;
    const a = b.dataset.zm;
    if (a === 'exit') close();
    else if (a === 'again') reset();
    else if (a === 'sound') { save.mute = !save.mute; persist(); b.setAttribute('aria-pressed', !save.mute); b.textContent = 'Sound ' + (save.mute ? 'off' : 'on'); if (save.mute) Tune.stop(); else if (Z && Z.phase === 'run') Tune.start(); }
  }

  /* ---------- the way in: three taps on Ammo ---------- */
  let taps = 0, lastTap = 0, dreaming = false;
  document.addEventListener('click', e => {
    const d = e.target.closest && e.target.closest('.dg');
    if (!d || root || dreaming || d.closest('#lake') || document.getElementById('dreamfade')) return;
    const now = Date.now(); taps = now - lastTap < 700 ? taps + 1 : 1; lastTap = now;
    if (taps < 3) return;
    taps = 0; dreaming = true;
    Tune.prime();   // audio has to be unlocked inside the tap itself
    d.classList.add('snooze');
    const r = d.getBoundingClientRect(), zz = document.createElement('div');
    zz.className = 'zzz'; zz.innerHTML = '<span>z</span><span>z</span><span>Z</span>'; zz.style.left = r.left + r.width * .3 + 'px'; zz.style.top = r.top - 30 + 'px';
    const fade = document.createElement('div'); fade.id = 'dreamfade';
    document.body.appendChild(zz); document.body.appendChild(fade);
    setTimeout(() => { zz.remove(); d.classList.remove('snooze'); open(); fade.classList.add('out'); dreaming = false; setTimeout(() => fade.remove(), 900); }, 2100);
  });

  document.addEventListener('visibilitychange', () => { if (root && Z) { if (document.hidden) Tune.stop(); else if (Z.phase === 'run') Tune.start(); } });

  return { open, close, get isOpen() { return !!root; }, _state: () => Z, _press: press, _release: release };
})();
