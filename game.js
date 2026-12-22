'use strict';
/* Hi-Vis Hero game logic. Content (questions, scenarios, rooms) is in data.js. */

const app = document.getElementById('app');
const KEY = 'hivishero.v1';
const save = { name: '', best: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* storage unavailable */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };

const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtDate = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const signed = n => (n > 0 ? '+' : '') + n;

let G = null;       // current game state
let timer = null;
const stopTimer = () => { clearInterval(timer); timer = null; };

const MODES = [
  { id: 'door', time: '21:00', post: 'Front door', title: "Name's not down", par: 1700, start: startDoor,
    blurb: "Twelve punters, one guest list. Check the list, the ID, the bag and the state of them.",
    verdicts: ["The queue has started letting itself in.", "Solid. The rope respects you.", "Nobody gets past you. Nobody."] },
  { id: 'howl', time: '23:30', post: 'Back office', title: 'Spot the howler', par: 1200, start: startHowl,
    blurb: "Read how a colleague handled it. Tap every mistake. Leave the good bits alone.",
    verdicts: ["You'd have signed that report off, wouldn't you.", "Sharp eyes. A few slipped past.", "Trainer material. Insufferable, but correct."] },
  { id: 'patrol', time: '02:00', post: 'Factory', title: 'Night patrol', par: 1500, start: startPatrol,
    blurb: "Walk the site, deal with what you find, and don't forget your check calls.",
    verdicts: ["Control are sending Brian to find you.", "Site secure, more or less.", "Textbook patrol. The fox salutes you."] },
  { id: 'quiz', time: '04:00', post: 'Gatehouse', title: 'Quick fire', par: 1300, start: startQuiz,
    blurb: "Ten questions against the clock. Faster answers and streaks score more.",
    verdicts: ["Might be worth another look at the handbook.", "You'd pass. Comfortably.", "Did you write the exam?"] },
  { id: 'radio', time: '05:30', post: 'Control room', title: 'Radio check', par: 600, start: startRadio,
    blurb: "Sixty seconds to spell messages in the phonetic alphabet. K is not for Kevin.",
    verdicts: ["Say again, over. All of it.", "Loud and clear, mostly.", "Lima Echo Golf Echo November Delta."] }
];
const RANKS = [[0, 'Trainee torch holder'], [1200, 'Clipboard carrier'], [2800, 'Door supervisor'], [4500, 'Team leader'], [6000, 'Head of security'], [7200, 'Legend of the lanyard']];
const totalBest = () => MODES.reduce((s, m) => s + (save.best[m.id] || 0), 0);
const rankFor = t => RANKS.filter(r => t >= r[0]).pop()[1];

/* ---------- Menu and end screen ---------- */

function menu() {
  stopTimer(); G = null; Music.stop();
  const total = totalBest();
  const next = RANKS.find(r => r[0] > total);
  app.innerHTML = `
    <header class="mast">
      <div class="chev"></div>
      <div class="mast-in">
        <div class="mast-txt"><p class="eyebrow">An unofficial night shift for door supervisors</p>
        <h1>Hi-Vis Hero</h1>
        <p class="lede">Five posts, one long night. Score points for doing it by the book, lose them for doing it like Kev.</p></div>
        <div class="duo">${julia('wink')}${dog()}</div>
      </div>
      <div class="reflect"></div>
    </header>
    <section class="badge">
      <label for="callsign">Name on the badge
        <input id="callsign" maxlength="20" autocomplete="off" placeholder="Your name or call sign" value="${esc(save.name)}">
      </label>
      <div class="stat">Rank <b>${rankFor(total)}</b></div>
      <div class="stat">Total of best scores <b>${total}</b></div>
      <div class="stat">${next ? `Next rank at <b>${next[0]}</b>` : `Top rank <b>Reached</b>`}</div>
    </section>
    <h2>Tonight's rota</h2>
    <ol class="rota">${MODES.map(m => `
      <li><button data-act="play" data-id="${m.id}">
        <span class="time">${m.time}<small>${m.post}</small></span>
        <span class="what"><b>${m.title}</b><span>${m.blurb}</span></span>
        <span class="best">Best <b>${save.best[m.id] || 0}</b></span>
      </button></li>`).join('')}
    </ol>
    <p class="small">For fun and revision only. Law references are for England and Wales and follow the SIA door supervisor course, but this is not official training or legal advice. If your employer's assignment instructions say something different, they win.</p>`;
}

function hud(title, bits, extra) {
  return `<div class="hud"><button class="btn ghost sm" data-act="quit">‹ Rota</button><strong>${title}</strong><span class="sp"></span>${extra || ''}${bits.map(([k, v, cls]) => `<span class="bit">${k}<b id="hud-${k.toLowerCase().replace(/\W/g, '')}" class="${cls || ''}">${v}</b></span>`).join('')}</div>`;
}

function finish(id, score, review, note) {
  stopTimer(); Music.stop();
  score = Math.max(0, Math.round(score));
  const m = MODES.find(x => x.id === id);
  const prev = save.best[id] || 0;
  const before = rankFor(totalBest());
  if (score > prev) { save.best[id] = score; persist(); }
  const after = rankFor(totalBest());
  const r = score / m.par;
  const verdict = r >= 1 ? m.verdicts[2] : r >= 0.5 ? m.verdicts[1] : m.verdicts[0];
  G = null;
  app.innerHTML = `
    <section class="card end">
      <p class="eyebrow">${m.post} · ${m.title} · shift over${save.name ? ', ' + esc(save.name) : ''}</p>
      <div class="end-top"><div class="score">${score}</div><div class="duo ${r >= 0.5 ? 'happy' : ''}">${julia(r >= 1 ? 'wink' : r >= 0.5 ? 'neutral' : 'roll')}${dog()}</div></div>
      <h2>${verdict}</h2>
      ${note ? `<p>${note}</p>` : ''}
      <p class="small">${score > prev ? (prev ? `New personal best. Your old one was ${prev}.` : 'First score on the board for this post.') : `Your best here is ${prev}.`}
      ${after !== before ? ` You've been promoted to <b>${after}</b>.` : ''}</p>
      ${review && review.length ? `<h3>Debrief</h3><ul class="review">${review.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
      <div class="row"><button class="btn" data-act="play" data-id="${id}">Go again</button><button class="btn ghost" data-act="quit">Back to the rota</button></div>
    </section>`;
  window.scrollTo(0, 0);
}

/* ---------- 1. The door ---------- */

const SKIN = ['#f2c9a5', '#e0a878', '#c58a5c', '#9a6440', '#6e452c'];
const HAIR = ['#2a1d14', '#6b3f1d', '#c9952b', '#b5341f', '#8c8f96', '#3d2f6b'];
const TOPS = ['#d1495b', '#2e86ab', '#3caa6b', '#8d5fd3', '#e59f2e', '#56627a'];
const randAv = () => ({ skin: pick(SKIN), hair: pick(HAIR), style: rnd(5), beard: rnd(4) === 0, specs: rnd(4) === 0, top: pick(TOPS) });
function otherAv(a) {
  const pickNot = (arr, v) => pick(arr.filter(x => x !== v));
  return { skin: pickNot(SKIN, a.skin), hair: pickNot(HAIR, a.hair), style: (a.style + 1 + rnd(4)) % 5, beard: !a.beard, specs: !a.specs, top: a.top };
}
function face(p) {
  const h = p.hair;
  const cap = `<path d="M26 45c0-19 10-27 24-27s24 8 24 27c-4-9-12-13-24-13s-20 4-24 13z" fill="${h}"/>`;
  const top = p.style === 0 ? '' : p.style === 3 ? `<path d="M44 32V13q6-7 12 0v19z" fill="${h}"/>`
    : p.style === 4 ? [30, 40, 50, 60, 70].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 22 : 27}" r="9" fill="${h}"/>`).join('') : cap;
  return {
    back: p.style === 2 ? `<path d="M22 86V44c0-18 12-28 28-28s28 10 28 28v42z" fill="${h}"/>` : '',
    front: `<circle cx="50" cy="48" r="24" fill="${p.skin}"/>${top}
    ${p.beard ? `<path d="M28 54q22 34 44 0q-3 22-22 22T28 54z" fill="${h}"/>` : ''}
    <circle cx="41" cy="46" r="2.6" fill="#1b1b1b"/><circle cx="59" cy="46" r="2.6" fill="#1b1b1b"/>
    <path d="M43 59q7 5 14 0" stroke="${p.beard ? '#f4e9dd' : '#1b1b1b'}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    ${p.specs ? `<g fill="none" stroke="#1b1b1b" stroke-width="2.2"><circle cx="41" cy="46" r="7"/><circle cx="59" cy="46" r="7"/><path d="M48 46h4"/></g>` : ''}`
  };
}
function avatar(p, size, idPhoto) {
  const f = face(p);
  return `<svg class="av" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${idPhoto ? 'ID photo' : 'The person in front of you'}">
    <rect width="100" height="100" fill="${idPhoto ? '#b9c6dc' : '#253863'}"/>${f.back}
    <path d="M18 100c0-17 14-23 32-23s32 6 32 23z" fill="${idPhoto ? '#6d7890' : p.top}"/>${f.front}</svg>`;
}
/* Full-body figure for the street scene. vest = the door supervisor in hi-vis, arms folded. */
function figure(p, vest) {
  const f = face(p), top = vest ? '#171b29' : p.top;
  return `<svg viewBox="0 0 60 150" aria-hidden="true">
    <g transform="translate(5 2) scale(.5)">${f.back}</g>
    <rect x="19" y="92" width="9" height="50" rx="4" fill="#1d2233"/><rect x="32" y="92" width="9" height="50" rx="4" fill="#1d2233"/>
    <rect x="15" y="141" width="14" height="7" rx="3" fill="#07080d"/><rect x="31" y="141" width="14" height="7" rx="3" fill="#07080d"/>
    <path d="M12 52q0-12 18-12t18 12v44H12z" fill="${top}"/>
    ${vest ? `<path d="M14 50q0-9 9-10l7 12 7-12q9 1 9 10v44H14z" fill="#ffe11a"/><path d="M14 68h32v5H14zM14 82h32v5H14z" fill="#cdd6e4"/>
      <rect x="6" y="46" width="9" height="22" rx="4.5" fill="${top}"/><rect x="45" y="46" width="9" height="22" rx="4.5" fill="${top}"/>
      <rect x="8" y="58" width="44" height="10" rx="5" fill="${top}"/><circle cx="14" cy="63" r="4.5" fill="${p.skin}"/><circle cx="46" cy="63" r="4.5" fill="${p.skin}"/>`
    : `<rect x="5" y="46" width="9" height="40" rx="4.5" fill="${top}"/><rect x="46" y="46" width="9" height="40" rx="4.5" fill="${top}"/>
      <circle cx="9.5" cy="88" r="4.5" fill="${p.skin}"/><circle cx="50.5" cy="88" r="4.5" fill="${p.skin}"/>`}
    <g transform="translate(5 2) scale(.5)">${f.front}</g></svg>`;
}
/* The door supervisor, drawn large so her face can act. Expressions: neutral, wink, roll (eye roll),
   sceptic (one eyebrow up), shock, grimace. The movement itself is CSS, keyed off the j-<expr> class. */
const J_SKIN = '#f7d5c0', J_HAIR = '#c4763a', J_LIGHT = '#e2a560', J_ROOT = '#8a4f2a', J_LASH = '#5b3a24';
const J_MINI = { skin: J_SKIN, hair: J_HAIR, style: 2, beard: false, specs: false, top: '#171b29' };
function julia(expr) {
  const lip = d => `<path d="${d}" fill="none" stroke="#c0605f" stroke-width="4.5" stroke-linecap="round"/>`;
  const X = {
    neutral: { mouth: lip('M82 137q19 13 38-3') },
    wink: { mouth: lip('M80 135q22 18 42-8') + '<path d="M125 124q4 4 1 9" fill="none" stroke="#e0a590" stroke-width="2.2" stroke-linecap="round"/>', bl: 'translate(0 -4)', br: 'translate(0 3)' },
    roll: { mouth: lip('M84 141q16-4 32 1'), bl: 'translate(0 -6)', br: 'translate(0 -6)', half: true },
    sceptic: { mouth: lip('M86 140q14-5 28 3'), bl: 'translate(0 -8) rotate(-7 78 84)', br: 'translate(0 3) rotate(5 122 84)' },
    shock: { mouth: '<ellipse cx="100" cy="142" rx="8.5" ry="11" fill="#7a2f35" stroke="#c0605f" stroke-width="3"/>', bl: 'translate(0 -9)', br: 'translate(0 -9)', wide: true },
    dream: { mouth: lip('M84 137q16 11 32 0'), bl: 'translate(0 -2)', br: 'translate(0 -2)', zz: true },
    grimace: { mouth: '<path d="M80 134h40q3 8-2 13H82q-5-5-2-13z" fill="#fff" stroke="#c0605f" stroke-width="3" stroke-linejoin="round"/><path d="M90 134v13M100 134v13M110 134v13" stroke="#d9c9c4" stroke-width="1.5"/>', bl: 'rotate(11 78 84)', br: 'rotate(-11 122 84)' }
  }[expr] || {};
  const ry = X.wide ? 11 : 8.5;
  const eye = (cx, side) => `
    <clipPath id="jc${side}"><ellipse cx="${cx}" cy="100" rx="12.5" ry="${ry}"/></clipPath>
    <g clip-path="url(#jc${side})"><ellipse cx="${cx}" cy="100" rx="12.5" ry="${ry}" fill="#fff"/>
      <g class="pupil"><circle cx="${cx}" cy="100.5" r="6.4" fill="#6d9cc6"/><circle cx="${cx}" cy="100.5" r="3" fill="#1c2733"/><circle cx="${cx - 2.2}" cy="98" r="1.6" fill="#fff"/></g>
      ${X.half ? `<rect x="${cx - 14}" y="86" width="28" height="11" fill="${J_SKIN}"/>` : ''}</g>
    <path d="M${cx - 13.5} ${X.half ? 97.5 : 99}q13.5-${X.half ? 3 : X.wide ? 15 : 11} 27 0" fill="none" stroke="${J_LASH}" stroke-width="2.8" stroke-linecap="round"/>
    <g class="lid lid${side}"><ellipse cx="${cx}" cy="99" rx="15" ry="12.5" fill="${J_SKIN}"/><path d="M${cx - 12} 101q12 7 24 0" fill="none" stroke="${J_LASH}" stroke-width="2.8" stroke-linecap="round"/></g>`;
  return `<svg class="jl j-${expr}" viewBox="0 0 200 220" role="img" aria-label="The door supervisor">
    <path d="M34 110C24 38 66 12 106 14c48 0 72 34 64 98 8 36 16 62 6 108H24c-12-36-2-70 10-110z" fill="${J_HAIR}"/>
    <path d="M30 220c2-35 30-48 56-50h28c26 2 54 15 56 50z" fill="#171b29"/>
    <path d="M44 220c2-28 18-42 38-47l16 47zM156 220c-2-28-18-42-38-47l-16 47z" fill="#ffe11a"/>
    <path d="M47 200h44l3 9H45zM153 200h-44l-3 9h49z" fill="#cdd6e4"/>
    <path d="M86 150h28v24q-14 10-28 0z" fill="#eec3ab"/>
    <ellipse cx="100" cy="104" rx="55" ry="59" fill="${J_SKIN}"/>
    <circle cx="68" cy="123" r="11" fill="#f29c96" opacity=".38"/><circle cx="132" cy="123" r="11" fill="#f29c96" opacity=".38"/>
    ${eye(78, 'l')}${eye(122, 'r')}
    <path class="brow" d="M63 86q14-9 28-3" transform="${X.bl || ''}" fill="none" stroke="#a8693a" stroke-width="3.6" stroke-linecap="round"/>
    <path class="brow" d="M109 83q14-6 28 3" transform="${X.br || ''}" fill="none" stroke="#a8693a" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M101 108q-6 13 2 15" fill="none" stroke="#dba58d" stroke-width="2.6" stroke-linecap="round"/>
    ${X.mouth || ''}
    <path d="M112 24C80 22 50 42 44 90c-3 32-1 64-10 100-14-36-12-82-2-112C40 36 78 10 112 16z" fill="${J_HAIR}"/>
    <path d="M112 24c28 0 44 24 46 66 1 32 2 64 12 100 12-38 8-82 0-112-8-38-30-60-58-62z" fill="${J_HAIR}"/>
    <path d="M112 16C92 12 70 24 60 44c16-12 34-18 52-20 16 0 28 8 38 22-6-18-20-30-38-30z" fill="${J_ROOT}" opacity=".75"/>
    <path d="M58 70c-8 30-8 70-16 104M70 44c-12 18-18 40-20 60M160 96c2 30 6 56 10 80M150 60c6 12 8 26 9 40" fill="none" stroke="${J_LIGHT}" stroke-width="3" stroke-linecap="round" opacity=".7"/>
    ${X.zz ? '<g class="zz" fill="#fff" font-family="sans-serif" font-weight="700"><text x="146" y="64" font-size="20">z</text><text x="158" y="44" font-size="26">z</text><text x="170" y="22" font-size="32">Z</text></g>' : ''}
  </svg>`;
}
/* The helper: a German shepherd in a hi-vis harness, sitting, facing the queue. */
function dog() {
  // Ammo is a dark sable: near-black coat, grey-brown ruff, tan chest patch and lower legs, amber eyes.
  const DARK = '#2a2522', BLACK = '#161312', SABLE = '#6b5f51', TAN = '#c48d50';
  return `<svg class="dg" viewBox="0 -4 80 84" role="img" aria-label="Ammo the German shepherd">
    <path class="tail" d="M62 70q15-2 15-20-6 11-17 11z" fill="${BLACK}"/>
    <ellipse cx="52" cy="60" rx="17" ry="15" fill="${DARK}"/>
    <path d="M36 34c14-6 32 6 32 28-8-12-18-16-30-16z" fill="${BLACK}"/>
    <path d="M30 36c-3 16-1 32 3 40h12c3-16 2-30-3-42z" fill="${SABLE}"/>
    <path d="M32 52q6-5 12 0l-1 12q-5 4-10 0z" fill="${TAN}"/>
    <rect x="30" y="54" width="6.5" height="22" rx="3" fill="${TAN}"/><rect x="39" y="54" width="6.5" height="22" rx="3" fill="${TAN}"/>
    <path d="M30 54h6.5v9q-3 3-6.5 0zM39 54h6.5v9q-3 3-6.5 0z" fill="${DARK}"/>
    <path d="M48 76h14q4-1 3-5H51z" fill="${TAN}"/>
    <path d="M29.5 43h15v7h-15z" fill="#ffe11a"/><path d="M29.5 45.5h15v2h-15z" fill="#cdd6e4"/>
    <g class="head"><path d="M30 14L35-2l6 18zM20 15L24 0l8 13z" fill="${BLACK}"/><path d="M33 13l2-8 3 9zM23 13l2-7 4 6z" fill="#b98a72"/>
      <ellipse cx="30" cy="25" rx="13" ry="12" fill="${DARK}"/><path d="M33 30q8 2 9 9-8 1-13-4z" fill="${SABLE}"/>
      <path class="tongue" d="M11 33q1 10 6 1z" fill="#f08aa0"/>
      <path d="M21 19L4 27q-2 6 4 8l17-1z" fill="${BLACK}"/><circle cx="5.5" cy="28" r="2.4" fill="#000"/>
      <circle cx="25" cy="21" r="2.3" fill="#d1902e"/><circle cx="25" cy="21" r="1.1" fill="#120d08"/></g>
  </svg>`;
}
const DOG_HINTS = {
  clean: "Ammo wags his tail and leans in for a fuss. He likes this one.",
  list: "Ammo noses the clipboard and whines. Something about that name.",
  under: "Ammo looks from the date of birth to you and back again. He can count, apparently.",
  noid: "Ammo stares at their empty hand, waiting for some proper ID.",
  badid: "Ammo gives that card a long, disappointed look.",
  photo: "Ammo looks at the ID photo, then the punter, then the photo. Low growl.",
  name: "Ammo's ears go up when they say their name. He's read the ID.",
  drunk: "Ammo sneezes. Twice. That'll be the fumes.",
  item: "Ammo sits bolt upright and barks at the bag.",
  search: "Ammo plants himself in front of the bag and won't budge."
};
const SHADOW = '<svg viewBox="0 0 60 150" aria-hidden="true"><circle cx="30" cy="26" r="12"/><path d="M12 52q0-12 18-12t18 12v44H12z"/><rect x="19" y="92" width="9" height="56" rx="4"/><rect x="32" y="92" width="9" height="56" rx="4"/></svg>';

/* Club music, synthesised with Web Audio and played through a low-pass filter so it sounds like it's coming
   through the door. Music.open() sweeps the filter up for a moment when the door swings open. */
const Music = (() => {
  const CLOSED = 320, STEP = 60 / 124 / 4;
  const BARS = [[43, [67, 70, 74]], [43, [67, 70, 74]], [46, [70, 74, 77]], [41, [65, 69, 72]]];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  let ctx, master, lp, noise, tick = null, next = 0, step = 0;
  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = CLOSED; lp.Q.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    master.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }
  function fade(g, t, peak, dur) { g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); }
  function tone(type, f, t, peak, dur, sweepTo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t + dur * 0.5);
    fade(g, t, peak, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(t, peak, dur, type, f) {
    const s = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; flt.type = type; flt.frequency.value = f;
    fade(g, t, peak, dur); s.connect(flt); flt.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
  }
  function schedule(i, t) {
    const s = i % 16, [root, chord] = BARS[Math.floor(i / 16) % BARS.length];
    if (s % 4 === 0) tone('sine', 170, t, 1, 0.3, 48);                                   // kick
    if (s % 4 === 2 || s === 15) tone('sawtooth', hz(root), t, 0.35, 0.2);               // off-beat bass
    if (s % 4 === 2) hiss(t, 0.18, 0.05, 'highpass', 7000);                              // hi-hat
    if (s === 4 || s === 12) hiss(t, 0.3, 0.14, 'bandpass', 1600);                       // clap
    if (s === 3 || s === 6 || s === 11) chord.forEach(m => tone('sawtooth', hz(m), t, 0.06, 0.16)); // stabs
  }
  function pump() {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.2) { schedule(step++, next); next += STEP; }
  }
  return {
    start() {
      try {
        if (save.mute || (!ctx && !init())) return;
        ctx.resume();
        const t = ctx.currentTime;
        lp.frequency.cancelScheduledValues(t); lp.frequency.setValueAtTime(CLOSED, t);
        master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0.7, t, 0.2);
        if (!tick) { next = t + 0.08; step = 0; tick = setInterval(pump, 50); }
      } catch (e) { /* no audio here: the game works without it */ }
    },
    stop() {
      if (!ctx) return;
      clearInterval(tick); tick = null;
      try { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, 0.12); } catch (e) { /* ignore */ }
    },
    open() {
      if (!ctx || !tick) return;
      try {
        const t = ctx.currentTime;
        lp.frequency.cancelScheduledValues(t); lp.frequency.setValueAtTime(CLOSED, t + 0.2);
        lp.frequency.exponentialRampToValueAtTime(5200, t + 0.55); lp.frequency.setValueAtTime(5200, t + 1.25);
        lp.frequency.exponentialRampToValueAtTime(CLOSED, t + 1.7);
      } catch (e) { /* ignore */ }
    }
  };
})();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) Music.stop(); else if (G && G.mode === 'door' && !document.getElementById('lake')) Music.start();
});

const REASONS = { list: 'Not on the list', noid: 'No acceptable ID', under18: 'Under 18', notTheirs: "ID isn't theirs", drunk: 'Drunk', item: 'Prohibited item', search: 'Refused search' };

function dobFor(today, years, extraDays) {
  const d = new Date(today); d.setFullYear(d.getFullYear() - years); d.setDate(d.getDate() - extraDays); return d;
}
function ageOn(dob, today) {
  let a = today.getFullYear() - dob.getFullYear();
  if (today.getMonth() < dob.getMonth() || (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())) a--;
  return a;
}

function makePunter(type) {
  const av = randAv();
  const name = type === 'list' ? G.out.pop() : G.pool.pop();
  const years = 19 + rnd(38);
  const p = { av, name, looks: Math.max(18, years + rnd(5) - 2), manner: pick(CALM), bag: pick(BAGS), quote: pick(QUOTES.clean),
    id: { type: pick(GOOD_ID), name, dob: dobFor(G.today, years, 1 + rnd(350)), av }, admit: true, reason: null,
    why: "On the list, proper ID, sober, nothing dodgy in the bag. In they go." };
  const refuse = (reason, why, quoteKey) => { p.admit = false; p.reason = reason; p.why = why; p.quote = pick(QUOTES[quoteKey]); };
  switch (type) {
    case 'clean18': {
      const days = 1 + rnd(20);
      p.id.dob = dobFor(G.today, 18, days); p.looks = 18;
      p.why = `Turned 18 ${days} day${days > 1 ? 's' : ''} ago. They look young, you checked, the ID proves it. That's Challenge 25 doing its job.`;
      break; }
    case 'cleanOld':
      p.looks = 58 + rnd(15); p.id = null; p.quote = pick(QUOTES.old);
      p.why = "Challenge 25 is for people who look under 25. Nobody is mistaking this guest for 24, so no ID is needed.";
      break;
    case 'cleanCostume':
      p.manner = pick(COSTUMES); p.quote = pick(QUOTES.costume);
      p.why = "Odd is not a reason to refuse. There's no dress code tonight, and the list, the ID and the bag all check out.";
      break;
    case 'list':
      refuse('list', `${name} is not on tonight's list. Being friends with the DJ's cousin is not a category of guest.`, 'list');
      break;
    case 'under': {
      const y = rnd(4) === 0 ? 16 : 17;
      p.id.dob = dobFor(G.today, y, rnd(300)); p.looks = 17 + rnd(4);
      refuse('under18', `Born ${fmtDate(p.id.dob)}, which makes them ${ageOn(p.id.dob, G.today)}. On the list or not, under 18s don't come in.`, 'under');
      break; }
    case 'noid':
      p.looks = 18 + rnd(5); p.id = null;
      refuse('noid', "They look under 25 and can't prove their age. Challenge 25: no ID, no entry.", 'noid');
      break;
    case 'badid':
      p.looks = 18 + rnd(6); p.id.type = pick(BAD_ID);
      refuse('noid', `A ${p.id.type.toLowerCase()} doesn't count. It has to be a passport, a photocard driving licence or a card with the PASS hologram.`, 'badid');
      break;
    case 'photo':
      p.id.av = otherAv(av);
      refuse('notTheirs', "The photo on that ID is somebody else. Using another person's ID is an offence, and it doesn't get you in.", 'photo');
      break;
    case 'name':
      p.id.name = G.out.pop();
      refuse('notTheirs', `They gave the name ${name}, but the ID says ${p.id.name}. Somebody is borrowing a place on the list.`, 'name');
      break;
    case 'drunk':
      p.manner = pick(DRUNK);
      refuse('drunk', "It's an offence to sell alcohol to someone who is drunk, so they don't come in. Refuse politely, and check they can get home safely.", 'drunk');
      break;
    case 'item': {
      const c = pick(CONTRABAND);
      p.bag = `${p.bag}, and ${c[0]}`;
      refuse('item', c[1], 'item');
      break; }
    case 'search':
      p.bag = null;
      refuse('search', "You have no power to search without consent, so you don't. But searching is a condition of entry: no search, no entry.", 'search');
      break;
  }
  return p;
}

function startDoor() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const firsts = shuffle(FIRST), lasts = shuffle(LAST);
  const names = firsts.map((f, i) => f + ' ' + lasts[i]);
  const list = names.slice(0, 12);
  const probs = shuffle(['list', 'list', 'under', 'noid', 'badid', 'photo', 'name', 'drunk', 'item', 'search']).slice(0, 7);
  G = { mode: 'door', score: 0, strikes: 0, n: 0, total: 12, today,
    list: list.slice().sort((a, b) => a.split(' ')[1].localeCompare(b.split(' ')[1])),
    pool: shuffle(list), out: names.slice(12),
    plan: shuffle(['clean', 'clean', 'clean18', 'cleanOld', 'cleanCostume', ...probs]), stats: { right: 0 }, misses: [],
    biscuits: 3 };
  Music.start();
  nextPunter();
}
function nextPunter() {
  G.p = makePunter(G.plan[G.n]); G.p.type = G.plan[G.n]; G.hint = null; G.dog = ''; G.t0 = Date.now(); G.res = null; G.refusing = false; G.anim = 'arrive'; G.say = null;
  renderDoor();
}
function renderDoor() {
  const p = G.p, r = G.res;
  let actions;
  if (r) {
    actions = `<section class="card fb ${r.cls}"><h2>${r.head}</h2><p>${esc(p.why)}</p><p class="pts">${signed(r.pts)} points${r.speed ? ` (includes ${r.speed} for speed)` : ''}</p>
      <div class="row"><button class="btn" data-act="door-next">${G.n + 1 >= G.total || G.strikes >= 3 ? 'End of shift' : 'Next in the queue'}</button></div></section>`;
  } else if (G.refusing) {
    actions = `<section class="card"><h3>Refuse. On what grounds?</h3><div class="row">${Object.entries(REASONS).map(([k, v]) => `<button class="btn no sm" data-act="door-refuse" data-r="${k}">${v}</button>`).join('')}
      <button class="btn ghost sm" data-act="door-back">Back</button></div></section>`;
  } else {
    actions = `<div class="row"><button class="btn" data-act="door-admit">Let them in</button><button class="btn no" data-act="door-ask">Not tonight</button>
      <button class="btn ghost" data-act="door-hint" ${G.biscuits && !G.hint ? '' : 'disabled'}>Ask Ammo · ${G.biscuits} biscuit${G.biscuits === 1 ? '' : 's'}</button></div>
      ${G.hint ? `<p class="hint">${esc(G.hint)} <span>No speed bonus on this one.</span></p>` : ''}`;
  }
  app.innerHTML = `
    ${hud("Name's not down", [['Punter', `${G.n + 1}/${G.total}`], ['Strikes', `<span class="strikes">${'✕'.repeat(G.strikes) || '–'}</span>`], ['Score', G.score]],
      `<button class="btn ghost sm" data-act="mute" aria-pressed="${!save.mute}">Music ${save.mute ? 'off' : 'on'}</button>`)}
    <div class="scene ${G.anim}">
      <div class="neon" aria-hidden="true">Velvet</div>
      <div class="queue" aria-hidden="true">${SHADOW.repeat(Math.min(4, G.total - G.n - 1))}</div>
      <div class="cdoor" aria-hidden="true"><div class="lights"></div><div class="leaf"></div></div>
      <div class="spill" aria-hidden="true"></div>
      <div class="bouncer">${figure(J_MINI, true)}</div>
      <div class="dog ${G.dog}">${dog()}</div>
      <div class="jcam">${julia(r ? (r.cls === 'good' ? (G.anim === 'in' ? 'wink' : 'roll') : r.cls === 'half' ? 'grimace' : 'shock') : G.refusing ? 'sceptic' : 'neutral')}</div>
      <div class="rope" aria-hidden="true"><i></i><i></i><b></b></div>
      <div class="walker ${p.reason === 'drunk' ? 'drunk' : ''}"><div class="bob">${figure(p.av)}</div></div>
      <p class="bubble">“${esc(G.say || p.quote)}”</p>
    </div>
    ${actions}
    <div class="door">
      <section class="card punter">
        <h3>At the rope</h3>
        <div class="top">${avatar(p.av, 84)}
        <dl><dt>Gives name</dt><dd>${esc(p.name)}</dd><dt>Looks about</dt><dd>${p.looks}</dd><dt>Manner</dt><dd>${esc(p.manner)}</dd>
        <dt>Bag search</dt><dd>${p.bag ? esc(p.bag) : 'Refuses to open the bag'}</dd></dl></div>
      </section>
      ${p.id ? `<section class="card idcard"><h3>${esc(p.id.type)}</h3><div class="top">${avatar(p.id.av, 76, true)}
        <dl><dt>Name</dt><dd>${esc(p.id.name)}</dd><dt>Born</dt><dd>${fmtDate(p.id.dob)}</dd></dl></div></section>`
      : `<section class="card idcard none"><h3>No ID offered</h3><p>Pats pockets. Shrugs.</p></section>`}
      <section class="card list">
        <h3>Guest list · ${fmtDate(G.today)}</h3>
        <ul class="guest">${G.list.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
        <h3>Door policy</h3>
        <ol class="policy"><li>Name on the list.</li><li>Over 18s only. Challenge 25.</li><li>ID means passport, photocard driving licence or PASS card.</li><li>Nobody who is drunk.</li><li>Bag search is a condition of entry.</li><li>No dress code tonight.</li></ol>
      </section>
    </div>`;
  if (G.anim === 'arrive') G.anim = 'idle'; // only walk up once, not on every redraw
}
function doorDecide(admit, reason) {
  const p = G.p;
  const speed = G.hint ? 0 : Math.max(0, Math.round(50 - (Date.now() - G.t0) / 1000 * 2.5));
  let res;
  if (p.admit && admit) res = { cls: 'good', head: pick(['In you go.', 'Good call.', 'Lovely. Have a good night.']), pts: 100 + speed, speed };
  else if (p.admit) res = { cls: 'bad', head: 'You turned away a perfectly good guest.', pts: -75, strike: true };
  else if (admit) res = { cls: 'bad', head: "That one shouldn't have got in.", pts: -100, strike: true };
  else if (reason === p.reason) res = { cls: 'good', head: pick(['Not tonight. Correct.', 'Good spot.', 'Refused, and for the right reason.']), pts: 150 + speed, speed };
  else res = { cls: 'half', head: `Right to refuse, wrong reason. It was: ${REASONS[p.reason].toLowerCase()}.`, pts: 50 };
  G.score += res.pts;
  if (res.strike) G.strikes++;
  if (res.cls === 'good') G.stats.right++; else G.misses.push(`<b>${esc(p.name)}</b>: ${esc(p.why)}`);
  G.res = res; G.refusing = false;
  G.anim = admit ? 'in' : 'out';
  G.dog = res.cls === 'good' ? 'happy' : '';
  G.say = pick(PARTING[(admit ? 'in' : 'out') + (res.cls === 'bad' ? 'Bad' : 'Ok')]);
  if (admit) Music.open();
  renderDoor();
}
function doorNext() {
  G.n++;
  if (G.strikes >= 3) return finish('door', G.score, G.misses, "Three strikes. The manager has sent you home to think about what you've done.");
  if (G.n >= G.total) return finish('door', G.score, G.misses, `${G.stats.right} of ${G.total} called exactly right.`);
  nextPunter();
}

/* ---------- 2. Spot the howler ---------- */

function startHowl() {
  G = { mode: 'howl', score: 0, set: shuffle(HOWLERS).slice(0, 3), i: 0, flags: new Set(), done: false, found: 0, total: 0, misses: [] };
  renderHowl();
}
function renderHowl() {
  const s = G.set[G.i];
  const lines = s.lines.map(([text, why], k) => {
    const on = G.flags.has(k);
    if (!G.done) return `<button class="line" data-act="howl-flag" data-k="${k}" aria-pressed="${on}">${esc(text)}</button>`;
    const cls = why ? (on ? 'found' : 'missed') : (on ? 'false' : '');
    const note = why ? `<small><b>${on ? 'Spotted.' : 'Missed.'}</b> ${esc(why)}</small>` : on ? `<small><b>Nothing wrong with that one.</b> It's what you're meant to do.</small>` : '';
    return `<div class="line ${cls}">${esc(text)}${note}</div>`;
  }).join('');
  app.innerHTML = `
    ${hud('Spot the howler', [['Story', `${G.i + 1}/${G.set.length}`], ['Score', G.score]])}
    <section class="card"><h2>${esc(s.title)}</h2><p>${esc(s.intro)}</p></section>
    <div class="lines">${lines}</div>
    ${G.done ? `<section class="card fb ${G.last.cls}"><h2>${G.last.head}</h2><p class="pts">${signed(G.last.pts)} points</p>
        <div class="row"><button class="btn" data-act="howl-next">${G.i + 1 >= G.set.length ? 'End of shift' : 'Next story'}</button></div></section>`
      : `<div class="row"><button class="btn" data-act="howl-submit">That's all of them</button></div>`}`;
}
function howlSubmit() {
  const s = G.set[G.i];
  let found = 0, falseFlags = 0, bad = 0;
  s.lines.forEach(([text, why], k) => {
    if (why) { bad++; if (G.flags.has(k)) found++; else G.misses.push(`<b>${esc(s.title)}:</b> ${esc(why)}`); }
    else if (G.flags.has(k)) falseFlags++;
  });
  const perfect = found === bad && !falseFlags;
  const pts = found * 100 - falseFlags * 50 + (perfect ? 100 : 0);
  G.score += pts; G.found += found; G.total += bad; G.done = true;
  G.last = { pts, cls: perfect ? 'good' : found >= bad / 2 ? 'half' : 'bad',
    head: perfect ? 'Every one. Clean sweep.' : `${found} of ${bad} mistakes found${falseFlags ? `, and ${falseFlags} false alarm${falseFlags > 1 ? 's' : ''}` : ''}.` };
  renderHowl();
  window.scrollTo(0, 0);
}
function howlNext() {
  G.i++; G.flags = new Set(); G.done = false;
  if (G.i >= G.set.length) return finish('howl', G.score, G.misses, `${G.found} of ${G.total} mistakes spotted.`);
  renderHowl(); window.scrollTo(0, 0);
}

/* ---------- 3. Night patrol ---------- */

const COLS = 4, SHIFT_END = 30 * 60; // 06:00 the next morning, in minutes from midnight
const clockStr = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const adjacent = (a, b) => Math.abs(a % COLS - b % COLS) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS)) === 1;

function startPatrol() {
  const ids = ROOMS.map((r, i) => i).filter(i => ROOMS[i].event);
  G = { mode: 'patrol', score: 0, pos: 0, seen: new Set([0]), clock: 22 * 60, since: 0, due: false,
    ev: new Set(shuffle(ids).slice(0, 7)), cur: null, ans: null, note: ROOMS[0].quiet, right: 0, calls: 0, missed: 0, misses: [],
    log: ["22:00 Control: “Radio check. Check calls every hour, please. Don't make us send Brian.”"] };
  renderPatrol();
}
function plog(msg) { G.log.unshift(`${clockStr(G.clock)} ${msg}`); G.log.length = Math.min(G.log.length, 4); }
function advance(mins) {
  G.clock += mins; G.since += mins;
  if (G.since >= 90) { G.since = 0; G.due = false; G.missed++; G.score -= 60; plog("Control: “You missed your check call. We nearly sent Brian.” (−60)"); }
  else if (G.since >= 60 && !G.due) { G.due = true; plog("Your check call is due."); }
}
function patrolMove(i) {
  if (G.cur && !G.ans) return;
  if (!adjacent(G.pos, i)) return;
  advance(15);
  G.pos = i; G.cur = null; G.ans = null; G.note = ROOMS[i].quiet;
  if (!G.seen.has(i)) {
    G.seen.add(i); G.score += 50;
    if (G.ev.has(i)) G.cur = { opts: shuffle(ROOMS[i].event.opts) };
  }
  if (G.clock >= SHIFT_END) return patrolEnd("06:00. The day shift has arrived and found you still wandering about.");
  if (i === 0 && G.seen.size === ROOMS.length) return patrolEnd();
  renderPatrol();
}
function patrolAnswer(k) {
  if (!G.cur || G.ans) return;
  const [text, pts, fb] = G.cur.opts[k];
  G.ans = { k, pts, fb }; G.score += pts;
  if (pts > 0) G.right++; else G.misses.push(`<b>${ROOMS[G.pos].name}:</b> ${esc(G.cur.opts.find(o => o[1] > 0)[0])}`);
  advance(15);
  renderPatrol();
}
function patrolCall() {
  if (G.due) { G.due = false; G.since = 0; G.calls++; G.score += 40; plog(pick(["Control: “Received. All quiet here too. Brian says hi.” (+40)", "Control: “Check call logged. Stay safe out there.” (+40)", "Control: “Roger. Kettle's on for when you're back.” (+40)"])); }
  else plog(`Control: “You called ${G.since} minutes ago. Are you lonely?”`);
  renderPatrol();
}
function patrolEnd(note) {
  const all = G.seen.size === ROOMS.length;
  let bonus = 0;
  if (!note && all) { bonus = Math.max(0, (SHIFT_END - G.clock) / 15 * 10); G.score += bonus; }
  finish('patrol', G.score, G.misses,
    (note || (all ? `Full patrol done and back by ${clockStr(G.clock)}. Time bonus ${bonus}.` : "You signed off without checking the whole site.")) +
    ` Areas checked: ${G.seen.size}/${ROOMS.length}. Incidents handled well: ${G.right}/${[...G.ev].filter(i => G.seen.has(i)).length}. Check calls made: ${G.calls}, missed: ${G.missed}.`);
}
function renderPatrol() {
  const locked = G.cur && !G.ans;
  const room = ROOMS[G.pos];
  const map = ROOMS.map((r, i) => {
    const here = i === G.pos, seen = G.seen.has(i), can = !locked && adjacent(G.pos, i);
    return `<button class="room ${here ? 'here' : ''} ${seen ? 'seen' : ''} ${can ? 'can' : ''}" data-act="patrol-move" data-i="${i}" ${can ? '' : 'disabled'}>
      ${seen || can ? r.name : '?'}<small>${here ? 'You are here' : seen ? 'Checked' : can ? 'Go' : ''}</small></button>`;
  }).join('');
  let panel;
  if (G.cur) {
    panel = `<section class="card ${G.ans ? 'fb ' + (G.ans.pts > 0 ? 'good' : 'bad') : ''}"><h2>${room.name}</h2><p class="q">${esc(room.event.text)}</p>
      <div class="opts" style="grid-template-columns:1fr">${G.cur.opts.map((o, k) => `<button class="opt ${G.ans ? (o[1] > 0 ? 'right' : G.ans.k === k ? 'wrong' : '') : ''}" data-act="patrol-ans" data-k="${k}" ${G.ans ? 'disabled' : ''}>${esc(o[0])}</button>`).join('')}</div>
      ${G.ans ? `<p>${esc(G.ans.fb)}</p><p class="pts">${signed(G.ans.pts)} points. Now pick the next area on the map.</p>` : ''}</section>`;
  } else {
    panel = `<section class="card"><h2>${room.name}</h2><p>${esc(G.note)}</p>
      <p class="small">${G.seen.size === ROOMS.length ? 'Everything is checked. Head back to the gatehouse to finish.' : 'Tap a dashed area next to you to move. Each move takes 15 minutes. Check every area, then return to the gatehouse.'}</p></section>`;
  }
  app.innerHTML = `
    ${hud('Night patrol', [['Time', clockStr(G.clock)], ['Checked', `${G.seen.size}/${ROOMS.length}`], ['Score', G.score]])}
    <div class="map">${map}</div>
    <div class="row">
      <button class="btn ${G.due ? 'pulse' : 'ghost'}" data-act="patrol-call">${G.due ? 'Check call due. Call control' : 'Radio control'}</button>
      ${G.pos === 0 && G.seen.size < ROOMS.length && G.seen.size > 1 ? `<button class="btn ghost" data-act="patrol-off">Sign off early</button>` : ''}
    </div>
    ${panel}
    <section class="card"><h3>Radio log</h3><ul class="log">${G.log.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>`;
}

/* ---------- 4. Quick fire ---------- */

const Q_SECS = 15;
function startQuiz() {
  G = { mode: 'quiz', score: 0, qs: shuffle(QUIZ).slice(0, 10), i: 0, streak: 0, right: 0, misses: [] };
  quizAsk();
}
function quizAsk() {
  const [q, opts] = G.qs[G.i];
  G.opts = shuffle(opts.map((t, k) => ({ t, ok: k === 0 })));
  G.ans = null; G.left = Q_SECS;
  renderQuiz();
  stopTimer();
  const t0 = Date.now();
  timer = setInterval(() => {
    G.left = Math.max(0, Q_SECS - (Date.now() - t0) / 1000);
    const bar = document.getElementById('qbar');
    if (bar) bar.style.width = (G.left / Q_SECS * 100) + '%';
    if (G.left <= 0) quizAnswer(-1);
  }, 100);
}
function quizAnswer(k) {
  if (G.ans) return;
  stopTimer();
  const [q, opts, why] = G.qs[G.i];
  const ok = k >= 0 && G.opts[k].ok;
  let pts = 0;
  if (ok) { G.streak++; G.right++; pts = 100 + Math.round(G.left) * 5 + (G.streak >= 3 ? 25 : 0); }
  else { G.streak = 0; G.misses.push(`${esc(q)} <b>${esc(opts[0])}.</b> ${esc(why)}`); }
  G.score += pts;
  G.ans = { k, ok, pts, head: ok ? (G.streak >= 3 ? `Correct. ${G.streak} in a row.` : 'Correct.') : k < 0 ? 'Out of time.' : 'Not quite.' };
  renderQuiz();
}
function renderQuiz() {
  const [q, , why] = G.qs[G.i];
  const a = G.ans;
  app.innerHTML = `
    ${hud('Quick fire', [['Question', `${G.i + 1}/${G.qs.length}`], ['Streak', G.streak], ['Score', G.score]])}
    <div class="bar"><i id="qbar" style="width:${a ? 0 : 100}%"></i></div>
    <p class="q">${esc(q)}</p>
    <div class="opts">${G.opts.map((o, k) => `<button class="opt ${a ? (o.ok ? 'right' : a.k === k ? 'wrong' : '') : ''}" data-act="quiz-ans" data-k="${k}" ${a ? 'disabled' : ''}>${esc(o.t)}</button>`).join('')}</div>
    ${a ? `<section class="card fb ${a.ok ? 'good' : 'bad'}"><h2>${a.head}</h2><p>${esc(why)}</p><p class="pts">${signed(a.pts)} points</p>
      <div class="row"><button class="btn" data-act="quiz-next">${G.i + 1 >= G.qs.length ? 'End of shift' : 'Next question'}</button></div></section>` : ''}`;
}
function quizNext() {
  G.i++;
  if (G.i >= G.qs.length) return finish('quiz', G.score, G.misses, `${G.right} of ${G.qs.length} correct.`);
  quizAsk();
}

/* ---------- 5. Radio check ---------- */

function startRadio() {
  G = { mode: 'radio', score: 0, left: 60, queue: shuffle(MESSAGES), sent: 0, letters: 0, wrong: 0, said: 'Control: “Send your message, over.”', misses: new Set() };
  radioMessage();
  stopTimer();
  const end = Date.now() + 60000;
  timer = setInterval(() => {
    G.left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    const el = document.getElementById('hud-time');
    if (el) { el.textContent = G.left; el.className = G.left <= 10 ? 'warn' : ''; }
    if (G.left <= 0) finish('radio', G.score, [...G.misses], `${G.letters} letters sent, ${G.sent} whole message${G.sent === 1 ? '' : 's'}, ${G.wrong} fluffed.`);
  }, 250);
}
function radioMessage() {
  if (!G.queue.length) G.queue = shuffle(MESSAGES);
  G.msg = G.queue.pop(); G.idx = -1;
  radioStep();
}
function radioStep() {
  do { G.idx++; } while (G.idx < G.msg.length && !PHONETIC[G.msg[G.idx]]);
  if (G.idx >= G.msg.length) { G.sent++; G.score += 50; G.said = 'Control: “Message received, out.” (+50)'; return radioMessage(); }
  const right = PHONETIC[G.msg[G.idx]];
  const others = shuffle(Object.values(PHONETIC).filter(w => w !== right)).slice(0, 2).concat(shuffle(FAKE_PHONETIC).slice(0, 1));
  G.opts = shuffle([right, ...others]);
  renderRadio();
}
function radioAnswer(k) {
  const letter = G.msg[G.idx], right = PHONETIC[letter];
  if (G.opts[k] === right) { G.score += 20; G.letters++; G.said = `“${right}.”`; radioStep(); }
  else { G.score -= 10; G.wrong++; G.misses.add(`<b>${letter}</b> is ${right}, not ${esc(G.opts[k])}.`); G.said = `Control: “Say again? ${esc(G.opts[k])}?” (−10)`; renderRadio(); }
}
function renderRadio() {
  const msg = [...G.msg].map((c, i) => c === ' ' ? ' ' : `<span class="${i < G.idx ? 'done' : i === G.idx ? 'now' : 'todo'}">${c}</span>`).join('');
  app.innerHTML = `
    ${hud('Radio check', [['Time', G.left, G.left <= 10 ? 'warn' : ''], ['Score', G.score]])}
    <p class="small">Spell the message to control, one letter at a time. Numbers are said as numbers, so skip them.</p>
    <div class="msg" aria-label="Message to send">${msg}</div>
    <p class="said">${G.said}</p>
    <div class="opts">${G.opts.map((o, k) => `<button class="opt" data-act="radio-ans" data-k="${k}">${esc(o)}</button>`).join('')}</div>`;
}

/* ---------- Wiring ---------- */

const ACTIONS = {
  play: d => { const m = MODES.find(x => x.id === d.id); window.scrollTo(0, 0); m.start(); },
  quit: () => { menu(); window.scrollTo(0, 0); },
  'door-admit': () => doorDecide(true),
  'door-ask': () => { G.refusing = true; renderDoor(); },
  'door-back': () => { G.refusing = false; renderDoor(); },
  'door-refuse': d => doorDecide(false, d.r),
  'door-next': doorNext,
  'door-hint': () => { if (!G.biscuits || G.hint || G.res) return; G.biscuits--; G.hint = DOG_HINTS[G.p.type] || DOG_HINTS.clean; G.dog = G.p.admit ? 'happy' : 'alert'; renderDoor(); },
  mute: () => { save.mute = !save.mute; persist(); save.mute ? Music.stop() : Music.start(); renderDoor(); },
  'howl-flag': d => { const k = +d.k; G.flags.has(k) ? G.flags.delete(k) : G.flags.add(k); renderHowl(); },
  'howl-submit': howlSubmit,
  'howl-next': howlNext,
  'patrol-move': d => patrolMove(+d.i),
  'patrol-ans': d => patrolAnswer(+d.k),
  'patrol-call': patrolCall,
  'patrol-off': () => patrolEnd(),
  'quiz-ans': d => quizAnswer(+d.k),
  'quiz-next': quizNext,
  'radio-ans': d => radioAnswer(+d.k)
};
app.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const fn = ACTIONS[b.dataset.act];
  if (fn) fn(b.dataset);
});
app.addEventListener('input', e => {
  if (e.target.id === 'callsign') { save.name = e.target.value.trim(); persist(); }
});

menu();

/* Offline support when installed to the home screen. Fails quietly where service workers aren't allowed. */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
