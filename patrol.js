'use strict';
/* Night patrol: a first-person, step-by-step walk round a site that is built fresh every game.
   The site is a grid of tiles. generate() carves it, locks parts of it behind coloured doors and hides the keys
   where you can always reach them. Sites and incidents are in data.js (SITES, INCIDENTS).
   Uses G, app, hud(), finish(), shuffle(), pick(), rnd(), esc() and signed() from game.js. */

const Patrol = (() => {
  const CW = 6, CH = 5, GW = CW * 2 + 1, GH = CH * 2 + 1;      // cells across and down, and the tile grid they make
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], COMPASS = ['north', 'east', 'south', 'west'];
  const START_MIN = 22 * 60, END_MIN = 30 * 60, STEP_MIN = 1, INCIDENT_MIN = 10;
  const N_TAGS = 6, N_INCIDENTS = 7, DRAIN = 0.45, RANGE = 7.5, DEAD_RANGE = 2.3;
  const KEYS = [['Red', [229, 72, 77]], ['Blue', [59, 158, 255]], ['Green', [63, 207, 142]]];
  /* The graveyard shift (fun mode): who is haunting the place, and what you can throw at them.
     pace is seconds per tile. Ghosts and Steve drift through shut doors; shadows only move when you aren't looking. */
  const SPOOKS = { ghost: { hp: 1, pace: 1.5, pts: 100 }, shadow: { hp: 1, pace: 0.9, pts: 125 }, zombie: { hp: 2, pace: 2.6, pts: 150 }, steve: { hp: 4, pace: 1.25, pts: 500 } };
  const THROWABLES = { mug: 'mug', stapler: 'stapler', clipboard: 'clipboard', cone: 'traffic cone', hat: 'hard hat', file: 'lever arch file' };
  const MAX_NERVE = 5, HAND_MAX = 8, FUN_RANGE = 6;
  const spook = (kind, x, y) => ({ type: 'spook', kind, hp: SPOOKS[kind].hp, x, y, tx: x, ty: y, px: x + .5, py: y + .5, moving: false, wake: false, adj: false, cd: 0, hit: 0, gone: 0, ph: Math.random() * 7 });
  const K = (x, y) => y * GW + x;
  const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const clockStr = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- building a site ---------- */

  function generate(site, fun) {
    const N = CW * CH, cx = c => c % CW, cy = c => Math.floor(c / CW);
    const grid = Array.from({ length: GH }, () => new Uint8Array(GW).fill(1));
    const tile = c => [cx(c) * 2 + 1, cy(c) * 2 + 1];
    const link = (a, b) => [cx(a) + cx(b) + 1, cy(a) + cy(b) + 1];     // the tile between two neighbouring cells
    const near = c => [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => [cx(c) + dx, cy(c) + dy])
      .filter(([x, y]) => x >= 0 && y >= 0 && x < CW && y < CH).map(([x, y]) => y * CW + x);

    // 1. A spanning tree of corridors, grown from the start cell.
    const parent = new Int16Array(N).fill(-1), seen = new Uint8Array(N), order = [0], active = [0];
    seen[0] = 1;
    while (active.length) {
      const i = Math.random() < 0.7 ? active.length - 1 : rnd(active.length), c = active[i];
      const free = near(c).filter(n => !seen[n]);
      if (!free.length) { active.splice(i, 1); continue; }
      const n = pick(free); seen[n] = 1; parent[n] = c; order.push(n); active.push(n);
    }
    order.forEach(c => { const [x, y] = tile(c); grid[y][x] = 0; if (c) { const [lx, ly] = link(c, parent[c]); grid[ly][lx] = 0; } });

    // 2. Locked doors go on tree branches, so everything beyond one is a zone you need its key for.
    const size = new Int16Array(N).fill(1);
    for (let i = order.length - 1; i > 0; i--) size[parent[order[i]]] += size[order[i]];
    const doorCells = shuffle(order.filter(c => c && size[c] >= 3 && size[c] <= 11)).slice(0, KEYS.length);
    const zone = new Int8Array(N);
    order.forEach(c => { const d = doorCells.indexOf(c); zone[c] = d >= 0 ? d + 1 : c ? zone[parent[c]] : 0; });

    // 3. Extra links and a few open rooms, only ever inside one zone, so no door can be walked round.
    for (let c = 0; c < N; c++) for (const n of [c + 1, c + CW]) {
      if (n >= N || (n === c + 1 && cx(c) === CW - 1)) continue;
      if (zone[c] === zone[n] && parent[c] !== n && parent[n] !== c && Math.random() < 0.16) { const [x, y] = link(c, n); grid[y][x] = 0; }
    }
    const inRoom = new Int8Array(N).fill(-1), rooms = [];
    for (const c of shuffle(order)) {
      if (cx(c) === CW - 1 || cy(c) === CH - 1 || rooms.length >= 3) continue;
      const q = [c, c + 1, c + CW, c + CW + 1];
      if (q.some(k => !k || inRoom[k] >= 0 || zone[k] !== zone[c]) || Math.random() > 0.4) continue;
      q.forEach(k => { inRoom[k] = rooms.length; }); rooms.push(q);
      const [x, y] = tile(c); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) grid[y + j][x + i] = 0;
    }

    // 4. Doors: the locked ones, plus a few that are only shut.
    const doors = new Map();
    const addDoor = (c, key) => { const [x, y] = link(c, parent[c]), ew = cy(c) === cy(parent[c]);
      if (ew ? !(grid[y - 1][x] && grid[y + 1][x]) : !(grid[y][x - 1] && grid[y][x + 1])) return false;   // needs a wall either side
      doors.set(K(x, y), { type: 'door', x, y, ew, key, open: false }); return true; };
    for (let i = 0; i < doorCells.length; i++) if (!addDoor(doorCells[i], i)) return null;
    let plain = 0;
    for (const c of shuffle(order)) { if (plain >= 3) break; if (c && !doorCells.includes(c) && addDoor(c, null)) plain++; }

    // 5. What goes where. Each of these takes a cell to itself.
    const exits = c => { const [x, y] = tile(c); return [0, 1, 2, 3].filter(d => !grid[y + DY[d]][x + DX[d]]); };
    const walls = c => { const [x, y] = tile(c); return [0, 1, 2, 3].filter(d => grid[y + DY[d]][x + DX[d]]); };
    const used = new Set([0]);
    const take = (ok, preferDeadEnd) => {
      let cells = order.filter(c => !used.has(c) && ok(c));
      const ends = cells.filter(c => exits(c).length === 1);
      if (preferDeadEnd && ends.length && Math.random() < 0.75) cells = ends;
      if (!cells.length) return -1;
      const c = pick(cells); used.add(c); return c;
    };
    const items = new Map(), mounts = new Map(), incs = new Map(), tags = [];
    for (let i = 0; i < doorCells.length; i++) {          // a key lives on the near side of its own door
      const ok = new Set(); let z = zone[parent[doorCells[i]]];
      for (;;) { ok.add(z); if (!z) break; z = zone[parent[doorCells[z - 1]]]; }
      const c = take(k => ok.has(zone[k]), true); if (c < 0) return null;
      const [x, y] = tile(c); items.set(K(x, y), { item: 'key', key: i });
    }
    const addTag = c => { if (c < 0) return; const [x, y] = tile(c), dir = pick(walls(c)), t = { type: 'tag', x, y, dir, done: false }; tags.push(t); mounts.set(K(x, y) * 4 + dir, t); };
    const creatures = [], loot = new Map();
    if (fun) {                                            // fun mode: no tags or incidents, just the undead, well away from the front desk
      for (const kind of ['ghost', 'ghost', 'ghost', 'shadow', 'shadow', 'zombie', 'zombie', 'zombie']) {
        const c = take(k => cx(k) + cy(k) >= 3, false); if (c < 0) return null;
        const [x, y] = tile(c); creatures.push(spook(kind, x, y));
      }
    } else {
    for (let i = 0; i < doorCells.length; i++) addTag(take(c => zone[c] === i + 1 && walls(c).length, true));   // one behind every locked door
    while (tags.length < N_TAGS) { const c = take(k => walls(k).length, true); if (c < 0) break; addTag(c); }
    if (tags.length < 4) return null;
    const pool = shuffle(INCIDENTS.filter(n => !n.sites || n.sites.includes(site.id))).slice(0, N_INCIDENTS);
    for (const def of pool) { const c = take(() => true, false); if (c < 0) break; const [x, y] = tile(c); incs.set(K(x, y), { type: 'inc', x, y, def, done: false }); }
    mounts.set(K(1, 1) * 4 + 0, { type: 'desk' }); }       // the signing-off board, on the north wall of the start tile

    // Smaller finds go on any tile that's still empty.
    const spare = [];
    for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) {
      const k = K(x, y); if (grid[y][x] || doors.has(k) || items.has(k) || incs.has(k) || (x === 1 && y === 1)) continue;
      spare.push([x, y]);
    }
    const spots = shuffle(spare);
    spots.slice(0, 6).forEach(([x, y], i) => items.set(K(x, y), { item: i < 2 ? (fun ? 'biscuit' : 'battery') : i < 5 ? 'biscuit' : 'plan' }));
    if (fun) spots.slice(6, 16).forEach(([x, y]) => loot.set(K(x, y), [pick(Object.keys(THROWABLES))]));

    // Names for the rooms and some of the dead ends.
    const areas = new Map(), names = shuffle(site.areas);
    areas.set(K(1, 1), { name: site.start, quiet: "Kettle, logbook, a biscuit tin with one custard cream left. Home.", seen: true });
    rooms.forEach(q => { if (!names.length) return; const [name, quiet] = names.pop(), a = { name, quiet, seen: false }, [x, y] = tile(q[0]);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) areas.set(K(x + i, y + j), a); });
    order.forEach(c => { if (!c || !names.length || inRoom[c] >= 0 || exits(c).length !== 1) return; const [name, quiet] = names.pop(), [x, y] = tile(c); areas.set(K(x, y), { name, quiet, seen: false }); });

    const g = { grid, doors, items, mounts, incs, tags, areas, creatures, loot, dir: exits(0)[0] };
    const reach = reachable(g);                            // belt and braces: every tag must be reachable
    return tags.every(t => reach.has(K(t.x, t.y))) ? g : null;
  }

  /* Everywhere you can get to from the start, picking up keys as you go. */
  function reachable(g) {
    const have = new Set();
    for (;;) {
      const seen = new Set([K(1, 1)]), q = [[1, 1]]; let got = false;
      while (q.length) {
        const [x, y] = q.pop(), it = g.items.get(K(x, y));
        if (it && it.item === 'key' && !have.has(it.key)) { have.add(it.key); got = true; }
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d], k = K(nx, ny);
          if (g.grid[ny][nx] || seen.has(k)) continue;
          const door = g.doors.get(k); if (door && door.key !== null && !have.has(door.key)) continue;
          seen.add(k); q.push([nx, ny]);
        }
      }
      if (!got) return seen;
    }
  }

  /* ---------- playing ---------- */

  function start(fun) {
    const site = pick(SITES); let g = null;
    for (let i = 0; i < 200 && !g; i++) g = generate(site, fun);
    G = Object.assign(g, { mode: 'patrol', fun: !!fun, site, score: 0, x: 1, y: 1, clock: START_MIN, since: 0, due: false, calls: 0, missed: 0, right: 0, met: 0, tagged: 0,
      misses: [], keys: new Set(), battery: 100, warned: false, plan: false, known: new Set(), cur: null, confirm: false, toast: '',
      nerve: MAX_NERVE, hand: ['mug', 'stapler', 'clipboard'], shots: [], banished: 0, total: g.creatures.length + 1, secs: 0, steveCame: false, steveIn: 0, over: 0, won: false,
      flash: 0, bolt: 0, nextBolt: 5, stutter: 0, nextStutter: 4, throwCd: 0,
      log: [`22:00 Control: “Radio check. Tag every patrol point, and a check call every hour. Don't make us send Brian.”`] });
    G.toast = fun ? `${site.name}, after dark. Something in here is not on the list.`
      : `${site.name}. Tag all ${G.tags.length} patrol points, then come back here and sign off.`;
    mount(); reveal(); if (fun) fields(); refresh();
  }
  function plog(msg) { G.log.unshift(`${clockStr(G.clock)} ${msg}`); G.log.length = Math.min(G.log.length, 4); }
  function advance(mins) {
    G.clock += mins; G.since += mins;
    if (G.since >= 90) { G.since = 0; G.due = false; G.missed++; G.score -= 60; plog("Control: “You missed your check call. We nearly sent Brian.” (−60)"); }
    else if (G.since >= 60 && !G.due) { G.due = true; plog("Your check call is due."); }
  }
  function call() {
    if (G.due) { G.due = false; G.since = 0; G.calls++; G.score += 40; plog(pick(["Control: “Received. All quiet here too. Brian says hi.” (+40)", "Control: “Check call logged. Stay safe out there.” (+40)", "Control: “Roger. Kettle's on for when you're back.” (+40)"])); }
    else plog(`Control: “You called ${G.since} minute${G.since === 1 ? '' : 's'} ago. Are you lonely?”`);
  }

  /* What stops you stepping onto a tile: 'wall', a shut door, an incident you haven't dealt with, or nothing. */
  function blocker(x, y) {
    if (G.grid[y][x]) return 'wall';
    const d = G.doors.get(K(x, y)); if (d && !d.open) return d;
    const i = G.incs.get(K(x, y)); if (i && !i.done) return i;
    if (G.fun) { const c = G.creatures.find(c => !c.gone && ((c.x === x && c.y === y) || (c.tx === x && c.ty === y))); if (c) return c; }
    return null;
  }
  /* What a tap on the view would act on: something on the wall you're facing, or whatever blocks the tile ahead. */
  function facing() {
    const m = G.mounts.get(K(G.x, G.y) * 4 + G.dir); if (m && !m.done) return m;
    const b = blocker(G.x + DX[G.dir], G.y + DY[G.dir]);
    return b && b !== 'wall' ? b : null;
  }
  function useLabel() {
    const f = facing();
    if (!f) return G.grid[G.y + DY[G.dir]][G.x + DX[G.dir]] ? '' : 'Walk on';
    if (f.type === 'spook') return '';
    if (f.type === 'tag') return 'Tag patrol point';
    if (f.type === 'desk') return 'Sign off';
    if (f.type === 'inc') return 'Deal with it';
    return f.key === null ? 'Open door' : G.keys.has(f.key) ? 'Unlock door' : `Needs ${KEYS[f.key][0].toLowerCase()} key`;
  }

  function move(rel) {
    const d = (G.dir + rel) & 3, nx = G.x + DX[d], ny = G.y + DY[d], b = blocker(nx, ny);
    if (b === 'wall') return;
    if (b && b.type === 'spook') { G.toast = "It's in the way. Throw something at it."; return; }
    if (b && G.fun && (b.key === null || G.keys.has(b.key))) { b.open = true; G.toast = b.key === null ? '' : `The ${KEYS[b.key][0].toLowerCase()} key turns. Door unlocked.`; reveal(); return; }
    if (b) { G.toast = b.type === 'inc' ? "Something's in the way. Face it and tap to deal with it."
      : b.key === null ? 'The door is shut. Face it and tap to open it.' : `Locked. This door takes the ${KEYS[b.key][0].toLowerCase()} key.`; return; }
    glide(nx + .5, ny + .5, cam.a, 0.17);
    G.x = nx; G.y = ny; G.toast = '';
    if (!G.fun) advance(STEP_MIN);
    if (G.battery > 0 && !G.fun) {
      G.battery = Math.max(0, G.battery - DRAIN);
      if (!G.battery) plog("Your torch has died. Kev borrowed the good batteries.");
      else if (G.battery <= 20 && !G.warned) { G.warned = true; G.toast = 'Your torch is getting dim. Look out for batteries.'; }
    }
    const k = K(nx, ny), it = G.items.get(k);
    if (it) {
      G.items.delete(k);
      if (it.item === 'key') { G.keys.add(it.key); G.toast = `${KEYS[it.key][0]} key. It opens the door with the ${KEYS[it.key][0].toLowerCase()} lock.`; }
      else if (it.item === 'battery') { G.battery = Math.min(100, G.battery + 45); G.warned = G.battery <= 20; G.toast = `Fresh batteries. Torch back up to ${Math.round(G.battery)}%.`; }
      else if (it.item === 'biscuit' && G.fun) { G.score += 25; G.nerve = Math.min(MAX_NERVE, G.nerve + 1); G.toast = 'A custard cream. Nerves steadied. +25'; }
      else if (it.item === 'biscuit') { G.score += 25; G.toast = pick(["A custard cream, still in its wrapper. +25", "A bourbon somebody left on a ledge. Finders keepers. +25", "A digestive. Plain, but it all counts. +25"]); }
      else { G.plan = true; G.toast = 'A site plan. The whole layout is on your map now.'; }
    }
    const a = G.areas.get(k);
    if (a && !a.seen) { a.seen = true; if (!it) G.toast = `${a.name}. ${a.quiet}`; }
    if (G.fun) gather();
    reveal();
    if (!G.fun && G.clock >= END_MIN) end("06:00. The day shift has arrived and found you still wandering about.");
  }
  function turn(s) { G.dir = (G.dir + s + 4) & 3; glide(cam.x, cam.y, cam.a + s * Math.PI / 2, 0.15); reveal(); }

  function use() {
    const f = facing();
    if (!f) return move(0);
    if (f.type === 'spook') { G.toast = "It's in the way. Throw something at it."; return; }
    if (f.type === 'tag') {
      f.done = true; G.tagged++; G.score += 75;
      G.toast = `Patrol point ${G.tagged} of ${G.tags.length} tagged. +75`;
      if (G.tagged === G.tags.length) plog(`That's every patrol point. Back to the ${G.site.start.toLowerCase()} to sign off.`);
    } else if (f.type === 'desk') {
      if (G.tagged === G.tags.length) return end();
      G.confirm = true;
    } else if (f.type === 'inc') {
      G.met++; G.toast = ''; G.cur = { inc: f, opts: shuffle(f.def.opts), ans: null };
    } else if (f.key === null) { f.open = true; G.toast = ''; reveal(); }
    else if (G.keys.has(f.key)) { f.open = true; G.toast = `The ${KEYS[f.key][0].toLowerCase()} key turns. Door unlocked.`; reveal(); }
    else G.toast = `Locked. This door takes the ${KEYS[f.key][0].toLowerCase()} key.`;
  }
  function answer(k) {
    const c = G.cur; if (!c || c.ans || !c.opts[k]) return;
    const [, pts, fb] = c.opts[k];
    c.ans = { k, pts, fb }; G.score += pts;
    if (pts > 0) G.right++; else G.misses.push(`<b>${esc(c.inc.def.name)}:</b> ${esc(c.opts.find(o => o[1] > 0)[0])}`);
    advance(INCIDENT_MIN);
  }
  function carryOn() {
    if (!G.cur || !G.cur.ans) return;
    G.cur.inc.done = true; G.cur = null; G.toast = ''; reveal();
    if (G.clock >= END_MIN) end("06:00. The day shift has arrived and found you still wandering about.");
  }
  function end(note) {
    const n = G.tags.length, all = G.tagged === n; let bonus = 0;
    if (!note && all) { bonus = 100 + Math.round(Math.max(0, END_MIN - G.clock) / 2); G.score += bonus; }
    const unlocked = !note && all && !save.patrolDone && !(save.best.patrol > 0);
    if (!note && all && !save.patrolDone) { save.patrolDone = true; persist(); }       // a full patrol opens the graveyard shift on the rota
    finish('patrol', G.score, G.misses,
      (note || (all ? `Full patrol signed off at ${clockStr(G.clock)}. Bonus ${bonus}.` : 'You signed off with patrol points still untagged.')) +
      ` Patrol points tagged: ${G.tagged}/${n}. Incidents handled well: ${G.right}/${G.met}. Check calls made: ${G.calls}, missed: ${G.missed}.` +
      (unlocked ? ' Something new has appeared on the rota.' : ''));
  }

  /* Everything the buttons, the view and the keyboard can ask for. */
  function act(d) {
    if (!G || G.mode !== 'patrol' || G.over) return;
    const what = d.do;
    if (G.fun) Sfx.unlock();
    if (G.cur) { if (what === 'ans') answer(+d.k); else if (what === 'next') carryOn(); else return; }
    else if (G.confirm) { if (what === 'off') return end(); if (what === 'stay') G.confirm = false; else return; }
    else if (what === 'call') { if (!G.fun) call(); }
    else if (what === 'mute') { save.mute = !save.mute; persist(); const b = app.querySelector('[data-do="mute"]'); if (b) b.textContent = 'Sound ' + (save.mute ? 'off' : 'on'); }
    else if (what === 'fire') { if (G.fun) throwIt(); }
    else if (anim) { queued = d; return; }               // one step at a time: remember the latest tap
    else if (what === 'use') use();
    else if (what === 'fwd') move(0); else if (what === 'right') move(1); else if (what === 'back') move(2); else if (what === 'left') move(3);
    else if (what === 'tl') turn(-1); else if (what === 'tr') turn(1);
    if (G && G.mode === 'patrol') { if (G.fun) fields(); refresh(); }
  }

  /* Map knowledge: the tile you're on, the ones beside it, and as far as you can see straight ahead. */
  function reveal() {
    const see = (x, y) => { if (x >= 0 && y >= 0 && x < GW && y < GH) G.known.add(K(x, y)); };
    see(G.x, G.y); for (let d = 0; d < 4; d++) see(G.x + DX[d], G.y + DY[d]);
    for (let i = 1, x = G.x, y = G.y; i < 7; i++) { x += DX[G.dir]; y += DY[G.dir]; see(x, y); const b = blocker(x, y); if (b === 'wall' || (b && b.type === 'door')) break; }
  }

  /* ---------- the graveyard shift (fun mode) ---------- */

  /* Unlike the patrol, this runs in real time: tick() is called every frame from frame(). */

  function intro() {
    stopTimer(); G = null;
    app.innerHTML = `
      <div class="hud"><button class="btn ghost sm" data-act="quit">‹ Rota</button><strong>The graveyard shift</strong></div>
      <section class="card spook">
        <div class="spook-top"><div><p class="eyebrow">After dark</p><h1>The tale of Sinister Steve</h1></div><canvas id="steve-cv" width="260" height="340" role="img" aria-label="Sinister Steve"></canvas></div>
        <p>Steve worked the door at Velvet for thirty years and never once checked an ID. “They look old enough,” he'd say, about people who were visibly four hundred.</p>
        <p>One Halloween a coach party turned up: no names on the list, no pulses, one of them carrying his own head. Steve waved the lot of them in without looking up from his kebab. The manager sacked him on the spot. Steve said he'd be back, and nobody thought he meant it quite so literally.</p>
        <p>Now he haunts the sites you patrol, and he has brought the coach party with him. They were let in. They should have been turned away.</p>
        <p>Tonight you put that right. Grab whatever is lying around and throw it at them. Clear out his mates and Steve will come looking for you himself.</p>
        <ul class="policy">
          <li>Throw with the Throw button or by tapping the view. It goes straight ahead.</li>
          <li>Walk over things to pick them up. What you throw lands on the floor, so go and get it back.</li>
          <li>Ghosts drift through shut doors. Zombies take two hits. Shadows only move when you aren't looking at them.</li>
          <li>Every fright costs you some nerve. A biscuit steadies it.</li>
        </ul>
        <div class="row"><button class="btn" data-act="spook-go">Start the graveyard shift</button><button class="btn ghost" data-act="quit">Back to the rota</button></div>
      </section>`;
    const c = document.getElementById('steve-cv').getContext('2d');
    c.translate(130, 334); c.scale(330, 330); c.lineCap = 'round';
    SPRITES.steve(c, { ph: 0, hit: 0 }); EYES.steve(c, { ph: 0 });
    window.scrollTo(0, 0);
  }

  /* How far every tile is from you, on foot (shut doors block) and for things that drift through doors. The undead walk downhill on these. */
  function fields() {
    const run = ghost => {
      const f = new Int16Array(GW * GH).fill(999), q = [[G.x, G.y]]; f[K(G.x, G.y)] = 0;
      for (let i = 0; i < q.length; i++) { const [x, y] = q[i];
        for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d], k = K(nx, ny);
          if (G.grid[ny][nx] || f[k] < 999) continue;
          const door = G.doors.get(k); if (!ghost && door && !door.open) continue;
          f[k] = f[K(x, y)] + 1; q.push([nx, ny]); } }
      return f; };
    G.dfWalk = run(false); G.dfGhost = run(true);
  }
  /* Is there a clear line between two points, with no wall or shut door in the way? */
  function los(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4);
    for (let i = 1; i < n; i++) {
      const x = Math.floor(x0 + (x1 - x0) * i / n), y = Math.floor(y0 + (y1 - y0) * i / n);
      if (G.grid[y][x]) return false;
      const d = G.doors.get(K(x, y)); if (d && !d.open) return false;
    }
    return true;
  }
  function watched(c) {
    const dx = c.px - (G.x + .5), dy = c.py - (G.y + .5), d = Math.hypot(dx, dy) || 1;
    return d < FUN_RANGE + 1 && (dx * DX[G.dir] + dy * DY[G.dir]) / d > .6 && los(G.x + .5, G.y + .5, c.px, c.py);
  }

  function gather() {
    const k = K(G.x, G.y), pile = G.loot.get(k); if (!pile) return;
    const got = [];
    while (pile.length && G.hand.length < HAND_MAX) { const t = pile.pop(); G.hand.push(t); got.push(THROWABLES[t]); }
    if (!pile.length) G.loot.delete(k);
    if (got.length) { G.toast = `You pick up the ${got.join(' and the ')}.`; Sfx.play('pick'); } else G.toast = 'Your hands are full.';
  }
  function throwIt() {
    if (G.throwCd > 0) return;
    if (!G.hand.length) { G.toast = 'Nothing to throw. Find something. Anything.'; return; }
    if (G.grid[G.y + DY[G.dir]][G.x + DX[G.dir]]) { G.toast = "That's a wall. It has done nothing wrong."; return; }
    const item = G.hand.pop();
    G.shots.push({ item, x: G.x + .5, y: G.y + .5, dx: DX[G.dir], dy: DY[G.dir], far: 0, lx: G.x, ly: G.y, bx: G.x, by: G.y, done: false });
    G.throwCd = .35; G.toast = ''; Sfx.play('throw');
  }
  /* A thrown thing comes to rest on a tile. If that's the tile you're standing on, it goes back in your hand. */
  function land(x, y, item, msg) {
    if (x === G.x && y === G.y && G.hand.length < HAND_MAX) { G.hand.push(item); if (msg) G.toast = `The ${THROWABLES[item]} ${msg} and lands back at your feet.`; return; }
    const k = K(x, y); if (!G.loot.has(k)) G.loot.set(k, []); G.loot.get(k).push(item);
    if (msg) G.toast = `The ${THROWABLES[item]} ${msg}.`;
  }
  /* Somewhere for Steve to turn up: a tile a good way from you. */
  function awayTile(min) {
    const far = [];
    for (let y = 1; y < GH - 1; y++) for (let x = 1; x < GW - 1; x++) {
      const k = K(x, y), d = G.dfGhost[k]; if (G.grid[y][x] || d < min || d > 900 || G.doors.has(k) || blocker(x, y)) continue;
      far.push([x, y]);
    }
    return far.length ? pick(far) : null;
  }
  function strike(c, s) {
    const n = THROWABLES[s.item], onIt = (s.lx === c.x && s.ly === c.y) || (s.lx === c.tx && s.ly === c.ty);
    c.hp--; c.hit = .3; c.wake = true; Sfx.play('hit');
    if (c.hp <= 0) {
      c.gone = .01; G.banished++; G.score += SPOOKS[c.kind].pts; Sfx.play('banish');
      if (c.kind === 'steve') { G.won = true; G.over = 1.8; G.toast = `The ${n} catches Sinister Steve square in the clipboard. “You'll never work this door again,” he wails, and he's gone.`; }
      else {
        G.toast = pick({ ghost: [`The ${n} goes straight through the ghost. It is so offended that it leaves.`, `One ${n} to the sheet. Ghost refused entry.`],
          shadow: [`The ${n} hits the shadow, which turns out to be mostly coat. Gone.`, `The shadow takes a ${n} to the face and remembers somewhere else it has to be.`],
          zombie: [`The ${n} finishes the job. The zombie's wristband said VIP. It lied.`, `One more ${n}. The zombie sits down, sighs and crumbles.`] }[c.kind]) + ` +${SPOOKS[c.kind].pts}`;
        if (!G.steveCame && !G.creatures.some(o => !o.gone && o.kind !== 'steve')) { G.steveCame = true; G.steveIn = 2.5; G.toast += " That was the last of his mates. It has gone very quiet."; }
      }
    } else if (c.kind === 'steve') {
      const t = awayTile(4);
      if (t) { c.x = c.tx = t[0]; c.y = c.ty = t[1]; c.px = t[0] + .5; c.py = t[1] + .5; c.moving = false; c.adj = false; }
      G.toast = `The ${n} bounces off Steve. He vanishes. ` + pick(["“Not tonight? I decide who's not tonight.”", "“I've been on this door since 1987, pal.”", "“You're not on MY list.”"]);
      Sfx.play('steve');
    } else { c.headless = true; G.toast = `The ${n} takes the zombie's head clean off. It tucks it under one arm and keeps coming.`; }
    onIt ? land(s.bx, s.by, s.item) : land(s.lx, s.ly, s.item);
  }
  function spooked(c) {
    G.nerve--; G.flash = .5; Sfx.play('spook');
    G.toast = { ghost: "A ghost goes straight through you. Like a cold bath, but personal.", shadow: "The shadow taps you on the shoulder. You do not care for it.",
      zombie: "The zombie breathes on you. Jägerbombs. Centuries of them.", steve: "Steve leans in. “Your name's not down, pal.”" }[c.kind];
    if (G.nerve <= 0) { G.won = false; G.over = 1.4; G.toast = "That's your nerve gone, and you with it."; }
  }
  function funEnd() {
    const secs = Math.round(G.secs), win = G.won; let bonus = 0;
    if (win) { bonus = G.nerve * 60 + Math.max(0, Math.round((480 - secs) / 2)); G.score += bonus; }
    finish('spook', G.score, [], (win ? `Sinister Steve and his whole coach party refused entry in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}. Bonus ${bonus} for nerve and speed.`
      : "You were last seen leaving by the fire exit, at speed, heading for the car park.") + ` Banished: ${G.banished}/${G.total}.`);
  }

  function tick(dt) {
    let ui = false;
    if (G.over) { G.over -= dt; if (G.over <= 0) return funEnd(); } else G.secs += dt;
    G.flash = Math.max(0, G.flash - dt); G.throwCd = Math.max(0, G.throwCd - dt);
    G.bolt = Math.max(0, G.bolt - dt); G.nextBolt -= dt;
    if (G.nextBolt <= 0) { G.bolt = .55; G.nextBolt = 9 + Math.random() * 14; Sfx.play('thunder'); }
    G.stutter = Math.max(0, G.stutter - dt); G.nextStutter -= dt;
    if (G.nextStutter <= 0) { G.stutter = .25 + Math.random() * .3; G.nextStutter = 5 + Math.random() * 10; }
    if (G.steveIn > 0) { G.steveIn -= dt;
      if (G.steveIn <= 0) { const t = awayTile(6) || awayTile(3) || awayTile(1);
        if (t) { const s = spook('steve', t[0], t[1]); s.wake = true; G.creatures.push(s); G.bolt = .55; Sfx.play('thunder'); Sfx.play('steve'); G.toast = "A cold draught and a whiff of kebab. Sinister Steve is on site."; ui = true; }
        else G.steveIn = .5; } }

    for (const c of G.creatures) {
      if (c.gone) { c.gone += dt; continue; }
      c.hit = Math.max(0, c.hit - dt);
      const drifts = c.kind === 'ghost' || c.kind === 'steve', f = drifts ? G.dfGhost : G.dfWalk;
      if (c.moving) {
        const tx = c.tx + .5, ty = c.ty + .5, left = Math.hypot(tx - c.px, ty - c.py), step = dt / SPOOKS[c.kind].pace;
        if (left <= step) { c.px = tx; c.py = ty; c.x = c.tx; c.y = c.ty; c.moving = false; } else { c.px += (tx - c.px) / left * step; c.py += (ty - c.py) / left * step; }
        continue;
      }
      const d = f[K(c.x, c.y)];
      if (!c.wake && (d <= 7 || los(G.x + .5, G.y + .5, c.px, c.py))) c.wake = true;
      if (G.over) continue;
      if (d === 1) {                                        // right next to you: a moment's warning, then a fright every few seconds
        if (!c.adj) { c.adj = true; c.cd = .9; }
        c.cd -= dt; if (c.cd <= 0) { c.cd = 2.8; spooked(c); ui = true; }
        continue;
      }
      c.adj = false;
      if (c.kind === 'shadow' && watched(c)) continue;
      const opts = [];
      for (let k = 0; k < 4; k++) {
        const nx = c.x + DX[k], ny = c.y + DY[k]; if (G.grid[ny][nx] || (nx === G.x && ny === G.y)) continue;
        const door = G.doors.get(K(nx, ny)); if (!drifts && door && !door.open) continue;
        if (G.creatures.some(o => o !== c && !o.gone && ((o.x === nx && o.y === ny) || (o.tx === nx && o.ty === ny)))) continue;
        opts.push([nx, ny, f[K(nx, ny)]]);
      }
      let go = null;
      if (c.wake && d < 999) { const nearer = opts.filter(o => o[2] < d); if (nearer.length) go = pick(nearer); }
      else if (c.kind === 'ghost' && opts.length && Math.random() < dt * .5) go = pick(opts);
      if (go) { c.tx = go[0]; c.ty = go[1]; c.moving = true; }
    }
    G.creatures = G.creatures.filter(c => !(c.gone > .6));

    for (const s of G.shots) {
      for (let left = dt * 11; left > 0 && !s.done; left -= .2) {
        const step = Math.min(.2, left); s.x += s.dx * step; s.y += s.dy * step; s.far += step;
        const c = G.creatures.find(o => !o.gone && Math.hypot(o.px - s.x, o.py - s.y) < .5);
        if (c) { s.done = true; strike(c, s); ui = true; break; }
        const tx = Math.floor(s.x), ty = Math.floor(s.y);
        if (tx === s.lx && ty === s.ly) continue;
        const door = G.doors.get(K(tx, ty)), shut = door && !door.open;
        if (G.grid[ty][tx] || shut || s.far > 7) { s.done = true; ui = true;
          G.grid[ty][tx] || shut ? land(s.lx, s.ly, s.item, shut ? 'bounces off the door' : 'clatters off the wall') : land(tx, ty, s.item, 'sails off into the dark'); break; }
        s.bx = s.lx; s.by = s.ly; s.lx = tx; s.ly = ty;
      }
    }
    G.shots = G.shots.filter(s => !s.done);
    if (ui) refresh();
  }

  /* A few synthesised noises. Nothing plays until a tap has unlocked audio, or if sound is switched off. */
  const Sfx = (() => {
    let ac = null, buf = null;
    const tone = (type, f0, f1, dur, vol, at) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (at || 0);
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + .02); };
    const hiss = (kind, freq, dur, vol, at) => { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + (at || 0);
      s.buffer = buf; fl.type = kind; fl.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      s.connect(fl); fl.connect(g); g.connect(ac.destination); s.start(t); s.stop(t + dur + .02); };
    return {
      unlock() {
        try {
          if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC();
            buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
          ac.resume();
        } catch (e) { /* no audio here: the game works without it */ }
      },
      play(k) {
        if (!ac || save.mute) return;
        try {
          if (k === 'throw') hiss('bandpass', 1800, .18, .25);
          else if (k === 'hit') { tone('square', 190, 70, .12, .2); hiss('lowpass', 900, .1, .3); }
          else if (k === 'banish') { tone('sine', 500, 1500, .5, .15); tone('sine', 750, 2200, .5, .08, .05); }
          else if (k === 'spook') { tone('sawtooth', 260, 90, .5, .16); tone('sawtooth', 270, 96, .5, .12); }
          else if (k === 'thunder') { hiss('lowpass', 160, 1.6, .9, .25); hiss('lowpass', 90, 2.2, .7, .5); }
          else if (k === 'steve') [0, .16, .32, .48].forEach((t, i) => tone('sawtooth', 150 - i * 14, 110 - i * 12, .13, .16, t));
          else if (k === 'pick') tone('triangle', 700, 1000, .07, .12);
        } catch (e) { /* ignore */ }
      }
    };
  })();

  /* One throwable thing, drawn about a fifth of a tile across and centred on (0, 0). */
  function thing(c, t) {
    if (t === 'mug') { R(c, '#eef2fb', -.05, -.06, .1, .12); c.strokeStyle = '#eef2fb'; c.lineWidth = .02; c.beginPath(); c.arc(.06, 0, .035, -1.4, 1.4); c.stroke(); R(c, '#5a3a22', -.04, -.05, .08, .02); }
    else if (t === 'stapler') { P(c, '#e5484d', [[-.09, .01], [-.08, -.05], [.08, -.02], [.09, .01]]); R(c, '#2a2f3a', -.09, .01, .18, .035); }
    else if (t === 'clipboard') { R(c, '#8a623a', -.065, -.09, .13, .18); R(c, '#eef2fb', -.05, -.07, .1, .14); R(c, '#aeb6c4', -.025, -.1, .05, .03); R(c, '#8a93a6', -.035, -.03, .07, .008); R(c, '#8a93a6', -.035, 0, .07, .008); }
    else if (t === 'cone') { P(c, '#ff8a1f', [[-.07, .08], [-.02, -.1], [.02, -.1], [.07, .08]]); R(c, '#eef2fb', -.04, -.03, .08, .03); R(c, '#ff8a1f', -.09, .07, .18, .025); }
    else if (t === 'hat') { c.fillStyle = '#ffe11a'; c.beginPath(); c.ellipse(0, .02, .08, .09, 0, Math.PI, 0); c.fill(); R(c, '#e5c400', -.1, .01, .2, .025); R(c, '#e5c400', -.012, -.07, .024, .08); }
    else { R(c, '#2f6fb5', -.055, -.09, .11, .18); R(c, '#eef2fb', -.035, -.06, .07, .05); c.strokeStyle = '#cdd6e4'; c.lineWidth = .014; c.beginPath(); c.arc(0, .05, .018, 0, 7); c.stroke(); }
  }

  /* ---------- the page around the view ---------- */

  const ICON = { tl: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v4', fwd: 'M12 19V5M5 12l7-7 7 7', tr: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0-6 6v4',
    left: 'M19 12H5M12 5l-7 7 7 7', back: 'M12 5v14M5 12l7 7 7-7', right: 'M5 12h14M12 5l7 7-7 7' };
  const LABEL = { tl: 'Turn left', fwd: 'Step forward', tr: 'Turn right', left: 'Step left', back: 'Step back', right: 'Step right' };

  function mount() {
    app.innerHTML = `
      ${G.fun ? hud('The graveyard shift', [['Nerve', ''], ['Banished', ''], ['Score', '']], `<button class="btn ghost sm" data-act="patrol" data-do="mute">Sound ${save.mute ? 'off' : 'on'}</button>`)
        : hud('Night patrol', [['Time', ''], ['Tags', ''], ['Score', '']])}
      <div class="pt-view">
        <canvas id="pt-cv" data-act="patrol" data-do="${G.fun ? 'fire' : 'use'}" role="img" aria-label="The view ahead by torchlight"></canvas>
        <p class="pt-where" id="pt-where"></p>
        <canvas id="pt-map" class="pt-map" aria-hidden="true"></canvas>
        <p class="pt-toast" id="pt-toast" aria-live="polite"></p>
      </div>
      <div class="pt-inv" id="pt-inv"></div>
      <div id="pt-panel"></div>
      ${G.fun ? `<p class="small">Tap the view or the Throw button to throw what's in your hand, straight ahead. Walk over things to pick them up, including what you've thrown. Keyboard: arrow keys or WASD to move, Q and E to turn, space to throw.</p>`
        : `<section class="card"><h3>Radio log</h3><ul class="log" id="pt-log"></ul></section>
      <p class="small">Tap the view to walk on or to use what's in front of you. Keyboard: arrow keys or WASD to move, Q and E to turn, space to use, R for the radio.</p>`}`;
    cv = document.getElementById('pt-cv'); ctx = cv.getContext('2d'); W = H = 0;
    cam = { x: G.x + .5, y: G.y + .5, a: G.dir * Math.PI / 2 }; anim = null; queued = null; panelKey = '';
    last = performance.now(); if (!raf) raf = requestAnimationFrame(frame);
  }
  let panelKey = '';
  function refresh() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };
    set('hud-time', clockStr(G.clock)); set('hud-tags', `${G.tagged}/${G.tags.length}`); set('hud-score', G.score);
    if (G.fun) { set('hud-nerve', `<span class="pips">${'<i class="on"></i>'.repeat(Math.max(0, G.nerve))}${'<i></i>'.repeat(MAX_NERVE - Math.max(0, G.nerve))}</span>`); set('hud-banished', `${G.banished}/${G.total}`); }
    const a = G.areas.get(K(G.x, G.y));
    set('pt-where', `${esc(a ? a.name : G.site.corridor)}<small>${esc(G.site.name)} · facing ${COMPASS[G.dir]}</small>`);
    set('pt-toast', esc(G.toast));
    set('pt-log', G.log.map(l => `<li>${esc(l)}</li>`).join(''));
    const b = Math.round(G.battery);
    if (G.fun) set('pt-inv', `<span class="pt-chip">In hand: ${G.hand.length ? G.hand.map(t => THROWABLES[t]).join(', ') : 'nothing'}</span>
      ${KEYS.map(([n, c], i) => G.keys.has(i) ? `<span class="pt-chip"><i style="background:${css(c)}"></i>${n} key</span>` : '').join('')}${G.plan ? '<span class="pt-chip">Site plan</span>' : ''}`);
    else set('pt-inv', `<span class="pt-torch">Torch <span class="bar"><i style="width:${b}%;background:${b > 20 ? 'var(--hivis)' : 'var(--bad)'}"></i></span> ${b}%</span>
      ${KEYS.map(([n, c], i) => G.keys.has(i) ? `<span class="pt-chip"><i style="background:${css(c)}"></i>${n} key</span>` : '').join('')}
      ${G.plan ? '<span class="pt-chip">Site plan</span>' : ''}`);
    // The panel under the view is rebuilt only when what it shows changes, so buttons don't vanish mid-tap.
    const c = G.cur, label = useLabel();
    const key = c ? `inc${c.inc.x},${c.inc.y},${c.ans ? c.ans.k : ''}` : G.confirm ? 'confirm' : `ctl${label}|${G.due}|${G.fun ? G.hand.join() : ''}`;
    if (key !== panelKey) {
      panelKey = key;
      set('pt-panel', c ? `<section class="card ${c.ans ? 'fb ' + (c.ans.pts > 0 ? 'good' : 'bad') : ''}"><h2>${esc(c.inc.def.name)}</h2><p class="q">${esc(c.inc.def.text)}</p>
          <div class="opts" style="grid-template-columns:1fr">${c.opts.map((o, k) => `<button class="opt ${c.ans ? (o[1] > 0 ? 'right' : c.ans.k === k ? 'wrong' : '') : ''}" data-act="patrol" data-do="ans" data-k="${k}" ${c.ans ? 'disabled' : ''}>${esc(o[0])}</button>`).join('')}</div>
          ${c.ans ? `<p>${esc(c.ans.fb)}</p><p class="pts">${signed(c.ans.pts)} points</p><div class="row"><button class="btn" data-act="patrol" data-do="next">Carry on</button></div>` : ''}</section>`
        : G.confirm ? `<section class="card"><h2>Sign off early?</h2><p>You've tagged ${G.tagged} of ${G.tags.length} patrol points. Sign off now and the shift ends here, with no bonus.</p>
          <div class="row"><button class="btn ghost" data-act="patrol" data-do="stay">Keep patrolling</button><button class="btn no" data-act="patrol" data-do="off">Sign off anyway</button></div></section>`
        : `<div class="pt-ctl"><div class="pt-pad">${Object.keys(ICON).map(k => `<button data-act="patrol" data-do="${k}" aria-label="${LABEL[k]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg></button>`).join('')}</div>
          <div class="pt-side">${G.fun ? `<button class="btn" data-act="patrol" data-do="fire" ${G.hand.length ? '' : 'disabled'}>${G.hand.length ? 'Throw the ' + THROWABLES[G.hand[G.hand.length - 1]] : 'Nothing to throw'}</button>
          <button class="btn ghost" data-act="patrol" data-do="use" ${label ? '' : 'disabled'}>${label || (facing() ? 'Blocked' : 'Wall')}</button>`
          : `<button class="btn" data-act="patrol" data-do="use" ${label ? '' : 'disabled'}>${label || 'Wall'}</button>
          <button class="btn ${G.due ? 'pulse' : 'ghost'}" data-act="patrol" data-do="call">${G.due ? 'Check call due' : 'Radio control'}</button>`}</div></div>`);
    }
    drawMap(); dirty = true;
  }

  function drawMap() {
    const m = document.getElementById('pt-map'); if (!m) return;
    const s = app.clientWidth < 520 ? 7 : 10, dpr = Math.min(2, window.devicePixelRatio || 1), c = m.getContext('2d');
    m.style.width = GW * s + 'px'; m.style.height = GH * s + 'px'; m.width = GW * s * dpr; m.height = GH * s * dpr;
    c.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
    c.fillStyle = '#0a1122'; c.fillRect(0, 0, GW, GH);
    const dot = (x, y, col, r) => { c.fillStyle = col; c.beginPath(); c.arc(x + .5, y + .5, r, 0, 7); c.fill(); };
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const k = K(x, y); if (G.grid[y][x] || !(G.plan || G.known.has(k))) continue;
      c.fillStyle = G.known.has(k) ? '#46598c' : '#2a3760'; c.fillRect(x, y, 1.02, 1.02);
      const d = G.doors.get(k), it = G.items.get(k), inc = G.incs.get(k);
      if (d && !d.open) { c.fillStyle = d.key === null ? '#cdd6e4' : css(KEYS[d.key][1]); d.ew ? c.fillRect(x + .3, y, .4, 1) : c.fillRect(x, y + .3, 1, .4); }
      if (!G.known.has(k)) continue;
      if (it) dot(x, y, it.item === 'key' ? css(KEYS[it.key][1]) : '#eef2fb', .2);
      if (inc && !inc.done) dot(x, y, '#ff8a1f', .3);
      if (G.fun && G.loot.has(k)) dot(x, y, '#eef2fb', .16);
    }
    c.fillStyle = '#0a8f4f'; c.fillRect(1.15, 1.15, .7, .7);
    for (const t of G.tags) if (G.plan || G.known.has(K(t.x, t.y))) { c.fillStyle = t.done ? '#4fd18b' : '#ffe11a'; c.fillRect(t.x + .5 + DX[t.dir] * .32 - .2, t.y + .5 + DY[t.dir] * .32 - .2, .4, .4); }
    c.save(); c.translate(G.x + .5, G.y + .5); c.rotate(G.dir * Math.PI / 2);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -.46); c.lineTo(.36, .38); c.lineTo(0, .2); c.lineTo(-.36, .38); c.closePath(); c.fill(); c.restore();
  }

  /* ---------- the first-person view ---------- */

  const NEAR = 0.05, EYE = 0.52, BACK = 0.36;       // the eye sits a little behind the middle of your tile, so you can see its walls
  let cv = null, ctx = null, W = 0, H = 0, F = 1, raf = 0, last = 0, T = 0, dirty = true, lastDraw = 0;
  let cam = { x: 0, y: 0, a: 0 }, anim = null, queued = null;
  let ex = 0, ey = 0, fx = 0, fy = 0, rx = 0, ry = 0;

  function glide(x, y, a, dur) { anim = { x0: cam.x, y0: cam.y, a0: cam.a, x1: x, y1: y, a1: a, t: 0, dur }; }
  function frame(now) {
    if (!G || G.mode !== 'patrol' || !cv || !cv.isConnected) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; T += dt;
    if (G.fun) { tick(dt); if (!G || G.mode !== 'patrol') return; dirty = true; }
    if (anim) {
      anim.t = Math.min(1, anim.t + dt / anim.dur);
      const e = anim.t * anim.t * (3 - 2 * anim.t);
      cam.x = anim.x0 + (anim.x1 - anim.x0) * e; cam.y = anim.y0 + (anim.y1 - anim.y0) * e; cam.a = anim.a0 + (anim.a1 - anim.a0) * e;
      if (anim.t >= 1) { anim = null; cam.a = G.dir * Math.PI / 2; if (queued) { const q = queued; queued = null; act(q); } }
      dirty = true;
    }
    if (dirty || now - lastDraw > 60) { lastDraw = now; dirty = false; render(); }
  }

  let TINT = [1, 1, 1], FOG = [0, 0, 0];     // fun mode tints the light and gives the darkness a colour
  const shade = (c, k) => `rgb(${c[0] * k * TINT[0] + FOG[0] * (1 - k) | 0},${c[1] * k * TINT[1] + FOG[1] * (1 - k) | 0},${c[2] * k * TINT[2] + FOG[2] * (1 - k) | 0})`;
  /* Fill a flat shape given as world points [x, y, height]. Anything behind the eye is cut off first. */
  function poly(pts, fill) {
    const cs = pts.map(p => { const dx = p[0] - ex, dy = p[1] - ey; return [dx * rx + dy * ry, p[2] - EYE, dx * fx + dy * fy]; }), out = [];
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i], b = cs[(i + 1) % cs.length], ain = a[2] >= NEAR;
      if (ain) out.push(a);
      if (ain !== (b[2] >= NEAR)) { const t = (NEAR - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); }
    }
    if (out.length < 3) return;
    ctx.beginPath();
    out.forEach((p, i) => { const sx = W / 2 + p[0] / p[2] * F, sy = H / 2 - p[1] / p[2] * F; i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = fill; ctx.fill(); ctx.stroke();
  }
  /* A painter for one upright surface: q(u0, v0, u1, v1, colour, brightness) fills a rectangle on it,
     with u running left to right as you look at it and v from the floor (0) to the ceiling (1). */
  function surface(mx, my, nx, ny, k) {
    const ax = mx - ny * .5, ay = my + nx * .5, bx = mx + ny * .5, by = my - nx * .5;
    return (u0, v0, u1, v1, col, kk) => poly([[ax + (bx - ax) * u0, ay + (by - ay) * u0, v0], [ax + (bx - ax) * u1, ay + (by - ay) * u1, v0],
      [ax + (bx - ax) * u1, ay + (by - ay) * u1, v1], [ax + (bx - ax) * u0, ay + (by - ay) * u0, v1]], shade(col, kk === undefined ? k : kk));
  }

  /* The three kinds of site: colours, and what's painted on the walls. h is a number fixed for each stretch of wall. */
  const THEMES = {
    office: { wall: [150, 158, 174], floor: [[58, 70, 106], [51, 62, 95]], ceil: [140, 142, 142], door: [156, 116, 72], frame: [66, 72, 90],
      deco(q, h) {
        q(0, 0, 1, .07, [50, 54, 70]);
        if (h % 6 === 0) { q(.18, .34, .82, .82, [44, 52, 70]); q(.21, .37, .79, .79, [14, 22, 46]); for (let i = 0; i < 4; i++) q(.21, .42 + i * .1, .79, .445 + i * .1, [72, 82, 106]); }
        else if (h % 6 === 1) { q(.26, .4, .74, .74, [124, 94, 62]); q(.31, .52, .45, .69, [226, 226, 214]); q(.5, .46, .68, .6, [240, 214, 120]); }
      } },
    factory: { wall: [150, 106, 86], floor: [[92, 94, 100], [83, 85, 91]], ceil: [56, 58, 66], door: [70, 102, 124], frame: [58, 60, 68],
      deco(q, h) {
        q(0, .62, 1, .632, [118, 82, 66]); q(0, .82, 1, .832, [118, 82, 66]);
        q(0, 0, 1, .38, [60, 92, 76]); q(0, .38, 1, .41, [204, 172, 40]);
        if (h % 5 === 0) { q(0, .88, 1, .94, [126, 132, 142]); q(.3, .86, .34, .96, [92, 98, 108]); }
        else if (h % 5 === 1) { q(.41, .52, .59, .74, [232, 202, 30]); q(.485, .6, .515, .7, [20, 20, 24]); q(.485, .555, .515, .58, [20, 20, 24]); }
      } },
    industrial: { wall: [110, 124, 134], floor: [[100, 96, 90], [90, 87, 82]], ceil: [42, 46, 54], door: [196, 124, 40], frame: [54, 58, 66],
      deco(q, h) {
        for (let i = 1; i < 8; i++) q(i / 8 - .012, .2, i / 8 + .012, 1, [84, 96, 106]);
        q(0, 0, 1, .2, [94, 94, 92]);
        if (h % 5 === 0) { q(.36, .54, .64, .72, [228, 232, 238]); q(.4, .64, .6, .67, [30, 40, 70]); q(.4, .58, .52, .61, [30, 40, 70]); }
      } }
  };

  function render() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (w !== W || h !== H) { const dpr = Math.min(2, window.devicePixelRatio || 1); W = w; H = h; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); F = Math.max(W * .5, H * .82); }
    // Fun mode weather: lightning lights the whole place for a moment, and the torch flickers and stutters.
    const bolt = G.fun && G.bolt > 0 ? (G.bolt > .4 ? 1 : G.bolt / .4) * (Math.sin(G.bolt * 70) > -.3 ? 1 : .4) : 0;
    const flick = G.fun ? (1 - .05 * Math.sin(T * 19) - .03 * Math.sin(T * 7.3)) * (G.stutter > 0 ? .45 + .25 * Math.sin(T * 55) : 1) : 1;
    TINT = G.fun ? [.7, .84, 1] : [1, 1, 1]; FOG = G.fun ? [5 + 40 * bolt, 9 + 50 * bolt, 18 + 70 * bolt] : [0, 0, 0];
    const th = THEMES[G.site.id] || THEMES.office, range = G.fun ? FUN_RANGE : G.battery > 0 ? RANGE * (G.battery <= 20 ? .8 : 1) : DEAD_RANGE, reachR = bolt ? 11 : Math.ceil(range) + 1;
    const lit = d => Math.max(Math.pow(clamp(1 - d / range, 0, 1), 1.15) * flick, bolt * .5 * clamp(1 - d / 11, 0, 1));
    fx = Math.sin(cam.a); fy = -Math.cos(cam.a); rx = -fy; ry = fx; ex = cam.x - fx * BACK; ey = cam.y - fy * BACK;
    ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.fillStyle = css(FOG.map(Math.round)); ctx.fillRect(0, 0, W, H);
    const tx0 = Math.floor(cam.x), ty0 = Math.floor(cam.y), list = [];
    for (let ty = Math.max(0, ty0 - reachR); ty <= Math.min(GH - 1, ty0 + reachR); ty++) for (let tx = Math.max(0, tx0 - reachR); tx <= Math.min(GW - 1, tx0 + reachR); tx++) {
      const mx = tx + .5 - ex, my = ty + .5 - ey, d = Math.hypot(mx, my);
      if (d > reachR || mx * fx + my * fy < -1.3) continue;
      if (G.grid[ty][tx]) {
        for (let s = 0; s < 4; s++) {
          const nx = tx + DX[s], ny = ty + DY[s];
          if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || G.grid[ny][nx]) continue;
          const px = tx + .5 + DX[s] * .5, py = ty + .5 + DY[s] * .5;
          if ((ex - px) * DX[s] + (ey - py) * DY[s] > 0) list.push({ d: Math.hypot(px - ex, py - ey), t: 0, tx, ty, s, px, py });
        }
      } else {
        const k = lit(d);
        if (k > 0 || G.fun) {
          poly([[tx, ty, 0], [tx + 1, ty, 0], [tx + 1, ty + 1, 0], [tx, ty + 1, 0]], shade(th.floor[(tx + ty) & 1], k));
          poly([[tx, ty, 1], [tx + 1, ty, 1], [tx + 1, ty + 1, 1], [tx, ty + 1, 1]], shade(th.ceil, k * .8));
        }
        const key = K(tx, ty), door = G.doors.get(key), inc = G.incs.get(key), it = G.items.get(key);
        if (door) list.push({ d, t: 1, door });
        if (inc) list.push({ d, t: 2, inc });
        if (it) list.push({ d: d + .01, t: 3, it, tx, ty });
        const pile = G.fun && G.loot.get(key); if (pile) list.push({ d: d + .02, t: 5, pile, tx, ty });
      }
    }
    if (G.fun) {
      for (const c of G.creatures) { const d = Math.hypot(c.px - ex, c.py - ey); if (d < 12 && (d <= range || los(cam.x, cam.y, c.px, c.py))) list.push({ d, t: 4, c }); }
      for (const s of G.shots) list.push({ d: Math.hypot(s.x - ex, s.y - ey), t: 6, s });
    }
    list.sort((a, b) => b.d - a.d);
    for (const o of list) {
      const k = lit(o.d);
      if (o.t === 0) {
        const q = surface(o.px, o.py, DX[o.s], DY[o.s], k * (o.s & 1 ? .8 : 1));
        q(0, 0, 1, 1, th.wall);
        if (k > .08) th.deco(q, ((o.tx * 73856093) ^ (o.ty * 19349663) ^ (o.s * 83492791)) >>> 0);
        const m = G.mounts.get(K(o.tx + DX[o.s], o.ty + DY[o.s]) * 4 + ((o.s + 2) & 3)), glow = Math.max(k, .5);
        if (m && m.type === 'tag') { q(.39, .4, .61, .66, [40, 44, 56]); q(.42, .43, .58, .63, m.done ? [63, 207, 142] : [255, 225, 26], glow); q(.47, .5, .53, .56, [20, 24, 34], glow); }
        else if (m) { q(.2, .3, .8, .8, [40, 46, 60]); q(.23, .33, .77, .77, [232, 236, 244], glow); q(.23, .68, .77, .77, [10, 143, 79], glow);
          for (let i = 0; i < 3; i++) q(.28, .4 + i * .08, .72, .42 + i * .08, [120, 130, 150], glow); }
      } else if (o.t === 1) {
        const dr = o.door, mx = dr.x + .5, my = dr.y + .5;
        const q = dr.ew ? surface(mx, my, ex > mx ? 1 : -1, 0, k) : surface(mx, my, 0, ey > my ? 1 : -1, k);
        const kc = dr.key === null ? null : KEYS[dr.key][1], glow = Math.max(k, .45);
        if (dr.open) { q(0, 0, .1, 1, th.frame); q(.9, 0, 1, 1, th.frame); q(.1, .9, .9, 1, kc || th.frame, kc ? glow : k); }
        else { q(0, 0, 1, 1, th.frame); q(.1, 0, .9, .9, th.door); q(.58, .52, .8, .8, [18, 24, 40]); q(.16, .4, .22, .5, [210, 214, 222]);
          if (kc) { q(.1, .8, .9, .9, kc, glow); q(.14, .34, .3, .56, kc, glow); q(.2, .4, .24, .47, [16, 18, 24], glow); } }
      } else if (o.t === 2) {
        const a = clamp(k * 1.7, 0, 1), def = o.inc.def;
        if (o.inc.done) sprite(o.inc.x + .5, o.inc.y + .5, a, SPRITES.done);
        else { sprite(o.inc.x + .5, o.inc.y + .5, def.glow ? Math.max(a, .85) : a, SPRITES[def.kind] || SPRITES.bag, def.look); sprite(o.inc.x + .5, o.inc.y + .5, Math.max(a, .7), SPRITES.alert); }
      } else if (o.t === 3) sprite(o.tx + .5, o.ty + .5, clamp(k * 1.7, 0, 1), SPRITES[o.it.item], o.it.key);
      else if (o.t === 4) {             // the undead: a body lit like everything else, and eyes that show in the dark
        const c = o.c, fade = c.gone ? Math.max(0, 1 - c.gone / .6) : 1, a = clamp(k * 1.7, 0, 1);
        sprite(c.px, c.py, (c.kind === 'ghost' ? Math.max(a, .2) * .82 : c.kind === 'steve' ? Math.max(a, .3) : a) * fade, SPRITES[c.kind], c);
        if (!c.gone) sprite(c.px, c.py, 1, EYES[c.kind], c);
      }
      else if (o.t === 5) o.pile.slice(-3).forEach((t, i, all) => sprite(o.tx + .5, o.ty + .5, clamp(k * 1.7, 0, 1), SPRITES.onFloor, [t, (i - (all.length - 1) / 2) * .22]));
      else sprite(o.s.x, o.s.y, 1, SPRITES.inFlight, o.s);
    }
    if (G.fun) {
      for (let i = 0; i < 5; i++) {       // mist drifting along the floor
        const mx = ((i * .27 + T * (.012 + i * .004)) % 1.3 - .15) * W, my = H * (.68 + i * .06), r = W * (.22 + i * .03);
        ctx.save(); ctx.translate(mx, my); ctx.scale(1, .32);
        const m = ctx.createRadialGradient(0, 0, 0, 0, 0, r); m.addColorStop(0, 'rgba(150,190,210,.09)'); m.addColorStop(1, 'rgba(150,190,210,0)');
        ctx.fillStyle = m; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
      }
      const v = ctx.createRadialGradient(W / 2, H * .52, H * .14, W / 2, H * .52, Math.max(W, H) * .64);
      v.addColorStop(0, 'rgba(6,0,16,0)'); v.addColorStop(1, 'rgba(6,0,16,.9)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      if (bolt) { ctx.fillStyle = `rgba(190,210,255,${bolt * .13})`; ctx.fillRect(0, 0, W, H); }
      if (G.flash > 0) { ctx.fillStyle = `rgba(210,30,50,${G.flash * .55})`; ctx.fillRect(0, 0, W, H); }
      return;
    }
    // The torch: bright in the middle, falling away to the corners.
    const g = ctx.createRadialGradient(W / 2, H * .52, H * .18, W / 2, H * .52, Math.max(W, H) * .72);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, G.battery > 0 ? 'rgba(0,0,0,.72)' : 'rgba(0,0,0,.9)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  /* Things standing on the floor are flat cut-outs that always face you. Inside a sprite's drawing,
     (0, 0) is the middle of the tile at floor level, one unit is one tile, and up is negative y. */
  function sprite(wx, wy, alpha, fn, arg) {
    const dx = wx - ex, dy = wy - ey, z = dx * fx + dy * fy; if (z < .2 || alpha <= .01 || !fn) return;
    const S = F / z;
    ctx.save(); ctx.translate(W / 2 + (dx * rx + dy * ry) * S, H / 2 + EYE * S); ctx.scale(S, S); ctx.globalAlpha = alpha; ctx.lineCap = 'round';
    fn(ctx, arg); ctx.restore();
  }
  const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const E = (c, col, x, y, rx2, ry2) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx2, ry2, 0, 0, 7); c.fill(); };
  const P = (c, col, pts) => { c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
  const S = (c, col, lw, pts) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
  const halo = (c, y) => E(c, 'rgba(255,225,26,.13)', 0, y, .2, .16);
  const table = c => { R(c, '#3f4557', -.3, -.34, .6, .05); R(c, '#2c3140', -.27, -.3, .04, .3); R(c, '#2c3140', .23, -.3, .04, .3); };
  const drops = (c, col, x) => { for (let i = 0; i < 4; i++) { const t = (T * 1.3 + i * .25) % 1; R(c, col, x + (i % 2) * .05 - .03, -1 + t * .95, .014, .06); } };
  const sparks = (c, x, y) => { for (let i = 0; i < 5; i++) { const a = Math.floor(T * 14 + i * 3) * 2.4 + i, r = .05 + (Math.floor(T * 14) + i) % 3 * .03; S(c, '#ffe11a', .012, [[x, y], [x + Math.cos(a) * r, y + Math.sin(a) * r]]); } };

  const SPRITES = {
    /* The graveyard shift: the undead, and things lying on the floor or flying through the air. s is the creature. */
    ghost(c, s) {
      const b = Math.sin(T * 2 + s.ph) * .03, col = s.hit > 0 ? '#ffffff' : '#dbe9f2', w = Math.sin(T * 3 + s.ph) * .012;
      E(c, 'rgba(160,220,255,.1)', 0, -.52 + b, .34, .42);
      P(c, col, [[-.2, -.22 + b], [-.21, -.6 + b], [-.15, -.78 + b], [0, -.86 + b], [.15, -.78 + b], [.21, -.6 + b], [.2, -.22 + b],
        [.13 + w, -.31 + b], [.06, -.22 + b], [-.01 + w, -.31 + b], [-.08, -.22 + b], [-.14 + w, -.31 + b]]);
      P(c, col, [[-.2, -.56 + b], [-.3, -.46 + b + w], [-.2, -.44 + b]]); P(c, col, [[.2, -.56 + b], [.3, -.46 + b - w], [.2, -.44 + b]]);
      E(c, '#0b1020', -.07, -.66 + b, .034, .05); E(c, '#0b1020', .07, -.66 + b, .034, .05); E(c, '#0b1020', 0, -.53 + b, .03, .045);
    },
    shadow(c, s) {
      const col = s.hit > 0 ? '#8a7ab0' : '#0b0914';
      E(c, '#0008', 0, -.01, .16, .03);
      P(c, col, [[-.1, 0], [-.15, -.74], [-.06, -.8], [.06, -.8], [.15, -.74], [.1, 0]]);
      P(c, col, [[-.15, -.74], [-.24, -.22], [-.19, -.2], [-.11, -.6]]); P(c, col, [[.15, -.74], [.24, -.22], [.19, -.2], [.11, -.6]]);
      E(c, col, 0, -.87, .07, .085); P(c, col, [[-.1, -.86], [0, -.99], [.1, -.86]]);
    },
    zombie(c, s) {
      const skin = s.hit > 0 ? '#ffffff' : '#8fb36b', sway = Math.sin(T * 2 + s.ph) * .05;
      E(c, '#0006', 0, -.01, .17, .03);
      c.save(); c.rotate(sway);
      R(c, '#2a3140', -.09, -.42, .075, .42); R(c, '#2a3140', .015, -.42, .075, .42);
      P(c, '#c2478a', [[-.13, -.4], [-.15, -.7], [-.06, -.74], [.06, -.74], [.15, -.7], [.13, -.4]]); P(c, '#8f2f63', [[-.13, -.4], [-.07, -.47], [0, -.4], [.06, -.48], [.13, -.4]]);
      R(c, skin, -.21, -.7, .06, .26); R(c, skin, .15, -.7, .06, .26); R(c, '#ffe11a', -.21, -.5, .06, .022);
      const hx = s.headless ? .25 : 0, hy = s.headless ? -.42 : -.81;
      if (s.headless) R(c, '#5a1f2a', -.035, -.77, .07, .04);
      E(c, skin, hx, hy, .064, .074); P(c, '#3a2a20', [[hx - .065, hy - .02], [hx - .04, hy - .08], [hx + .05, hy - .075], [hx + .065, hy - .02]]);
      P(c, '#7a5cff', [[hx - .04, hy - .07], [hx + .01, hy - .19], [hx + .045, hy - .07]]); R(c, '#3d2c1c', hx - .03, hy + .03, .06, .014);
      c.restore();
    },
    steve(c, s) {
      const fl = s.hit > 0 ? '#ffffff' : '#e8ead8', b = Math.sin(T * 1.6) * .008;
      E(c, 'rgba(80,255,140,.11)', 0, -.52, .42, .56); E(c, '#0008', 0, -.01, .22, .035);
      R(c, '#10131c', -.12, -.4, .1, .4); R(c, '#10131c', .02, -.4, .1, .4);
      P(c, '#171c28', [[-.2, -.36], [-.25, -.72 + b], [-.11, -.8 + b], [.11, -.8 + b], [.25, -.72 + b], [.2, -.36]]);
      P(c, '#eef2fb', [[-.045, -.8 + b], [0, -.66 + b], [.045, -.8 + b]]); P(c, '#10131c', [[-.045, -.775 + b], [0, -.755 + b], [.045, -.775 + b], [.045, -.745 + b], [0, -.765 + b], [-.045, -.745 + b]]);
      R(c, '#222938', -.24, -.64 + b, .48, .09); E(c, fl, -.2, -.595 + b, .04, .04); E(c, fl, .2, -.595 + b, .04, .04);
      R(c, '#ffe11a', -.25, -.7 + b, .07, .03);
      E(c, fl, 0, -.9 + b, .075, .082); R(c, fl, -.05, -.86 + b, .1, .06);
      E(c, '#10131c', -.03, -.91 + b, .022, .026); E(c, '#10131c', .03, -.91 + b, .022, .026); P(c, '#10131c', [[-.008, -.875 + b], [0, -.895 + b], [.008, -.875 + b]]);
      R(c, '#10131c', -.04, -.848 + b, .08, .014); for (let i = -1; i <= 1; i++) R(c, fl, i * .02 - .003, -.848 + b, .006, .014);
      S(c, '#aeb6c4', .008, [[.075, -.9 + b], [.1, -.86 + b], [.085, -.82 + b], [.1, -.78 + b]]);
    },
    onFloor(c, [t, off]) { E(c, '#0006', off, -.01, .09, .02); E(c, 'rgba(255,225,26,.13)', off, -.1, .15, .12); c.translate(off, -.1); thing(c, t); },
    inFlight(c, s) { c.translate(0, -.5 - Math.sin(Math.min(1, s.far / 5) * Math.PI) * .12); c.rotate(T * 14); thing(c, s.item); },


    alert(c) { const y = Math.sin(T * 3) * .012; P(c, '#ffe11a', [[-.075, -.86 + y], [0, -.985 + y], [.075, -.86 + y]]); R(c, '#10131c', -.009, -.955 + y, .018, .05); R(c, '#10131c', -.009, -.895 + y, .018, .018); },
    done(c) { E(c, '#0006', 0, -.01, .1, .02); P(c, '#ffe11a', [[-.09, 0], [-.035, -.3], [.035, -.3], [.09, 0]]); P(c, '#10131c', [[-.035, -.08], [0, -.2], [.035, -.08]]); },
    key(c, i) {
      const col = css(KEYS[i][1]), y = -.3 + Math.sin(T * 2.2) * .02;
      E(c, '#0006', 0, -.02, .1, .025); halo(c, y);
      c.strokeStyle = col; c.lineWidth = .03; c.beginPath(); c.arc(-.08, y, .05, 0, 7); c.stroke();
      R(c, col, -.035, y - .015, .18, .03); R(c, col, .085, y, .024, .055); R(c, col, .125, y, .02, .04);
    },
    battery(c) { const y = -.2 + Math.sin(T * 2.2 + 1) * .015; E(c, '#0006', 0, -.02, .08, .02); halo(c, y); R(c, '#2b2f3a', -.045, y - .1, .09, .17); R(c, '#d9b44a', -.045, y - .1, .09, .05); R(c, '#cdd6e4', -.02, y - .125, .04, .025); },
    biscuit(c) { const y = -.16 + Math.sin(T * 2.2 + 2) * .015; E(c, '#0006', 0, -.02, .09, .02); halo(c, y); R(c, '#e2b76a', -.085, y - .05, .17, .1); R(c, '#c9963f', -.06, y - .028, .12, .012); R(c, '#c9963f', -.06, y + .012, .12, .012); },
    plan(c) { const y = -.18 + Math.sin(T * 2.2 + 3) * .015; E(c, '#0006', 0, -.02, .11, .02); halo(c, y); R(c, '#dfe8f5', -.11, y - .035, .22, .07); R(c, '#2f6fb5', -.07, y - .035, .02, .07); R(c, '#2f6fb5', .05, y - .035, .02, .07); },

    fire(c) {
      E(c, 'rgba(255,138,31,.16)', 0, -.45, .46, .42);
      table(c); R(c, '#b9c0cc', -.1, -.43, .2, .09); R(c, '#4a5060', -.06, -.435, .12, .012);
      [['#e5352b', .1, .3], ['#ff8a1f', .075, .23], ['#ffe11a', .045, .15]].forEach(([col, w, hgt], j) => {
        for (let i = -1; i <= 1; i++) { const x = i * .055, f = hgt * (1 + .25 * Math.sin(T * 11 + i * 2.1 + j)), sway = Math.sin(T * 7 + i + j) * .02;
          P(c, col, [[x - w * .6, -.43], [x - w * .5, -.43 - f * .5], [x + sway, -.43 - f], [x + w * .5, -.43 - f * .55], [x + w * .6, -.43]]); }
      });
    },
    person(c, look) {
      const hv = look === 'contractor';
      E(c, '#0006', 0, -.01, .16, .03);
      if (hv) { S(c, '#9aa3b5', .025, [[.2, 0], [.27, -.62]]); S(c, '#9aa3b5', .025, [[.38, 0], [.31, -.62]]); for (let i = 1; i < 4; i++) S(c, '#9aa3b5', .02, [[.21 + i * .016, -i * .15], [.37 - i * .016, -i * .15]]); }
      R(c, '#1d2233', -.085, -.42, .07, .42); R(c, '#1d2233', .015, -.42, .07, .42);
      P(c, hv ? '#ff8a1f' : '#2c3550', [[-.13, -.4], [-.15, -.7], [-.06, -.74], [.06, -.74], [.15, -.7], [.13, -.4]]);
      if (hv) { R(c, '#cdd6e4', -.14, -.56, .28, .03); } else { P(c, '#eef2fb', [[-.03, -.74], [0, -.6], [.03, -.74]]); R(c, '#b5341f', -.008, -.72, .016, .12); }
      R(c, hv ? '#ff8a1f' : '#2c3550', -.19, -.7, .055, .3); R(c, hv ? '#ff8a1f' : '#2c3550', .135, -.7, .055, .3);
      E(c, '#e0a878', 0, -.81, .062, .072);
      if (hv) { P(c, '#ffe11a', [[-.075, -.83], [-.06, -.9], [.06, -.9], [.075, -.83]]); } else { P(c, '#3a2a20', [[-.065, -.83], [-.05, -.89], [.05, -.89], [.065, -.83]]); R(c, '#e9edf5', .12, -.52, .11, .14); }
    },
    casualty(c, look) {
      E(c, '#0006', 0, -.01, .36, .04);
      if (look === 'ladder') { S(c, '#9aa3b5', .028, [[-.42, 0], [-.3, -.92]]); S(c, '#9aa3b5', .028, [[-.24, 0], [-.16, -.92]]); for (let i = 1; i < 6; i++) S(c, '#9aa3b5', .02, [[-.41 + i * .02, -i * .15], [-.235 + i * .013, -i * .15]]); }
      if (look === 'sitting') { R(c, '#1d2233', -.1, -.1, .4, .09); R(c, '#4a7aa3', -.14, -.4, .18, .32); E(c, '#b9c0bf', -.05, -.47, .06, .07); R(c, '#4a7aa3', -.06, -.3, .13, .05); return; }
      if (look === 'sleeping') { E(c, '#3d6a8a', -.04, -.09, .34, .09); E(c, '#2f546f', -.04, -.07, .3, .05); E(c, '#c58a5c', .28, -.1, .055, .055); R(c, '#5a4632', .2, -.05, .18, .05); return; }
      R(c, '#1d2233', -.12, -.1, .3, .08); R(c, '#ff8a1f', .12, -.13, .22, .12); E(c, '#e0a878', .39, -.07, .055, .055); R(c, '#ff8a1f', .2, -.04, .2, .04);
    },
    spill(c, look) {
      if (look === 'prints') { for (let i = 0; i < 5; i++) { E(c, '#6b4a2b', -.12 + (i % 2) * .22, -.02 - i * .02, .05, .014); } return; }
      const col = look === 'drum' ? '#9bd13c' : '#3b9eff';
      E(c, col, 0, -.03, .38, .06); E(c, '#ffffff55', -.1, -.04, .12, .015);
      if (look === 'drum') { R(c, '#2e5f9e', -.34, -.26, .34, .22); R(c, '#254d82', -.34, -.26, .03, .22); R(c, '#254d82', -.18, -.26, .03, .22); P(c, '#ffe11a', [[-.1, -.15], [-.05, -.22], [0, -.15], [-.05, -.08]]); E(c, col, .02, -.07, .05, .03); }
      else drops(c, col, 0);
    },
    bag(c, look) {
      E(c, '#0006', 0, -.01, .26, .03);
      if (look === 'pallet') { for (let i = 0; i < 2; i++) R(c, '#a07a4a', -.32, -.05 - i * .13, .64, .04); for (let i = 0; i < 3; i++) R(c, '#7d5d36', -.32 + i * .28, -.14, .08, .1); P(c, '#4a4f5c', [[.26, 0], [.26, -.9], [.4, -.9], [.4, 0]]); R(c, '#0a8f4f', .28, -.86, .1, .07); }
      else if (look === 'boxes') { R(c, '#b08a58', -.32, -.3, .3, .3); R(c, '#a37d4e', 0, -.26, .32, .26); R(c, '#bb9563', -.2, -.56, .32, .26); [[-.18, -.3, .3], [.15, -.26, .26], [-.05, -.56, .26]].forEach(([x, y, h2]) => R(c, '#e6d3a8', x, y, .03, h2)); }
      else if (look === 'wallet') { table(c); R(c, '#6b4226', -.08, -.4, .16, .06); R(c, '#4fd18b', -.03, -.42, .1, .025); R(c, '#e9edf5', .02, -.385, .05, .035); }
      else if (look === 'papers') { table(c); [[-.24, 0], [-.07, .02], [.08, -.01]].forEach(([x, dy]) => { R(c, '#eef2fb', x, -.375 + dy, .15, .035); R(c, '#8a93a6', x + .02, -.365 + dy, .1, .006); }); }
      else { P(c, '#3f5a3c', [[-.15, 0], [-.17, -.26], [-.1, -.36], [.1, -.36], [.17, -.26], [.15, 0]]); R(c, '#2f452d', -.09, -.2, .18, .14); S(c, '#23331f', .025, [[-.06, -.36], [-.06, -.44], [.06, -.44], [.06, -.36]]); }
    },
    panel(c, look) {
      E(c, '#0006', 0, -.01, .2, .03);
      if (look === 'lift') { R(c, '#3a3f4c', -.36, -.96, .72, .96); R(c, '#aeb6c4', -.31, -.9, .3, .9); R(c, '#aeb6c4', .01, -.9, .3, .9); R(c, '#10131c', -.006, -.9, .012, .9);
        R(c, '#1b1f2a', .38, -.56, .07, .14); E(c, Math.sin(T * 8) > 0 ? '#ff5a5a' : '#5a1f1f', .415, -.49, .018, .018); return; }
      if (look === 'drip') { R(c, '#e9edf5', -.2, -.06, .4, .05); for (let i = 0; i < 4; i++) R(c, '#10131c', -.16 + i * .09, -.05, .04, .02); E(c, '#3b9eff', .05, -.015, .3, .03); drops(c, '#8cc8ff', 0); sparks(c, -.05, -.07); return; }
      R(c, '#4a4f5c', -.025, -.5, .05, .5); R(c, '#b5341f', -.2, -.86, .4, .4); R(c, '#12291f', -.15, -.81, .3, .12); R(c, '#4fd18b', -.13, -.775, .16, .015);
      for (let i = 0; i < 4; i++) E(c, i === 1 ? (Math.sin(T * 9) > 0 ? '#ffb020' : '#5a3d10') : '#2a2f3a', -.12 + i * .08, -.6, .02, .02);
    },
    gas(c) {
      R(c, '#8a8f9a', -.5, -.14, 1, .05); R(c, '#b5341f', -.05, -.2, .1, .11); R(c, '#b5341f', -.09, -.24, .18, .03);
      for (let i = 0; i < 7; i++) { const t = (T * .22 + i / 7) % 1; E(c, `rgba(200,226,160,${.22 * (1 - t)})`, Math.sin(T * .8 + i * 2) * .16, -.2 - t * .7, .14 + t * .16, .08 + t * .06); }
    },
    machine(c, look) {
      E(c, '#0006', 0, -.01, .4, .04);
      if (look === 'forklift') { R(c, '#2a2f3a', -.32, -.92, .05, .92); R(c, '#2a2f3a', -.18, -.92, .05, .92); R(c, '#8a8f9a', -.46, -.66, .4, .035); R(c, '#e5b70f', -.12, -.42, .5, .34); R(c, '#2a2f3a', -.08, -.8, .04, .4); R(c, '#2a2f3a', .3, -.8, .04, .4); R(c, '#2a2f3a', -.1, -.82, .46, .04);
        E(c, '#10131c', -.02, -.07, .08, .08); E(c, '#10131c', .3, -.07, .08, .08); return; }
      R(c, '#3f5f4e', -.38, -.6, .76, .6); R(c, '#2f493c', -.38, -.6, .76, .06); R(c, '#10131c', -.3, -.5, .34, .34);
      c.save(); c.translate(-.13, -.33); c.rotate(T * 5); E(c, '#aeb6c4', 0, 0, .13, .13); for (let i = 0; i < 3; i++) { c.rotate(2.094); R(c, '#3a3f4c', -.012, -.12, .024, .12); } c.restore();
      P(c, '#ffe11a', [[.12, -.2], [.2, -.36], [.28, -.2]]); R(c, '#10131c', .192, -.31, .016, .06); R(c, '#e5352b', .12, -.5, .16, .05);
    },
    van(c) {
      E(c, '#0006', 0, -.01, .44, .04);
      P(c, '#7d8798', [[-.42, -.08], [-.42, -.5], [-.36, -.74], [.36, -.74], [.42, -.5], [.42, -.08]]);
      P(c, '#10151f', [[-.35, -.5], [-.31, -.69], [.31, -.69], [.35, -.5]]); R(c, '#3a3f4c', -.2, -.26, .4, .1); R(c, '#2a2f3a', -.42, -.14, .84, .06);
      E(c, '#56607a', -.31, -.3, .055, .04); E(c, '#56607a', .31, -.3, .055, .04); R(c, '#10131c', -.4, -.1, .12, .1); R(c, '#10131c', .28, -.1, .12, .1); R(c, '#e9edf5', -.08, -.12, .16, .035);
      for (let i = 0; i < 3; i++) { const t = (T * .5 + i / 3) % 1; E(c, `rgba(200,205,215,${.3 * (1 - t)})`, .46 + t * .1, -.05 - t * .2, .04 + t * .06, .03 + t * .05); }
    },
    cctv(c) {
      E(c, 'rgba(90,160,210,.14)', 0, -.56, .4, .3); table(c);
      R(c, '#1b1f2a', -.24, -.76, .48, .36); R(c, '#1d3a52', -.21, -.73, .42, .3); R(c, '#1b1f2a', -.04, -.4, .08, .06);
      S(c, '#7fb2d6', .012, [[-.21, -.5], [.21, -.5]]); for (let i = 0; i < 7; i++) S(c, '#7fb2d6', .008, [[-.18 + i * .06, -.5], [-.18 + i * .06, -.62]]);
      const b = Math.sin(T * 4) * .01; R(c, '#dfe8f5', -.06, -.66 + b, .03, .08); R(c, '#dfe8f5', .05, -.63 - b, .03, .08); R(c, 'rgba(255,255,255,.12)', -.21, -.73 + (T * .2 % 1) * .28, .42, .012);
    }
  };

  /* Eyes are drawn at full brightness over each of the undead, so they show in the dark before the rest does. */
  const EYES = {
    ghost(c, s) { const b = Math.sin(T * 2 + s.ph) * .03; E(c, '#9fe8ff', -.07, -.665 + b, .012, .018); E(c, '#9fe8ff', .07, -.665 + b, .012, .018); },
    shadow(c) { for (const x of [-.03, .03]) { E(c, 'rgba(255,59,48,.28)', x, -.87, .04, .03); E(c, '#ff3b30', x, -.87, .015, .011); } },
    zombie(c, s) { c.rotate(Math.sin(T * 2 + s.ph) * .05); const hx = s.headless ? .25 : 0, hy = s.headless ? -.42 : -.81; E(c, '#d7ff3b', hx - .025, hy - .005, .012, .012); E(c, '#d7ff3b', hx + .025, hy - .005, .012, .012); },
    steve(c) { const b = Math.sin(T * 1.6) * .008; for (const x of [-.03, .03]) { E(c, 'rgba(93,255,138,.3)', x, -.91 + b, .035, .035); E(c, '#5dff8a', x, -.91 + b, .012, .012); } }
  };

  document.addEventListener('keydown', e => {
    if (!G || G.mode !== 'patrol' || e.metaKey || e.ctrlKey || e.altKey || document.getElementById('lake') || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    let d = { arrowup: 'fwd', w: 'fwd', arrowdown: 'back', s: 'back', a: 'left', d: 'right', arrowleft: 'tl', q: 'tl', arrowright: 'tr', e: 'tr', ' ': 'use', r: 'call' }[k];
    if (G.cur) d = G.cur.ans ? (k === 'enter' || k === ' ' ? 'next' : null) : ('123'.includes(k) && k ? 'ans' : null);
    else if (k === 'enter') d = 'use';
    else if (G.fun) d = k === ' ' || k === 'f' ? 'fire' : k === 'r' ? null : d;
    if (!d) return;
    e.preventDefault(); act({ do: d, k: +k - 1 });
  });

  return { start, act, intro, _generate: generate, _reachable: reachable,
    _warp(x, y, dir) { G.x = x; G.y = y; G.dir = dir; cam = { x: x + .5, y: y + .5, a: dir * Math.PI / 2 }; anim = null; reveal(); refresh(); } };
})();
