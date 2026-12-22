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
  const h = p.hair, brow = p.style === 0 ? '#4a3a30' : h;
  const cap = `<path d="M26 45c0-19 10-27 24-27s24 8 24 27c-4-9-12-13-24-13s-20 4-24 13z" fill="${h}"/><path d="M33 30q8-8 20-8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".18"/>`;
  const top = p.style === 0 ? '' : p.style === 3 ? `<path d="M44 32V13q6-7 12 0v19z" fill="${h}"/>`
    : p.style === 4 ? [30, 40, 50, 60, 70].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 22 : 27}" r="9" fill="${h}"/>`).join('') : cap;
  return {
    back: p.style === 2 ? `<path d="M22 88V44c0-18 12-28 28-28s28 10 28 28v44q-6 6-12 0V50H34v38q-6 6-12 0z" fill="${h}"/>` : '',
    front: `<circle cx="26.5" cy="50" r="5" fill="${p.skin}"/><circle cx="73.5" cy="50" r="5" fill="${p.skin}"/>
    <circle cx="50" cy="48" r="24" fill="${p.skin}"/><path d="M27 54q23 30 46 0-3 18-23 18T27 54z" fill="#000" opacity=".07"/>
    <circle cx="36" cy="56" r="5" fill="#e8615a" opacity=".22"/><circle cx="64" cy="56" r="5" fill="#e8615a" opacity=".22"/>${top}
    ${p.beard ? `<path d="M28 54q22 34 44 0q-3 22-22 22T28 54z" fill="${h}"/>` : ''}
    <circle cx="41" cy="46" r="4.3" fill="#fff"/><circle cx="59" cy="46" r="4.3" fill="#fff"/>
    <circle cx="41.6" cy="46.4" r="2.5" fill="#1b1b1b"/><circle cx="59.6" cy="46.4" r="2.5" fill="#1b1b1b"/>
    <path d="M35 39q6-3.5 11-.5M54 38.5q5-3 11 .5" fill="none" stroke="${brow}" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M50 49q-2 5 1 6" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" opacity=".25"/>
    <path d="M43 59q7 5 14 0" stroke="${p.beard ? '#f4e9dd' : '#1b1b1b'}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    ${p.specs ? `<g fill="#fff" fill-opacity=".15" stroke="#1b1b1b" stroke-width="2.2"><circle cx="41" cy="46" r="7.5"/><circle cx="59" cy="46" r="7.5"/><path d="M48.5 46h3"/></g>` : ''}`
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
  const f = face(p), top = vest ? '#171b29' : p.top, legs = p.legs || '#232a3d';
  return `<svg viewBox="0 0 60 150" aria-hidden="true">
    <ellipse cx="30" cy="147" rx="21" ry="3" fill="#000" opacity=".28"/>
    <g transform="translate(5 2) scale(.5)">${f.back}</g>
    <path d="M18.5 90h11l-1 52h-8.5zM30.5 90h11l-1.5 52H31.5z" fill="${legs}"/><path d="M36 90h5.5l-1.5 52h-3z" fill="#000" opacity=".18"/>
    <path d="M16 141h13.5q2 5-.5 7H15.5q-2-4 .5-7zM31 141h13q3 3 1.5 7H31.5q-2-4-.5-7z" fill="#0b0d14"/><path d="M15.5 147.5h14M31.5 147.5h14" stroke="#8d96ad" stroke-width="1" opacity=".6"/>
    <rect x="26" y="33" width="8" height="10" fill="${p.skin}"/><rect x="26" y="33" width="8" height="5" fill="#000" opacity=".14"/>
    <path d="M12.5 53q0-12 17.5-13 17.5 1 17.5 13l-2 41h-31z" fill="${top}"/><path d="M30 40q17.5 1 17.5 13l-2 41H34z" fill="#000" opacity=".13"/>
    ${vest ? `<path d="M14.5 51q0-9 8.5-10.5l7 12.5 7-12.5q8.5 1.5 8.5 10.5l-1.5 43h-28z" fill="#ffe11a"/><path d="M30 53l7-12.5q8.5 1.5 8.5 10.5l-1.5 43H33z" fill="#b89a00" opacity=".25"/>
      <path d="M14.7 68h30.6v5H14.9zM15.2 82h29.6v5H15.4z" fill="#cdd6e4"/><path d="M14.7 68h30.6v1.5H14.7zM15.2 82h29.6v1.5H15.2z" fill="#fff" opacity=".7"/>
      <rect x="5.5" y="45" width="9.5" height="23" rx="4.7" fill="${top}"/><rect x="45" y="45" width="9.5" height="23" rx="4.7" fill="${top}"/>
      <rect x="8" y="57.5" width="44" height="10.5" rx="5.2" fill="${top}"/><path d="M12 62.5h36" stroke="#000" stroke-width="1" opacity=".35"/>
      <circle cx="13.5" cy="62.5" r="4.6" fill="${p.skin}"/><circle cx="46.5" cy="62.5" r="4.6" fill="${p.skin}"/>`
    : `<path d="M24 41l6 7 6-7" fill="none" stroke="#000" stroke-width="1.2" opacity=".3"/>
      <rect x="4.5" y="45" width="9.5" height="42" rx="4.7" fill="${top}"/><rect x="46" y="45" width="9.5" height="42" rx="4.7" fill="${top}"/><rect x="46" y="45" width="9.5" height="42" rx="4.7" fill="#000" opacity=".13"/>
      <circle cx="9.2" cy="89" r="4.7" fill="${p.skin}"/><circle cx="50.8" cy="89" r="4.7" fill="${p.skin}"/>`}
    <g transform="translate(5 2) scale(.5)">${f.front}</g></svg>`;
}
/* The door supervisor, drawn large so her face can act. Expressions: neutral, wink, roll (eye roll),
   sceptic (one eyebrow up), shock, grimace, dream. The movement itself is CSS, keyed off the j-<expr> class. */
const J_SKIN = '#f8d9c6', J_SKIN2 = '#ecbfa5', J_HAIR = '#2b1c15', J_HAIR2 = '#412c21', J_SHINE = '#8a6249', J_LASH = '#1f1410', J_LIP = '#c4666b', J_LIP2 = '#de8d8f';
const J_MINI = { skin: J_SKIN, hair: J_HAIR, style: 2, beard: false, specs: false, top: '#171b29' };
let J_UID = 0;
function julia(expr) {
  const u = ++J_UID;
  const lips = (up, low, line, extra) => `<path d="${low}" fill="${J_LIP2}"/><path d="${up}" fill="${J_LIP}"/><path d="${line}" fill="none" stroke="#8a3d47" stroke-width="1.6" stroke-linecap="round"/>${extra || ''}`;
  const smile = lips('M79 136C86 131 94 130 100 133 106 130 114 129 121 133 112 139 90 141 79 136z', 'M82 137.5C92 142 110 141 118 135.5 113 146 91 147.5 82 137.5z', 'M78 135.5C90 141 111 140 122 132.5',
    '<path d="M94 143.5q6 2 11-.5" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".4"/>');
  const X = {
    neutral: { mouth: smile },
    dream: { mouth: smile, bl: 'translate(0 -2)', br: 'translate(0 -2)', zz: true },
    wink: { mouth: lips('M78 137C86 131 94 131 100 134 107 130 116 126 124 127 116 138 92 144 78 137z', 'M80 138.5C94 145 114 140 122 130 120 149 92 155 80 138.5z', 'M77 136.5C92 144 114 139 125 126',
      '<path d="M128 122q4 5 0 11" fill="none" stroke="#d49f86" stroke-width="2" stroke-linecap="round"/><path d="M92 147q9 3 17-3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>'), bl: 'translate(0 -4)', br: 'translate(0 3)' },
    roll: { mouth: lips('M84 139C92 136 108 136 116 139 108 141 92 141 84 139z', 'M86 140.5C94 143 106 143 114 140.5 108 147 92 147 86 140.5z', 'M81 141C90 139 110 139 119 141'), bl: 'translate(0 -6)', br: 'translate(0 -6)', half: true },
    sceptic: { mouth: `<g transform="translate(4 0) rotate(-7 100 140)">${lips('M88 138C94 134 104 134 112 137 106 141 94 141 88 138z', 'M89 139.5C96 142 104 142 111 138.5 108 147 94 147 89 139.5z', 'M86 139C94 141 106 140 114 136')}</g>`, bl: 'translate(0 -8) rotate(-7 78 84)', br: 'translate(0 3) rotate(5 122 84)' },
    shock: { mouth: `<ellipse cx="100" cy="142" rx="10.5" ry="13.5" fill="${J_LIP}"/><ellipse cx="100" cy="142" rx="6.8" ry="9.8" fill="#541c27"/><ellipse cx="100" cy="148" rx="4.5" ry="3.2" fill="#d9777c"/><path d="M95 134.5q5-2 10 0v2.5q-5-1.5-10 0z" fill="#fff"/>`, bl: 'translate(0 -9)', br: 'translate(0 -9)', wide: true },
    grimace: { mouth: `<path d="M79 133h42q4 9-2 15H81q-6-6-2-15z" fill="${J_LIP}"/><path d="M83 136h34q2 5-1.5 9H84.5q-3.5-4-1.5-9z" fill="#fff"/><path d="M83 140.5h34M91.5 136v9M100 136v9M108.5 136v9" stroke="#cdbfc0" stroke-width="1.2"/>`, bl: 'rotate(11 78 84)', br: 'rotate(-11 122 84)' }
  }[expr] || {};
  const ry = X.wide ? 11.5 : 8.8;
  const eye = (cx, sd) => {
    const s = sd === 'l' ? -1 : 1, o = cx + s * 14, i = cx - s * 13, ly = X.half ? 97.5 : 100.5, lift = X.half ? 2.5 : ry * 1.45;
    return `<g clip-path="url(#jc${sd}${u})"><ellipse cx="${cx}" cy="100" rx="13" ry="${ry}" fill="#fdfcfb"/><ellipse cx="${cx}" cy="${96 - ry * .3}" rx="14" ry="5" fill="#b9a9a0" opacity=".3"/>
      <g class="pupil"><circle cx="${cx}" cy="100.5" r="7" fill="url(#ji${u})" stroke="#345873" stroke-width="1"/><circle cx="${cx}" cy="100.5" r="3.1" fill="#141c24"/>
        <circle cx="${cx - 2.4}" cy="97.9" r="1.9" fill="#fff"/><circle cx="${cx + 2.4}" cy="102.8" r=".9" fill="#fff" opacity=".8"/></g>
      ${X.half ? `<rect x="${cx - 15}" y="85" width="30" height="12.5" fill="${J_SKIN}"/>` : ''}</g>
    <path d="M${i + s * 2} ${92.5 - (X.wide ? 3 : 0)}Q${cx} ${99 - ry * 2.05} ${o} ${94 - (X.wide ? 3 : 0)}" fill="none" stroke="#dba58f" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M${i} ${ly}Q${cx} ${ly - lift * 1.15} ${o} ${ly - 1.5}" fill="none" stroke="${J_LASH}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M${o} ${ly - 1.5}l${s * 4.5}-3.5M${o - s * 3} ${ly - 3.8}l${s * 3.5}-4.2" fill="none" stroke="${J_LASH}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M${i + s * 3} 105.5Q${cx} ${100 + ry * 1.2} ${o - s} 103" fill="none" stroke="#9a7868" stroke-width="1" stroke-linecap="round" opacity=".7"/>
    <g class="lid lid${sd}"><ellipse cx="${cx}" cy="99" rx="16" ry="13" fill="${J_SKIN}"/><path d="M${cx - 13} 100Q${cx} 108.5 ${cx + 13} 100" fill="none" stroke="${J_LASH}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M${o - s} 101.5l${s * 4} 3M${o - s * 5} 104l${s * 3} 3.5" fill="none" stroke="${J_LASH}" stroke-width="1.7" stroke-linecap="round"/></g>`;
  };
  const front = `<path d="M118 22C84 18 52 40 44 86c-4 26-2 64-14 106C22 160 20 110 28 78 36 34 78 6 118 14z"/><path d="M118 22c24 2 38 24 40 62 2 28 2 66 14 108 8-34 8-82 0-114-8-42-26-64-54-64z"/>`;
  return `<svg class="jl j-${expr}" viewBox="0 0 200 220" role="img" aria-label="The door supervisor">
    <defs><radialGradient id="js${u}" cx=".5" cy=".46" r=".6"><stop offset=".62" stop-color="${J_SKIN}"/><stop offset="1" stop-color="${J_SKIN2}"/></radialGradient>
      <linearGradient id="jh${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d291e"/><stop offset=".55" stop-color="${J_HAIR}"/><stop offset="1" stop-color="#1a110c"/></linearGradient>
      <linearGradient id="jv${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff25a"/><stop offset="1" stop-color="#eec800"/></linearGradient>
      <linearGradient id="jb${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#aab4c4"/><stop offset=".5" stop-color="#f4f7fb"/><stop offset="1" stop-color="#aab4c4"/></linearGradient>
      <radialGradient id="ji${u}"><stop offset=".3" stop-color="#b3d3ea"/><stop offset="1" stop-color="#4a7aa3"/></radialGradient>
      <clipPath id="jcl${u}"><ellipse cx="78" cy="100" rx="13" ry="${ry}"/></clipPath><clipPath id="jcr${u}"><ellipse cx="122" cy="100" rx="13" ry="${ry}"/></clipPath></defs>
    <path d="M30 120C16 60 52 8 104 10c56 0 82 48 68 112 10 28 18 54 8 98H20c-10-44-2-72 10-100z" fill="url(#jh${u})"/>
    <path d="M20 220c-12-24-4-44 6-56-4 22 4 40 18 56zM180 220c12-24 4-44-6-56 4 22-4 40-18 56z" fill="${J_HAIR2}"/>
    <path d="M28 220c2-36 30-49 58-51h28c28 2 56 15 58 51z" fill="#171b29"/><path d="M86 169l14 16 14-16 8 3-22 30-22-30z" fill="#232a3d"/>
    <path d="M42 220c2-29 18-43 39-48l17 48zM158 220c-2-29-18-43-39-48l-17 48z" fill="url(#jv${u})"/>
    <path d="M45 198h46l3 10H43zM155 198h-46l-3 10h51z" fill="url(#jb${u})"/>
    <path d="M90 176q-2 18 26 30M110 176q4 10 10 16" fill="none" stroke="#2f6fb5" stroke-width="2.5"/><rect x="113" y="192" width="19" height="25" rx="2.5" fill="#fff" stroke="#2f6fb5" stroke-width="1.5"/><rect x="113" y="192" width="19" height="7" rx="2" fill="#2f6fb5"/><rect x="116.5" y="202" width="7" height="8" fill="#d9c0b0"/><path d="M126 203h4M126 207h4M116.5 213h13" stroke="#8a93a6" stroke-width="1.2"/>
    <path d="M84 148h32v28q-16 13-32 0z" fill="${J_SKIN2}"/><path d="M84 152q16 16 32 0v8q-16 13-32 0z" fill="#b98469" opacity=".5"/>
    <path d="M45 98C45 60 70 42 100 42s55 18 55 56c0 36-20 64-55 68-35-4-55-32-55-68z" fill="url(#js${u})"/>
    <ellipse cx="66" cy="124" rx="13" ry="10" fill="#f08f8a" opacity=".3"/><ellipse cx="134" cy="124" rx="13" ry="10" fill="#f08f8a" opacity=".3"/>
    <g transform="translate(2 7)" fill="#b07a5e" opacity=".28">${front}</g>
    ${eye(78, 'l')}${eye(122, 'r')}
    <path class="brow" d="M62 87.5C70 79 82 77 93 81.5 83 81 72 82.5 63.5 90z" transform="${X.bl || ''}" fill="#3a271d"/>
    <path class="brow" d="M138 87.5C130 79 118 77 107 81.5 117 81 128 82.5 136.5 90z" transform="${X.br || ''}" fill="#3a271d"/>
    <path d="M103 103c-2 10-7 16-4 20 2 3 7 3 10 0" fill="none" stroke="#d39c83" stroke-width="2.4" stroke-linecap="round"/><path d="M100.5 107v9" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".4"/>
    ${X.mouth || ''}
    <g fill="url(#jh${u})">${front}</g>
    <path d="M118 22c-18 4-40 14-58 40 6-18 26-38 58-48z" fill="${J_HAIR2}"/>
    <path d="M74 34c12-10 26-14 42-14M56 72c-8 30-8 72-18 108M68 46c-12 18-18 40-20 62M162 96c2 32 4 62 10 88M152 58c6 12 8 26 9 42M134 26c10 6 16 16 20 28" fill="none" stroke="${J_SHINE}" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>
    <path d="M40 150c-4 14-6 28-12 40M170 150c2 14 4 26 8 38" fill="none" stroke="#150d09" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>
    ${X.zz ? '<g class="zz" fill="#fff" font-family="sans-serif" font-weight="700"><text x="146" y="64" font-size="20">z</text><text x="158" y="44" font-size="26">z</text><text x="170" y="22" font-size="32">Z</text></g>' : ''}
  </svg>`;
}
/* The helper: Ammo, a dark sable German shepherd in a hi-vis harness, sitting, facing the queue.
   Near-black coat, grey-brown ruff, tan chest patch and lower legs, amber eyes. */
function dog() {
  const DARK = '#2b2623', BLACK = '#141110', SABLE = '#6e6153', TAN = '#c48d50', TAN2 = '#a87840';
  return `<svg class="dg" viewBox="0 -10 120 124" role="img" aria-label="Ammo the German shepherd">
    <ellipse cx="64" cy="111.5" rx="40" ry="3.5" fill="#000" opacity=".25"/>
    <path class="tail" d="M90 106c18 2 28-10 24-28-3 12-12 20-26 20z" fill="${BLACK}"/>
    <path d="M52 44c20-2 42 14 45 40 2 14-3 24-11 26H58C56 90 50 68 52 44z" fill="${DARK}"/>
    <path d="M56 45c18 0 36 14 40 36-11-16-25-23-40-23z" fill="${BLACK}"/>
    <ellipse cx="79" cy="92" rx="15.5" ry="17" fill="#3a332e"/><path d="M68 80q12-8 22 2" fill="none" stroke="${BLACK}" stroke-width="2" stroke-linecap="round" opacity=".6"/>
    <path d="M68 110h23q5-1 3-6.5H73q-5 1-5 6.5z" fill="${TAN}"/><path d="M80 110v-4M86 110v-4" stroke="#7a5630" stroke-width="1.2" stroke-linecap="round"/>
    <rect x="52" y="74" width="8.5" height="34" rx="4" fill="${TAN2}"/><ellipse cx="54.5" cy="108.5" rx="7.5" ry="3.6" fill="${TAN2}"/>
    <path d="M40 42c-4 18-2 42 4 66h17c4-22 2-46-5-68z" fill="${SABLE}"/>
    <path d="M38 46l-6 8 7-1-6 9 7-1-5 9 8-3z" fill="${SABLE}"/><path d="M44 50q-3 10-2 20M50 48q-2 10-1 18" fill="none" stroke="#4d4339" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M44 72q8-6 15 0l-1 17q-7 5-13 0z" fill="${TAN}"/>
    <rect x="42" y="76" width="9.5" height="33" rx="4.5" fill="${TAN}"/><ellipse cx="44.5" cy="109" rx="8.5" ry="4" fill="${TAN}"/>
    <path d="M42 80q4.7 3 9.5 0v-5h-9.5z" fill="${SABLE}"/><path d="M40 109.5v-3M45 110v-3.5M49.5 109.5v-3" stroke="#7a5630" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M60.5 56c10-5 19-4 26 2l-1 6c-7-5-15-6-24-2z" fill="#d9bb00"/><path d="M38.5 58l22-3 1.5 11-22 3z" fill="#ffe11a"/><path d="M39 61.5l22-3 .500 3.5-22 3z" fill="#e9edf3"/>
    <g class="head"><path d="M45 16L47-7l11 22z" fill="${BLACK}"/><path d="M51 20L59-9l9 33z" fill="${BLACK}"/><path d="M55 18l4-17 5 20z" fill="#b98a72"/><path d="M57 18l2-9 3 11z" fill="#8f6552"/>
      <path d="M36 14c13-4 25 5 25 19 0 10-8 16-18 16-6 0-10-2-14-4l-16-2c-7-1-9-7-5-10l19-9c2-6 5-9 9-10z" fill="${DARK}"/>
      <path d="M45 35c8 0 11 6 9 12-6 2-11 0-14-4z" fill="${SABLE}"/>
      <path d="M14 42l16 2.5c0 5-4 8-8 7l-8-4.5z" fill="#1c1513"/><path class="tongue" d="M15.5 43.5c0 9 5 13 8 7l1-6z" fill="#f08aa0"/><path d="M19 46v5" stroke="#d96a84" stroke-width="1"/>
      <path d="M28 25L8 34c-4 3-2 8 4 9l18 2c4-6 4-14-2-20z" fill="${BLACK}"/><path d="M9 40l19 3" stroke="#000" stroke-width="1.2" stroke-linecap="round"/>
      <ellipse cx="7.5" cy="35" rx="3.4" ry="3" fill="#000"/><ellipse cx="6.8" cy="34" rx="1.2" ry=".8" fill="#fff" opacity=".5"/>
      <path d="M33 27.5q4-3.5 8.5 0-4.5 3.5-8.5 0z" fill="#d6952f"/><circle cx="37.2" cy="27.5" r="1.6" fill="#120d08"/><circle cx="36.6" cy="26.9" r=".6" fill="#fff"/>
      <path d="M32 24.5q5-4.5 11-1.5" fill="none" stroke="${BLACK}" stroke-width="1.8" stroke-linecap="round"/></g>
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
