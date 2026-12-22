'use strict';
/* The secret lake. Tap the door supervisor's face three times and she drifts off to go fishing. (Ammo has a dream of his own: see zoomies.js.)
   This is an overlay on top of the main game: #app and the game state underneath are left untouched,
   so the Exit sign drops you back exactly where you were. Uses julia(), dog(), figure(), save and persist from game.js. */

const Lake = (() => {
  const BAITS = [['maggot', 'Maggots'], ['worm', 'Worm'], ['corn', 'Sweetcorn'], ['bread', 'Bread'], ['boilie', 'Boilie'], ['spinner', 'Spinner']];
  /* baits: how much each species likes a bait (0 to 1). band: where it swims, as a fraction of the depth (0 surface, 1 bed).
     w: weight range in pounds. str: how hard it fights (0 to 1). n: how many live in the lake. */
  const SPECIES = [
    { id: 'roach', name: 'Roach', n: 2, baits: { maggot: 1, bread: .6, corn: .5, worm: .3 }, band: [.25, .6], w: [.2, 2], str: .12, len: 40, ratio: .36, body: '#aab8c2', belly: '#e6edf1', fin: '#d2553b',
      tip: "Small hook, light line, and a few maggots fed in with every cast. Little and often." },
    { id: 'rudd', name: 'Rudd', n: 2, baits: { bread: 1, maggot: .8, corn: .4 }, band: [.04, .24], w: [.2, 2.5], str: .14, len: 42, ratio: .4, body: '#d6b65c', belly: '#f3e3a6', fin: '#e0452b',
      tip: "Rudd feed near the top. Fish shallow and watch for them dimpling the surface." },
    { id: 'perch', name: 'Perch', n: 2, baits: { worm: 1, maggot: .7, spinner: .7 }, band: [.3, .7], w: [.3, 3.5], str: .25, len: 46, ratio: .42, body: '#8d9d4c', belly: '#dfe3b0', fin: '#e0652b', stripes: true,
      tip: "Perch hang around cover: jetties, reeds, sunken branches. A wriggling worm is hard for them to ignore." },
    { id: 'bream', name: 'Bream', n: 1, baits: { corn: .9, worm: .8, maggot: .7 }, band: [.7, .92], w: [2, 9], str: .35, len: 62, ratio: .54, body: '#9c8a5c', belly: '#d8cba4', fin: '#5e5340',
      tip: "Bream move in shoals along the bottom. Catch one and stay put: the rest are close." },
    { id: 'tench', name: 'Tench', n: 1, baits: { worm: 1, corn: .9, bread: .3 }, band: [.76, .95], w: [1.5, 8], str: .5, len: 58, ratio: .44, body: '#5f7340', belly: '#a8b07a', fin: '#3f4d2c', eye: '#c8322a',
      tip: "Dawn and dusk, close in to the margins. Watch for pin-prick bubbles coming up." },
    { id: 'carp', name: 'Common carp', n: 1, baits: { boilie: 1, corn: .8, bread: .7 }, band: [.5, .9], w: [5, 28], str: 1, len: 86, ratio: .46, body: '#b8893a', belly: '#ecd08a', fin: '#8a5f24',
      tip: "Sit on your hands. Carp are wary, so keep still, keep quiet, and let it run before you lean in." },
    { id: 'pike', name: 'Pike', n: 1, baits: { spinner: 1, worm: .2 }, band: [.35, .68], w: [4, 24], str: .9, len: 108, ratio: .2, body: '#6d8050', belly: '#d9dcb4', fin: '#a0683a', spots: true,
      tip: "Wire trace, always, and long forceps for unhooking. Those teeth are real." },
    { id: 'eel', name: 'Eel', n: 1, baits: { worm: 1 }, band: [.93, 1], w: [.5, 4], str: .45, len: 80, ratio: .1, body: '#3d3a33', belly: '#3d3a33', fin: '#3d3a33',
      tip: "Eels feed after dark. Wet your hands before you handle any fish, to protect its slime coat." }
  ];
  const JUNK = ["an old boot", "a traffic cone", "one wheel off a shopping trolley", "Kev's lost SIA licence (expired)", "a clipboard, somehow still dry", "a very wet lanyard", "a wet floor sign. Accurate"];
  const where = sp => { const m = (sp.band[0] + sp.band[1]) / 2; return m < .3 ? 'Near the surface' : m < .72 ? 'Midwater' : 'On the bottom'; };
  const lbOz = w => { let lb = Math.floor(w), oz = Math.round((w - lb) * 16); if (oz === 16) { lb++; oz = 0; } return lb ? `${lb} lb ${oz} oz` : `${oz} oz`; };
  const REL_AIR = .75;   // seconds the released fish spends between her hands and the water
  const R = Math.random, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let root = null, cv, cx, W = 0, H = 0, raf = 0, last = 0, T = 0, L = null, faceNow = '', restore = null, awaySince = 0;
  let waterY, bedY, deckY, jx, jettyEnd, minX, tip;

  /* ---------- gentle sound ---------- */
  const Pond = (() => {
    let ctx, out, timer = null, noise;
    function init() {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      ctx = new AC(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
      const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      src.buffer = noise; src.loop = true; lp.type = 'lowpass'; lp.frequency.value = 420; g.gain.value = .07;
      lfo.frequency.value = .14; lg.gain.value = .045; lfo.connect(lg); lg.connect(g.gain);       // water lapping
      src.connect(lp); lp.connect(g); g.connect(out); src.start(); lfo.start();
      return true;
    }
    function tone(type, f, t, peak, dur, f2) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * .8);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05);
    }
    function drift() {       // a slow pentatonic note now and then, and the odd bird
      if (!ctx || save.mute) return;
      const t = ctx.currentTime, scale = [196, 220, 261.6, 293.7, 329.6, 392, 440];
      tone('sine', pick(scale), t, .05, 3.2);
      if (R() < .5) tone('sine', pick(scale) * 2, t + .9, .025, 2.6);
      if (R() < .35) { const b = 2300 + R() * 900; tone('sine', b, t + 1.6, .012, .12, b * 1.3); tone('sine', b * 1.1, t + 1.78, .012, .1, b * 1.4); }
    }
    return {
      prime() { try { if (!save.mute && (ctx || init())) ctx.resume(); } catch (e) { /* silent */ } },
      start() { try { if (save.mute || (!ctx && !init())) return; ctx.resume(); out.gain.setTargetAtTime(1, ctx.currentTime, .6); if (!timer) timer = setInterval(drift, 2800); } catch (e) { /* silent */ } },
      stop() { clearInterval(timer); timer = null; try { if (ctx) out.gain.setTargetAtTime(0, ctx.currentTime, .15); } catch (e) { /* ignore */ } },
      sfx(kind) {
        if (!ctx || save.mute) return;
        try {
          const t = ctx.currentTime;
          if (kind === 'plop') { tone('sine', 420, t, .2, .22, 110); }
          else if (kind === 'bite') { tone('triangle', 880, t, .12, .12); tone('triangle', 1175, t + .13, .12, .16); }
          else if (kind === 'land') { [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone('triangle', f, t + i * .11, .1, .5)); }
          else if (kind === 'lost') { tone('sine', 330, t, .1, .5, 150); }
          else if (kind === 'tick') { tone('square', 1500, t, .012, .03); }
        } catch (e) { /* ignore */ }
      }
    };
  })();

  /* ---------- fish ---------- */
  function yFor(sp) { return waterY + 24 + (bedY - waterY - 34) * lerp(sp.band[0], sp.band[1], R()); }
  function makeFish(sp, fromEdge) {
    const f = R() * R();
    return { sp, weight: lerp(sp.w[0], sp.w[1], f), len: sp.len * (.82 + .5 * f), x: fromEdge ? W + 80 : lerp(minX + 20, W - 30, R()), y: 0, baseY: yFor(sp),
      dir: fromEdge ? -1 : (R() < .5 ? -1 : 1), speed: 9 + R() * 14 + (sp.id === 'pike' ? 6 : 0), ph: R() * 7, state: 'swim', t: 0, cool: 0 };
  }
  function stock() { L.fish = []; SPECIES.forEach(sp => { for (let i = 0; i < sp.n; i++) L.fish.push(makeFish(sp)); }); L.fish.forEach(f => { f.y = f.baseY; }); }

  function drawFish(c, sp, x, y, len, dir, wig, alpha) {
    const h = len * sp.ratio;
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.scale(dir, 1);
    if (sp.id === 'eel') {
      c.strokeStyle = sp.body; c.lineWidth = h; c.lineCap = 'round'; c.beginPath();
      for (let i = 0; i <= 12; i++) { const px = -len / 2 + len * i / 12, py = Math.sin(i * .9 + wig * 3) * 3.5 * (1 - i / 14); i ? c.lineTo(px, py) : c.moveTo(px, py); }
      c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(len / 2 - 3, -1, 1.5, 0, 7); c.fill(); c.restore(); return;
    }
    const tw = wig * h * .25;
    c.fillStyle = sp.fin;
    c.beginPath(); c.moveTo(-len * .4, 0); c.lineTo(-len * .62, -h * .55 + tw); c.lineTo(-len * .55, tw); c.lineTo(-len * .62, h * .55 + tw); c.closePath(); c.fill();
    const back = sp.id === 'pike' ? -len * .22 : 0;
    c.beginPath(); c.moveTo(back - len * .12, -h * .42); c.lineTo(back + len * .04, -h * .9); c.lineTo(back + len * .18, -h * .4); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(len * .02, h * .4); c.lineTo(-len * .06, h * .8); c.lineTo(len * .14, h * .42); c.closePath(); c.fill();
    c.fillStyle = sp.body; c.beginPath(); c.ellipse(0, 0, len * .48, h * .5, 0, 0, 7); c.fill();
    c.save(); c.clip();
    c.fillStyle = sp.belly; c.fillRect(-len * .5, h * .14, len, h * .5);
    if (sp.stripes) { c.fillStyle = '#3b4a1f'; for (let i = 0; i < 5; i++) c.fillRect(-len * .3 + i * len * .13, -h * .5, len * .05, h * .62); }
    if (sp.spots) { c.fillStyle = '#d9dcae'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-len * .36 + i * len * .085, (i % 2 ? -1 : 1) * h * .1, h * .09, 0, 7); c.fill(); } }
    c.restore();
    const er = Math.max(1.8, h * .11);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(len * .34, -h * .1, er, 0, 7); c.fill();
    c.fillStyle = sp.eye || '#111'; c.beginPath(); c.arc(len * .345, -h * .1, er * .55, 0, 7); c.fill();
    c.restore();
  }
  function thumb(canvas, sp) {
    const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height);
    const len = Math.min(canvas.width * .78, canvas.height * .8 / Math.max(sp.ratio, .16));
    drawFish(c, sp, canvas.width * .54, canvas.height / 2, len, 1, 0, 1);
  }

  /* ---------- state changes ---------- */
  const say = m => { L.msg = m; const el = root.querySelector('.lk-msg'); el.textContent = m; el.hidden = !m; };
  function face() {
    const e = { wait: L.suitor ? 'sceptic' : 'neutral', bite: 'shock', fight: L.fight && L.fight.run ? 'shock' : 'grimace', landed: 'wink', release: 'wink', lost: 'roll' }[L.phase] || 'neutral';
    if (e !== faceNow) { faceNow = e; root.querySelector('.lk-face').innerHTML = julia(e); }
  }
  function tally() {
    const rec = save.lake.fish, kinds = Object.keys(rec).length, total = Object.values(rec).reduce((s, r) => s + r.n, 0);
    root.querySelector('.lk-tally').innerHTML = `<b>The lake</b> ${total} caught · ${kinds}/${SPECIES.length} species`;
  }
  function panel() {
    const ph = L.phase, mid = root.querySelector('.lk-mid'), act = root.querySelector('.lk-act');
    mid.innerHTML = ph === 'fight'
      ? `<div class="lk-meter"><span>Line tension</span><div class="lk-bar"><i id="lk-ten"></i></div></div><div class="lk-meter"><span>Reeled in</span><div class="lk-bar"><i id="lk-dist"></i></div></div><p class="lk-cue" id="lk-cue"></p>`
      : `<p class="lk-label">${ph === 'idle' ? 'Choose your bait' : 'Bait on the hook (reel in to change)'}</p><div class="lk-baits">${BAITS.map(([id, n]) =>
          `<button class="lk-chip" data-lk="bait" data-id="${id}" aria-pressed="${L.bait === id}" ${ph === 'idle' ? '' : 'disabled'}>${n}</button>`).join('')}</div>`;
    act.innerHTML = ph === 'idle' ? `<p class="lk-hint">Tap the water to cast</p>`
      : ph === 'fight' ? `<button class="lk-main" data-lk="reel">Hold to reel</button>`
      : ph === 'wait' || ph === 'bite' ? `<button class="lk-main ${ph === 'bite' ? 'pulse' : ''}" data-lk="strike">${ph === 'bite' ? 'Strike!' : 'Strike'}</button><button class="lk-btn" data-lk="reelin">Reel in</button>` : '';
  }
  function phase(p) { L.phase = p; L.t = 0; L.reeling = false; panel(); face(); }
  function toIdle(msg) { if (L.suitor) L.suitor.state = 'swim'; L.caught = null; L.rel = null; root.querySelector('.lk-say').hidden = true; L.hook = null; L.suitor = null; L.junk = null; L.fight = null; phase('idle'); say(msg || 'Pick a bait, then tap the water where you want it to sit.'); }
  function ripple(x, big) { L.ripples.push({ x, r: 2, a: big ? .9 : .6, v: big ? 46 : 26 }); }

  function cast(x, y) {
    if (L.phase !== 'idle') return;
    if (x < minX + 30 || y < waterY + 6) return say('Tap the water, out past the jetty, at the depth you want your bait.');
    L.hook = { x: clamp(x, minX + 30, W - 16), ty: clamp(y, waterY + 26, bedY - 8), y: waterY };
    phase('cast'); say('');
  }
  function strike() {
    if (L.phase === 'bite') {
      const s = L.suitor, str = s ? s.sp.str : .3;
      if (s) s.state = 'hooked';
      L.fight = { dist: 1, tension: .35, run: false, runT: 0, next: 1.2 + R() * 2, slack: 0, over: 0, str, sx: L.hook.x, sy: L.hook.y, tick: 0 };
      phase('fight'); say(s ? 'Fish on! Hold to reel. Ease off when it runs.' : "Something heavy. It's not fighting back...");
    } else if (L.phase === 'wait') {
      if (L.suitor) { L.suitor.state = 'flee'; L.suitor.t = 1.3; L.suitor.cool = 12; L.suitor = null; face(); say('Too soon! Wait for the float to go right under.'); }
      else say('Nothing there yet. Patience is most of fishing.');
    }
  }
  function lose(msg) {
    if (L.suitor) { L.suitor.state = 'flee'; L.suitor.t = 1.6; L.suitor.cool = 10; }
    L.suitor = null; L.hook = null; L.fight = null; Pond.sfx('lost'); phase('lost'); say(msg);
  }
  function land() {
    const s = L.suitor, card = root.querySelector('.lk-card');
    Pond.sfx('land'); ripple(minX + 20, true);
    if (s) {
      const rec = save.lake.fish[s.sp.id] || { n: 0, best: 0 }, pb = s.weight > rec.best;
      rec.n++; rec.best = Math.max(rec.best, s.weight); save.lake.fish[s.sp.id] = rec; persist();
      const sp = s.sp, lake = L; L.caught = { sp, len: s.len }; L.fish.splice(L.fish.indexOf(s), 1);
      setTimeout(() => { if (L === lake) L.fish.push(Object.assign(makeFish(sp, true), { y: yFor(sp) })); }, 5000);
      card.innerHTML = `<canvas width="300" height="130"></canvas><h2>${sp.name}</h2><p class="lk-wt">${lbOz(s.weight)}${pb ? (rec.n > 1 ? ' · new personal best' : ' · first one in the book') : ''}</p>
        <p class="lk-tip"><b>Coach's note.</b> ${sp.tip}</p><button class="lk-main" data-lk="release">Slip it back</button>`;
      thumb(card.querySelector('canvas'), sp);
    } else {
      save.lake.junk = (save.lake.junk || 0) + 1; persist();
      card.innerHTML = `<h2>You caught ${L.junk}</h2><p class="lk-wt">Not a fish. Ammo is very interested anyway.</p>
        <p class="lk-tip"><b>Coach's note.</b> Take litter home with you. Leave the bank cleaner than you found it.</p><button class="lk-main" data-lk="release">Bin it</button>`;
    }
    card.hidden = false; L.hook = null; L.fight = null; phase('landed'); say(''); tally();
  }
  function guide() {
    const card = root.querySelector('.lk-card'), rec = save.lake.fish;
    card.innerHTML = `<h2>Who's in the lake</h2><div class="lk-guide">${SPECIES.map(sp => {
      const r = rec[sp.id], likes = BAITS.filter(([id]) => (sp.baits[id] || 0) >= .7).map(b => b[1].toLowerCase()).join(', ');
      return `<div class="lk-sp"><canvas width="150" height="64" data-sp="${sp.id}"></canvas><div><b>${sp.name}</b><span>${where(sp)} · likes ${likes}</span>
        <span>${lbOz(sp.w[0])} to ${lbOz(sp.w[1])} · ${r ? `caught ${r.n}, best ${lbOz(r.best)}` : 'not caught yet'}</span></div></div>`; }).join('')}</div>
      <button class="lk-main" data-lk="close">Back to the water</button>`;
    card.querySelectorAll('canvas').forEach(c => thumb(c, SPECIES.find(s => s.id === c.dataset.sp)));
    card.hidden = false;
  }

  /* ---------- simulation ---------- */
  function update(dt) {
    T += dt; L.t += dt;
    const h = L.hook;
    if (L.phase === 'cast' && L.t >= .7) { Pond.sfx('plop'); ripple(h.x, true); phase('sink'); }
    if (L.phase === 'sink') { h.y = Math.min(h.ty, h.y + 70 * dt); if (h.y >= h.ty) { phase('wait'); say('Now we wait. Watch the float.'); } }
    if (L.phase === 'lost' && L.t > 2) toIdle();
    if (L.phase === 'release') {       // the fish is lowered in from the jetty, then swims off down and out
      if (!L.rel.splashed && L.t >= REL_AIR) { L.rel.splashed = true; Pond.sfx('plop'); ripple(minX + 34, true); ripple(minX + 34);
        for (let i = 0; i < 9; i++) L.drops.push({ x: minX + 34, y: waterY, vx: (R() - .5) * 120, vy: -60 - R() * 110, a: 1 }); }
      if (L.t > REL_AIR + 1.9) toIdle('Back it goes, none the worse. Cast again when you like.');
    }
    if (L.phase === 'wait' && !L.suitor) {
      for (const f of L.fish) {
        if (f.state !== 'swim' || f.cool > 0) continue;
        const like = f.sp.baits[L.bait] || 0; if (!like) continue;
        const d = Math.hypot(f.x - h.x, f.y - h.y), range = 80 + 130 * like;
        if ((d < range && R() < like * .9 * dt) || (d < range * 2.4 && R() < like * .07 * dt)) { f.state = 'curious'; L.suitor = f; face(); say('Something has noticed your bait...'); break; }
      }
      if (!L.suitor && L.t > 9 && R() < (h.ty > bedY - 30 ? .07 : .02) * dt) { L.junk = pick(JUNK); Pond.sfx('bite'); phase('bite'); say('The float is going under, slowly...'); }
      if (!L.suitor && L.phase === 'wait' && L.t > 16 && !L.nudged) { L.nudged = true; say("Quiet out there. Try a different bait or depth? The lake guide shows who likes what."); }
    }
    if (L.phase === 'bite' && L.t > (L.junk ? 3 : 1.6)) {
      if (L.suitor) { lose(`${L.suitor.sp.name} 1, you 0. It had your bait and left.`); } else { L.junk = null; phase('wait'); say('Whatever it was, it let go.'); }
    }
    for (const f of L.fish) {
      f.cool = Math.max(0, f.cool - dt);
      if (f.state === 'swim') {
        f.x += f.dir * f.speed * dt; f.y = lerp(f.y, f.baseY + Math.sin(T * .8 + f.ph) * 4, Math.min(1, dt * 2));
        if (f.x < minX + 10) f.dir = 1; else if (f.x > W - 20) f.dir = -1; else if (R() < .02 * dt) f.dir *= -1;
      } else if (f.state === 'curious' && h) {
        const dx = h.x - f.dir * f.len * .4 - f.x, dy = h.y - f.y, d = Math.hypot(dx, dy) || 1;
        if (Math.abs(dx) > 6) f.dir = dx > 0 ? 1 : -1;
        f.x += dx / d * 46 * dt; f.y += dy / d * 46 * dt;
        if (d < 10) { f.state = 'nibble'; f.t = 1.1 + R() * 2.2; say('A nibble. Wait for it...'); }
      } else if (f.state === 'nibble') {
        f.t -= dt; if (R() < 3 * dt) ripple(h.x);
        if (f.t <= 0) {
          if (R() < .8) { f.state = 'bite'; Pond.sfx('bite'); ripple(h.x, true); phase('bite'); say('Float under! Strike!'); }
          else { f.state = 'swim'; f.cool = 6; L.suitor = null; face(); say('It lost interest. Give it a minute.'); }
        }
      } else if (f.state === 'flee') {
        f.x += f.dir * -1 * 150 * dt; f.t -= dt; if (f.t <= 0) { f.state = 'swim'; f.x = clamp(f.x, minX + 12, W - 22); }
      } else if (!h && (f.state === 'curious' || f.state === 'nibble' || f.state === 'bite')) { f.state = 'swim'; }
    }
    if (L.phase === 'fight') {
      const F = L.fight, s = L.suitor;
      if (s) { F.next -= dt; if (!F.run && F.next <= 0) { F.run = true; F.runT = .7 + R() * .8 * (.6 + F.str); face(); } if (F.run) { F.runT -= dt; if (F.runT <= 0) { F.run = false; F.next = 1.4 + R() * 2.6; face(); } } }
      const target = L.reeling ? (F.run ? 1.25 : .72) : (F.run ? .45 : 0);
      F.tension = clamp(lerp(F.tension, target, Math.min(1, (L.reeling && F.run ? .8 + .6 * F.str : 1.5) * dt)), 0, 1);
      if (L.reeling && !F.run) { F.dist -= dt / (2.4 + F.str * 5); F.tick += dt; if (F.tick > .09) { F.tick = 0; Pond.sfx('tick'); } }
      else if (!L.reeling && F.run) F.dist = Math.min(1, F.dist + dt * .06 * F.str);
      F.over = F.tension >= .995 ? F.over + dt : 0;
      F.slack = F.tension < .1 && !F.run ? F.slack + dt : Math.max(0, F.slack - dt * 2);
      if (s) { s.x = lerp(minX + 26, F.sx, F.dist) + Math.sin(T * 9) * (F.run ? 9 : 4); s.y = lerp(waterY + 16, F.sy, F.dist) + Math.cos(T * 7) * 3; s.dir = F.run ? 1 : -1; if (R() < 2 * dt && F.dist < .3) ripple(s.x); }
      const ten = document.getElementById('lk-ten'), di = document.getElementById('lk-dist'), cue = document.getElementById('lk-cue');
      if (ten) { ten.style.width = F.tension * 100 + '%'; ten.style.background = F.tension > .9 ? '#e5484d' : F.tension > .76 ? '#ff8a1f' : '#4fd18b'; di.style.width = (1 - F.dist) * 100 + '%';
        cue.textContent = F.run ? "It's running. Ease off!" : F.slack > 1 ? 'Line is slack. Reel!' : L.reeling ? 'Steady. Keep it coming.' : 'Hold the button to reel.'; }
      if (F.over > .25) lose(s ? `Ping. The line's gone, and so is the ${s.sp.name.toLowerCase()}. Ease off when it runs.` : 'Ping. Whatever it was, the lake is keeping it.');
      else if (F.slack > 3.2) lose(s ? `Slack line, and the ${s.sp.name.toLowerCase()} slipped the hook. Keep a gentle pressure on.` : 'It slid off the hook and sank.');
      else if (F.dist <= 0) land();
    }
    L.drops = L.drops.filter(d => { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 420 * dt; d.a -= dt * 1.4; return d.a > 0 && d.y < waterY + 4; });
    L.ripples = L.ripples.filter(r => { r.r += r.v * dt; r.a -= dt * .7; return r.a > 0; });
  }

  /* ---------- drawing ---------- */
  function hill(col, base, amp, k, ph) {
    cx.fillStyle = col; cx.beginPath(); cx.moveTo(0, waterY);
    for (let x = 0; x <= W; x += 12) cx.lineTo(x, base - Math.sin(x * k + ph) * amp - Math.sin(x * k * 2.7 + ph * 2) * amp * .35);
    cx.lineTo(W, waterY); cx.closePath(); cx.fill();
  }
  function draw() {
    let g = cx.createLinearGradient(0, 0, 0, waterY); g.addColorStop(0, '#5b90b6'); g.addColorStop(.62, '#f1c7a3'); g.addColorStop(1, '#ffe4bd');
    cx.fillStyle = g; cx.fillRect(0, 0, W, waterY);
    const sx = W * .7, sy = waterY - 30;
    g = cx.createRadialGradient(sx, sy, 6, sx, sy, 150); g.addColorStop(0, '#fff6dccc'); g.addColorStop(1, '#fff6dc00'); cx.fillStyle = g; cx.fillRect(sx - 150, sy - 150, 300, 300);
    cx.fillStyle = '#fff5da'; cx.beginPath(); cx.arc(sx, sy, 24, 0, 7); cx.fill();
    cx.fillStyle = '#ffffffb0';
    for (let i = 0; i < 4; i++) { const x = ((i * 337 + T * (3 + i)) % (W + 240)) - 120, y = 26 + i * 21 % 70; cx.beginPath(); cx.ellipse(x, y, 46, 11, 0, 0, 7); cx.ellipse(x + 30, y - 8, 30, 10, 0, 0, 7); cx.fill(); }
    hill('#93b4a6', waterY - 44, 24, .006, 1); hill('#6d9783', waterY - 20, 16, .011, 4);
    cx.fillStyle = '#4c7a63'; for (let x = minX + 40; x < W + 20; x += 31) { cx.beginPath(); cx.arc(x, waterY - 8 - (x * 7 % 9), 11 + (x * 13 % 7), 0, 7); cx.fill(); }
    // water
    g = cx.createLinearGradient(0, waterY, 0, H); g.addColorStop(0, '#62a7b6'); g.addColorStop(.22, '#2f7285'); g.addColorStop(1, '#123440');
    cx.fillStyle = g; cx.fillRect(0, waterY, W, H - waterY);
    cx.fillStyle = '#fff3d030'; for (let i = 0; i < 7; i++) { const w = 60 - i * 6; cx.fillRect(sx - w / 2 + Math.sin(T * 1.2 + i) * 5, waterY + 3 + i * 7, w, 3); }
    cx.fillStyle = '#ffffff0d'; for (let i = 0; i < 4; i++) { const x = W * (.3 + i * .19) + Math.sin(T * .2 + i) * 20; cx.beginPath(); cx.moveTo(x, waterY); cx.lineTo(x + 50, waterY); cx.lineTo(x - 30, H); cx.lineTo(x - 120, H); cx.closePath(); cx.fill(); }
    // bed, rocks, the wet floor sign, weeds
    cx.fillStyle = '#2f3f33'; cx.beginPath(); cx.moveTo(0, H); for (let x = 0; x <= W; x += 16) cx.lineTo(x, bedY + Math.sin(x * .02) * 5); cx.lineTo(W, H); cx.closePath(); cx.fill();
    cx.fillStyle = '#3d4d45'; [[.45, 13], [.82, 17], [.63, 9]].forEach(([p, r]) => { cx.beginPath(); cx.ellipse(W * p, bedY + 3, r * 1.5, r, 0, Math.PI, 0); cx.fill(); });
    const zx = W * .9, zy = bedY + 2; cx.fillStyle = '#c9b21c'; cx.beginPath(); cx.moveTo(zx - 13, zy); cx.lineTo(zx - 4, zy - 30); cx.lineTo(zx + 6, zy - 30); cx.lineTo(zx + 15, zy); cx.closePath(); cx.fill();
    cx.fillStyle = '#1b1b1b'; cx.beginPath(); cx.moveTo(zx + 1, zy - 22); cx.lineTo(zx - 5, zy - 9); cx.lineTo(zx + 7, zy - 9); cx.closePath(); cx.fill();
    cx.lineCap = 'round'; cx.lineWidth = 3;
    for (let i = 0; i < 16; i++) { const x = minX + 30 + (i * 173 % Math.max(60, W - minX - 50)), hgt = 22 + i * 37 % 46; cx.strokeStyle = i % 3 ? '#3f7a4c' : '#2f6240';
      cx.beginPath(); cx.moveTo(x, bedY + 4); cx.quadraticCurveTo(x + Math.sin(T * .9 + i) * 9, bedY - hgt * .5, x + Math.sin(T * .9 + i + 1) * 13, bedY - hgt); cx.stroke(); }
    // reeds and lily pads on the far side
    for (let i = 0; i < 7; i++) { const x = W - 12 - i * 9, top = waterY - 34 - i * 11 % 26; cx.strokeStyle = '#5d7d3f'; cx.lineWidth = 2.5; cx.beginPath(); cx.moveTo(x, waterY + 14); cx.lineTo(x + Math.sin(T + i) * 2, top); cx.stroke();
      if (i % 2) { cx.strokeStyle = '#6b4a2b'; cx.lineWidth = 5; cx.beginPath(); cx.moveTo(x + Math.sin(T + i) * 2, top); cx.lineTo(x + Math.sin(T + i) * 2, top + 12); cx.stroke(); } }
    cx.fillStyle = '#5d9a57'; [[.78, 15], [.83, 11], [.56, 12]].forEach(([p, r]) => { cx.beginPath(); cx.ellipse(W * p, waterY + 2 + Math.sin(T + p * 9), r, 3.5, 0, 0, 7); cx.fill(); });
    // fish
    for (const f of L.fish) {
      const wig = Math.sin(T * (f.state === 'swim' ? 5 : 12) + f.ph);
      drawFish(cx, f.sp, f.x, f.y, f.len, f.dir, wig, .92);
      if (L.names && f.state !== 'hooked') { cx.font = '600 12px Barlow, sans-serif'; cx.textAlign = 'center'; cx.fillStyle = '#ffffffb8'; cx.fillText(f.sp.name, f.x, f.y - f.len * f.sp.ratio / 2 - 8); }
    }
    // jetty
    cx.fillStyle = '#5d4630'; [jettyEnd - 12, jx - 46].forEach(x => { cx.fillRect(x, deckY, 9, waterY - deckY + 70); });
    cx.fillStyle = '#12344088'; [jettyEnd - 12, jx - 46].forEach(x => { cx.fillRect(x, waterY, 9, 70); });
    cx.fillStyle = '#8f6f4d'; cx.fillRect(-10, deckY, jettyEnd + 10, 9); cx.fillStyle = '#6f553a'; for (let x = 8; x < jettyEnd; x += 22) cx.fillRect(x, deckY, 2, 9);
    // rod, line, float
    const F = L.fight, bend = F ? F.tension : 0, tx = tip.x + bend * 14, ty = tip.y + bend * 30, hx = jx + 16, hy = deckY - 60;
    cx.strokeStyle = '#2b2b2b'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(hx, hy); cx.quadraticCurveTo(lerp(hx, tip.x, .6), lerp(hy, tip.y, .75), tx, ty); cx.stroke();
    cx.strokeStyle = '#ffffffc0'; cx.lineWidth = 1;
    const h = L.hook;
    if (L.phase === 'cast') { const p = L.t / .7, bx = lerp(tx, h.x, p), by = lerp(ty, waterY, p) - Math.sin(p * Math.PI) * 90; cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(bx, by); cx.stroke(); float(bx, by); }
    else if (F) { const s = L.suitor, ex = s ? s.x + s.dir * s.len * .45 : lerp(minX + 26, F.sx, F.dist), ey = s ? s.y : lerp(waterY + 16, F.sy, F.dist); cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(ex, ey); cx.stroke();
      if (!s) { cx.fillStyle = '#3b3027'; cx.fillRect(ex - 9, ey - 6, 18, 12); } }
    else if (h) {
      const nib = L.suitor && L.suitor.state === 'nibble', dip = L.phase === 'bite' ? 11 : nib ? Math.sin(T * 22) * 2.5 : Math.sin(T * 2) * .8, by = waterY + dip;
      cx.beginPath(); cx.moveTo(tx, ty); cx.quadraticCurveTo(lerp(tx, h.x, .5), lerp(ty, by, .5) + 26, h.x, by); cx.lineTo(h.x, h.y); cx.stroke();
      float(h.x, by); cx.fillStyle = { maggot: '#f3e9d2', worm: '#c26a5a', corn: '#ffd23c', bread: '#fff', boilie: '#a8522e', spinner: '#d8dde6' }[L.bait]; cx.beginPath(); cx.arc(h.x, h.y + 3, 3.2, 0, 7); cx.fill();
    } else { cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(tx + 3, ty + 44 + Math.sin(T * 1.5) * 3); cx.stroke(); }
    for (const r of L.ripples) { cx.strokeStyle = `rgba(255,255,255,${r.a * .7})`; cx.lineWidth = 1.5; cx.beginPath(); cx.ellipse(r.x, waterY + 1, r.r, r.r * .22, 0, 0, 7); cx.stroke(); }
    if (L.phase === 'release' && L.rel) {
      const r = L.rel, x0 = jx + 22, y0 = deckY - 46, x1 = minX + 34; let x, y, ang, alpha = 1;
      if (L.t < REL_AIR) { const p = L.t / REL_AIR; x = lerp(x0, x1, p); y = lerp(y0, waterY, p * p) - Math.sin(p * Math.PI) * 26; ang = lerp(.15, 1.15, p); }
      else { const u = L.t - REL_AIR; x = x1 + u * 22 + u * u * 34; y = waterY + 8 + u * 62 - u * u * 9; ang = Math.max(.12, 1.15 - u * 1.1); alpha = clamp(1.25 - u / 1.5, 0, 1); }
      cx.save(); cx.translate(x, y); cx.rotate(ang); drawFish(cx, r.sp, 0, 0, r.len, 1, Math.sin(T * 14), alpha); cx.restore();
    }
    cx.fillStyle = '#e8f6fa'; for (const d of L.drops) { cx.globalAlpha = Math.max(0, d.a); cx.beginPath(); cx.arc(d.x, d.y, 2.2, 0, 7); cx.fill(); } cx.globalAlpha = 1;
    // surface line and a dragonfly
    cx.strokeStyle = '#ffffff55'; cx.lineWidth = 1.5; cx.beginPath(); for (let x = 0; x <= W; x += 14) cx.lineTo(x, waterY + Math.sin(x * .05 + T * 1.4) * 1.2); cx.stroke();
    const dx = W * .5 + Math.sin(T * .31) * W * .3, dy = waterY - 34 + Math.sin(T * 1.7) * 12; cx.strokeStyle = '#2d6f8f'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(dx - 7, dy); cx.lineTo(dx + 7, dy); cx.stroke();
    cx.strokeStyle = '#ffffffaa'; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(dx, dy); cx.lineTo(dx - 4, dy - 6 * Math.abs(Math.sin(T * 30))); cx.moveTo(dx, dy); cx.lineTo(dx + 4, dy - 6 * Math.abs(Math.sin(T * 30))); cx.stroke();
  }
  function float(x, y) {
    cx.fillStyle = '#fff'; cx.beginPath(); cx.ellipse(x, y, 3.6, 7, 0, 0, 7); cx.fill();
    cx.fillStyle = '#e5352b'; cx.beginPath(); cx.ellipse(x, y - 3.5, 3.6, 3.6, 0, Math.PI, 0); cx.fill(); cx.fillRect(x - .8, y - 14, 1.6, 8);
  }

  function resize() {
    const st = root.querySelector('.lk-stage'), r = st.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), oldW = W, oldH = H;
    W = Math.max(280, r.width); H = Math.max(240, r.height);
    cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    waterY = Math.round(H * .36); bedY = H - 20; deckY = waterY - 10; jx = Math.max(92, W * .11); jettyEnd = jx + 56; minX = jettyEnd + 18; tip = { x: jettyEnd + 44, y: deckY - 116 };
    const me = root.querySelector('.lk-me'), dg = root.querySelector('.lk-dog');
    const sy = root.querySelector('.lk-say'); sy.style.left = jx + 6 + 'px'; sy.style.top = deckY - 168 + 'px';
    me.style.left = jx - 24 + 'px'; me.style.top = deckY - 119 + 'px'; dg.style.left = jx - 80 + 'px'; dg.style.top = deckY - 52 + 'px';
    if (L && L.fish && oldW) L.fish.forEach(f => { f.x = clamp(f.x * W / oldW, minX + 12, W - 22); f.baseY = clamp(f.baseY * H / oldH, waterY + 20, bedY - 6); f.y = f.baseY; });
    if (L && L.hook && oldW) { toIdle(); }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    update(dt); draw();
    root.querySelector('.lk-dog').classList.toggle('alert', L.phase === 'bite');
  }

  /* ---------- open and close ---------- */
  function open() {
    if (root) return;
    save.lake = save.lake || { fish: {}, junk: 0 }; save.lake.fish = save.lake.fish || {};
    awaySince = Date.now();
    Music.stop();
    root = document.createElement('div'); root.id = 'lake';
    root.innerHTML = `<div class="lk-stage"><canvas></canvas>
        <div class="lk-me">${figure(Object.assign({}, J_MINI, { top: '#5c7a4a' }))}</div><div class="lk-dog">${dog()}</div>
        <div class="lk-top"><p class="lk-tally"></p><span class="sp"></span>
          <button class="lk-btn" data-lk="guide">Lake guide</button><button class="lk-btn" data-lk="names" aria-pressed="true">Fish names</button>
          <button class="lk-btn" data-lk="sound" aria-pressed="${!save.mute}">Sound ${save.mute ? 'off' : 'on'}</button>
          <button class="lk-exit" data-lk="exit" aria-label="Exit, back to reality"><b>Exit</b><small>back to reality</small></button></div>
        <p class="lk-msg"></p><p class="lk-say" hidden>And away....</p><div class="lk-card" hidden></div></div>
      <div class="lk-panel"><div class="lk-face"></div><div class="lk-mid"></div><div class="lk-act"></div></div>`;
    document.body.appendChild(root); document.documentElement.style.overflow = 'hidden';
    cv = root.querySelector('canvas'); cx = cv.getContext('2d');
    L = { phase: 'idle', t: 0, bait: 'maggot', fish: [], hook: null, suitor: null, junk: null, fight: null, ripples: [], drops: [], caught: null, rel: null, names: true, reeling: false, msg: '' };
    faceNow = ''; W = H = 0; resize(); stock(); toIdle('Morning. Pick a bait, then tap the water where you want it to sit.'); tally();
    root.addEventListener('click', onClick); root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp); window.addEventListener('resize', resize);
    Pond.start(); last = performance.now(); raf = requestAnimationFrame(frame);
  }
  function close() {
    if (!root) return;
    cancelAnimationFrame(raf); Pond.stop();
    window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); window.removeEventListener('resize', resize);
    root.remove(); root = null; L = null; document.documentElement.style.overflow = '';
    if (restore) { restore(); restore = null; }
    if (typeof G !== 'undefined' && G && G.mode === 'door') { if (!G.res) G.t0 += Date.now() - awaySince; Music.start(); }   // time at the lake doesn't count against the door
  }
  function onUp() { if (L) L.reeling = false; }
  function onDown(e) {
    if (!L) return;
    if (e.target === cv) { const r = cv.getBoundingClientRect(); cast(e.clientX - r.left, e.clientY - r.top); return; }
    const b = e.target.closest('[data-lk]'); if (!b) return;
    if (b.dataset.lk === 'reel') { L.reeling = true; e.preventDefault(); } else if (b.dataset.lk === 'strike') strike();
  }
  function onClick(e) {
    const b = e.target.closest('[data-lk]'); if (!b || !L) return;
    const a = b.dataset.lk, card = root.querySelector('.lk-card');
    if (a === 'exit') close();
    else if (a === 'bait' && L.phase === 'idle') { L.bait = b.dataset.id; panel(); }
    else if (a === 'reelin' && (L.phase === 'wait' || L.phase === 'bite')) { if (L.suitor) { L.suitor.state = 'swim'; L.suitor.cool = 4; } toIdle('Reeled in. Pick a bait and cast again.'); }
    else if (a === 'guide') { if (L.phase !== 'landed') guide(); }   // the catch card has to be dealt with first
    else if (a === 'close') card.hidden = true;
    else if (a === 'release') {
      card.hidden = true;
      if (L.caught) { L.rel = Object.assign({ splashed: false }, L.caught); phase('release'); say(''); root.querySelector('.lk-say').hidden = false; }   // watch it go back
      else toIdle('Binned. Cast again when you like.');
    }
    else if (a === 'names') { L.names = !L.names; b.setAttribute('aria-pressed', L.names); }
    else if (a === 'sound') { save.mute = !save.mute; persist(); b.setAttribute('aria-pressed', !save.mute); b.textContent = 'Sound ' + (save.mute ? 'off' : 'on'); save.mute ? Pond.stop() : Pond.start(); }
  }

  /* ---------- the way in: three taps on her face ---------- */
  let taps = 0, lastTap = 0, dreaming = false;
  document.addEventListener('click', e => {
    const f = e.target.closest && e.target.closest('.jl');
    if (!f || root || dreaming || f.closest('#lake') || document.getElementById('dreamfade')) return;
    const now = Date.now(); taps = now - lastTap < 700 ? taps + 1 : 1; lastTap = now;
    if (taps < 3) return;
    taps = 0; dreaming = true;
    const was = (f.getAttribute('class').match(/j-(\w+)/) || [])[1] || 'neutral', box = f.parentNode;
    f.outerHTML = julia('dream');
    const fade = document.createElement('div'); fade.id = 'dreamfade'; document.body.appendChild(fade);
    Pond.prime();   // audio has to be unlocked inside the tap itself
    setTimeout(() => {
      restore = () => { const d = box.querySelector('.j-dream'); if (d) d.outerHTML = julia(was); };
      open(); fade.classList.add('out'); dreaming = false;
      setTimeout(() => fade.remove(), 900);
    }, 2100);
  });

  document.addEventListener('visibilitychange', () => { if (root) document.hidden ? Pond.stop() : Pond.start(); });

  return { open, close, get isOpen() { return !!root; }, _state: () => L, _strike: strike, _cast: cast };
})();
