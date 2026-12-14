// Ashen Banner — an original turn-based tactics game.
// A five-strong company holds three battlefields against the Ashen Host.
// Grid movement with terrain costs, attack ranges, counterattacks, a combat
// forecast, healing, experience and levels, and an enemy AI that picks its
// targets. Everything is drawn on one canvas; no assets, no network.
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;
const COLS = 11, ROWS = 8, TILE = 72;
const BX = 24, BY = 84;                 // board origin
const PX = BX + COLS * TILE + 24;       // side panel x
const PW = W - PX - 24;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let rngState = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rng() {
  rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const key = (x, y) => x + ',' + y;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// ---------------------------------------------------------------- terrain
// . plain  F forest  H hill  ~ water  # fort  = bridge  R road
const TERRAIN = {
  '.': { name: 'Plain', cost: 1, def: 0, avoid: 0 },
  'R': { name: 'Road', cost: 1, def: 0, avoid: 0 },
  'F': { name: 'Forest', cost: 2, def: 2, avoid: 15 },
  'H': { name: 'Hill', cost: 2, def: 1, avoid: 10 },
  '~': { name: 'River', cost: 99, def: 0, avoid: 0 },
  '#': { name: 'Fort', cost: 1, def: 3, avoid: 10, heal: 5 },
  '=': { name: 'Bridge', cost: 1, def: 0, avoid: 0 },
};

// ------------------------------------------------------------------ units
const CLASSES = {
  knight: { label: 'Knight', hp: 27, atk: 10, def: 6, mov: 4, rmin: 1, rmax: 1, crit: 8, weapon: 'sword', glyph: 'K' },
  archer: { label: 'Archer', hp: 19, atk: 9, def: 3, mov: 5, rmin: 2, rmax: 3, crit: 12, weapon: 'bow', glyph: 'A' },
  mage:   { label: 'Mage', hp: 17, atk: 12, def: 2, mov: 4, rmin: 1, rmax: 2, crit: 10, weapon: 'magic', glyph: 'M' },
  cleric: { label: 'Cleric', hp: 19, atk: 5, def: 3, mov: 5, rmin: 1, rmax: 2, crit: 0, weapon: 'staff', glyph: 'C', healer: true },
  scout:  { label: 'Scout', hp: 21, atk: 8, def: 4, mov: 6, rmin: 1, rmax: 1, crit: 28, weapon: 'sword', glyph: 'S' },
  raider: { label: 'Raider', hp: 22, atk: 9, def: 3, mov: 5, rmin: 1, rmax: 1, crit: 8, weapon: 'sword', glyph: 'r' },
  bowman: { label: 'Bowman', hp: 17, atk: 8, def: 2, mov: 5, rmin: 2, rmax: 3, crit: 10, weapon: 'bow', glyph: 'b' },
  hexer:  { label: 'Hexer', hp: 16, atk: 11, def: 1, mov: 4, rmin: 1, rmax: 2, crit: 10, weapon: 'magic', glyph: 'h' },
  brute:  { label: 'Brute', hp: 34, atk: 12, def: 5, mov: 3, rmin: 1, rmax: 1, crit: 5, weapon: 'sword', glyph: 'B' },
  captain:{ label: 'Ash Captain', hp: 38, atk: 13, def: 7, mov: 4, rmin: 1, rmax: 1, crit: 14, weapon: 'sword', glyph: '★' },
};

const COMPANY = [
  { name: 'Bram', cls: 'knight', color: '#3f6fb5', trim: '#d9e6f5' },
  { name: 'Wren', cls: 'archer', color: '#3e7d4e', trim: '#e4f0d8' },
  { name: 'Odile', cls: 'mage', color: '#6b4a9e', trim: '#e7dcf7' },
  { name: 'Sister Pell', cls: 'cleric', color: '#c8b06a', trim: '#fff6dd' },
  { name: 'Fenn', cls: 'scout', color: '#b5622e', trim: '#f7e3cf' },
];

const STAGES = [
  {
    title: 'I. The Ford at Ember Creek',
    brief: 'Raiders hold the far bank. Cross the bridge and drive them off.',
    map: [
      '....F..~.F.',
      '.F....H~...',
      '...FF..~.H.',
      '.R.....=...',
      '.R..F..~.F.',
      '.R.....~...',
      '..H..F.~.F.',
      '....#..~...',
    ],
    player: [[1, 3], [0, 4], [1, 5], [0, 2], [2, 6]],
    enemies: [
      ['raider', 8, 2], ['raider', 9, 4], ['bowman', 10, 1],
      ['raider', 8, 5], ['hexer', 10, 6], ['bowman', 9, 7],
    ],
  },
  {
    title: 'II. The Burned Orchard',
    brief: 'The Host waits among the blackened trees. Use the fort, mind the hexer.',
    map: [
      '.F..F...F..',
      '...F..H....',
      '.F....F..F.',
      '....##.....',
      '.H..##..F..',
      '...F....H..',
      '.F....F....',
      '....F...F..',
    ],
    player: [[0, 3], [1, 5], [0, 5], [1, 2], [2, 4]],
    enemies: [
      ['raider', 8, 3], ['brute', 9, 4], ['bowman', 10, 2], ['hexer', 10, 5],
      ['raider', 7, 6], ['raider', 8, 1], ['bowman', 10, 7],
    ],
  },
  {
    title: 'III. The Ashen Banner',
    brief: 'Their captain plants the banner on the hill. Break the Host for good.',
    map: [
      '..F....F...',
      '.H..FF...H.',
      '....H......',
      '.F...##..F.',
      '.....##....',
      '..H......F.',
      '.F..F...H..',
      '....#......',
    ],
    player: [[0, 3], [1, 5], [0, 4], [1, 2], [2, 6]],
    enemies: [
      ['captain', 9, 3], ['brute', 8, 4], ['hexer', 10, 1], ['bowman', 10, 6],
      ['raider', 7, 2], ['raider', 7, 5], ['hexer', 10, 4], ['raider', 8, 7],
    ],
  },
];

// ------------------------------------------------------------------ state
let screen = 'title';        // title | battle | clear | victory | defeat
let stageIdx = 0;
let grid = [];               // terrain chars [y][x]
let units = [];
let turn = 1;
let phase = 'player';        // player | enemy | anim
let selected = null;         // unit being ordered
let reachable = new Map();   // key -> {x,y,cost,from}
let mode = 'idle';           // idle | move | menu | target | heal-target
let hover = { x: -1, y: -1 };
let cursor = { x: 1, y: 3 };
let logLines = [];
let floaters = [];           // {x,y,text,color,t}
let projectiles = [];        // {x0,y0,x1,y1,t,kind,color}
let banner = null;           // {text, sub, t}
let animQueue = [];
let animTimer = 0;
let shake = 0;
let companyState = null;     // carried levels between stages
let kills = 0, losses = 0, startTurns = 0;
let buttons = [];            // {x,y,w,h,label,action,disabled}
let forecastUnit = null;
let timeMs = 0;

function log(msg) {
  logLines.unshift(msg);
  if (logLines.length > 5) logLines.pop();
}

function makeUnit(def, side, x, y, carried) {
  const c = CLASSES[def.cls];
  const u = {
    name: def.name, cls: def.cls, side, x, y,
    color: def.color || '#8a3324', trim: def.trim || '#f3d9c8',
    maxhp: c.hp, hp: c.hp, atk: c.atk, def: c.def, mov: c.mov,
    rmin: c.rmin, rmax: c.rmax, crit: c.crit, weapon: c.weapon,
    healer: !!c.healer, level: 1, xp: 0,
    acted: false, alive: true, flash: 0, bobSeed: rng() * 10,
    px: x, py: y, // render position (tiles, fractional while animating)
  };
  if (carried) {
    u.level = carried.level; u.xp = carried.xp;
    u.maxhp = carried.maxhp; u.atk = carried.atk; u.def = carried.def;
    u.hp = u.maxhp;
  }
  return u;
}

function loadStage(idx) {
  const st = STAGES[idx];
  grid = st.map.map(row => row.split(''));
  units = [];
  COMPANY.forEach((def, i) => {
    const [x, y] = st.player[i];
    const carried = companyState ? companyState[i] : null;
    units.push(makeUnit(def, 'player', x, y, carried));
  });
  st.enemies.forEach(([cls, x, y], i) => {
    const names = { raider: 'Raider', bowman: 'Bowman', hexer: 'Hexer', brute: 'Brute', captain: 'Varg, Ash Captain' };
    const u = makeUnit({ name: names[cls] + (cls === 'captain' ? '' : ' ' + (i + 1)), cls }, 'enemy', x, y);
    if (idx > 0) { u.maxhp += idx * 3; u.hp = u.maxhp; u.atk += idx; }
    units.push(u);
  });
  turn = 1; phase = 'player'; mode = 'idle'; selected = null;
  reachable = new Map(); floaters = []; projectiles = []; animQueue = [];
  screen = 'battle';
  banner = { text: st.title, sub: st.brief, t: 0 };
  log(st.title + ' — your move.');
  cursor = { x: units[0].x, y: units[0].y };
}

function newGame() {
  companyState = null; stageIdx = 0; kills = 0; losses = 0; startTurns = 0;
  logLines = [];
  loadStage(0);
}

const unitAt = (x, y) => units.find(u => u.alive && u.x === x && u.y === y) || null;
const terrainAt = (x, y) => TERRAIN[grid[y][x]];
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const players = () => units.filter(u => u.alive && u.side === 'player');
const enemies = () => units.filter(u => u.alive && u.side === 'enemy');

// --------------------------------------------------------------- movement
function computeReachable(unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, from: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const t = terrainAt(nx, ny);
      if (t.cost >= 99) continue;
      const occupant = unitAt(nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // cannot pass foes
      const cost = cur.cost + t.cost;
      if (cost > unit.mov) continue;
      const k = key(nx, ny);
      if (!best.has(k) || best.get(k).cost > cost) {
        const node = { x: nx, y: ny, cost, from: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // cannot stop on an occupied tile (except own start)
  for (const [k, node] of [...best]) {
    const occ = unitAt(node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

function pathTo(node) {
  const path = [];
  let cur = node;
  while (cur) { path.unshift({ x: cur.x, y: cur.y }); cur = cur.from; }
  return path;
}

function targetsFrom(unit, x, y, friendly) {
  return units.filter(u => {
    if (!u.alive || u === unit) return false;
    if (friendly ? u.side !== unit.side : u.side === unit.side) return false;
    const d = Math.abs(u.x - x) + Math.abs(u.y - y);
    return d >= unit.rmin && d <= unit.rmax;
  });
}

function damageOf(attacker, defender) {
  const t = terrainAt(defender.x, defender.y);
  const defPart = attacker.weapon === 'magic'
    ? Math.floor(defender.def / 2)
    : defender.def + t.def;
  return Math.max(1, attacker.atk - defPart);
}
function hitChance(attacker, defender) {
  const t = terrainAt(defender.x, defender.y);
  return clamp(92 - t.avoid - (defender.cls === 'scout' ? 8 : 0), 55, 98);
}
function canCounter(defender, attacker) {
  if (!defender.alive || defender.healer) return false;
  const d = dist(defender, attacker);
  return d >= defender.rmin && d <= defender.rmax;
}

// ----------------------------------------------------------------- combat
function addFloater(u, text, color) {
  floaters.push({ x: u.x, y: u.y, text, color, t: 0 });
}

function gainXp(unit, amount) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    unit.maxhp += ri(2, 4); unit.hp = Math.min(unit.maxhp, unit.hp + 6);
    unit.atk += ri(1, 2); if (rng() < 0.6) unit.def += 1;
    addFloater(unit, 'LEVEL ' + unit.level + '!', '#ffd75e');
    log(unit.name + ' reaches level ' + unit.level + '!');
    sfx.levelup();
  }
}

function strike(attacker, defender, isCounter) {
  const hit = rng() * 100 < hitChance(attacker, defender);
  const crit = hit && rng() * 100 < attacker.crit;
  if (attacker.weapon === 'bow') sfx.bow();
  else if (attacker.weapon === 'magic') sfx.magic();
  else sfx.sword();
  if (attacker.weapon !== 'sword') {
    projectiles.push({
      x0: attacker.x, y0: attacker.y, x1: defender.x, y1: defender.y,
      t: 0, kind: attacker.weapon, color: attacker.side === 'player' ? '#ffe9a8' : '#ff9a7a',
    });
  }
  if (!hit) {
    addFloater(defender, 'MISS', '#cfd6dd');
    log(attacker.name + (isCounter ? ' counters' : ' attacks') + ' ' + defender.name + ' — missed!');
    sfx.miss();
    return;
  }
  let dmg = damageOf(attacker, defender) + ri(0, 2);
  if (crit) dmg = Math.floor(dmg * 1.8);
  defender.hp -= dmg;
  defender.flash = 1;
  shake = Math.max(shake, crit ? 7 : 3);
  addFloater(defender, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffb13d' : '#ff6b57');
  log(attacker.name + (isCounter ? ' counters' : ' hits') + ' ' + defender.name +
      ' for ' + dmg + (crit ? ' (critical!)' : '') + '.');
  if (crit) sfx.crit(); else sfx.hurt();
  gainXp(attacker, 18);
  if (defender.hp <= 0) {
    defender.hp = 0; defender.alive = false;
    addFloater(defender, 'FALLEN', '#ffffff');
    log(defender.name + ' has fallen!');
    sfx.death();
    if (defender.side === 'enemy') { kills++; gainXp(attacker, 42); }
    else losses++;
  }
}

function resolveAttack(attacker, defender, done) {
  strike(attacker, defender, false);
  setTimeout(() => {
    if (canCounter(defender, attacker)) strike(defender, attacker, true);
    setTimeout(() => { checkEnd(); if (done) done(); }, 420);
  }, 480);
}

function resolveHeal(healer, ally, done) {
  const amount = Math.min(ally.maxhp - ally.hp, 10 + healer.level * 2);
  ally.hp += amount;
  addFloater(ally, '+' + amount, '#8fe388');
  log(healer.name + ' mends ' + ally.name + ' for ' + amount + '.');
  sfx.heal();
  gainXp(healer, 26);
  setTimeout(() => { if (done) done(); }, 420);
}

function checkEnd() {
  if (screen !== 'battle') return true;
  if (enemies().length === 0) {
    startTurns += turn;
    if (stageIdx >= STAGES.length - 1) {
      screen = 'victory'; sfx.victory();
      banner = { text: 'THE BANNER FALLS', sub: 'The Ashen Host is broken. The company stands.', t: 0 };
    } else {
      screen = 'clear'; sfx.victory();
      banner = { text: 'BATTLE WON', sub: STAGES[stageIdx].title + ' is yours. The company rests and mends.', t: 0 };
    }
    companyState = COMPANY.map((def, i) => {
      const u = units.find(x => x.side === 'player' && x.name === def.name);
      return u && u.alive
        ? { level: u.level, xp: u.xp, maxhp: u.maxhp, atk: u.atk, def: u.def }
        : { level: 1, xp: 0, maxhp: CLASSES[def.cls].hp, atk: CLASSES[def.cls].atk, def: CLASSES[def.cls].def };
    });
    return true;
  }
  if (players().length === 0) {
    screen = 'defeat'; sfx.defeat();
    banner = { text: 'THE COMPANY FALLS', sub: 'Ash settles over the field. Press R to try again.', t: 0 };
    return true;
  }
  return false;
}

// -------------------------------------------------------------------- AI
function enemyPlan(unit) {
  const reach = computeReachable(unit);
  let best = null;
  for (const node of reach.values()) {
    for (const target of targetsFrom(unit, node.x, node.y, false)) {
      const dmg = damageOf(unit, target);
      const killBonus = dmg >= target.hp ? 60 : 0;
      const counterRisk = canCounter(target, { ...unit, x: node.x, y: node.y })
        ? damageOf(target, { ...unit, x: node.x, y: node.y }) * 0.7 : 0;
      const weakBonus = (target.maxhp - target.hp) * 0.4;
      const score = dmg * 3 + killBonus + weakBonus - counterRisk + rng() * 2;
      if (!best || score > best.score) best = { node, target, score };
    }
  }
  if (best) return best;
  // no attack available: advance on the nearest player, preferring cover
  let bestNode = null, bestScore = -1e9;
  for (const node of reach.values()) {
    const nearest = Math.min(...players().map(p => Math.abs(p.x - node.x) + Math.abs(p.y - node.y)));
    const cover = terrainAt(node.x, node.y).def * 1.5 + terrainAt(node.x, node.y).avoid * 0.05;
    const score = -nearest * 4 + cover + rng();
    if (score > bestScore) { bestScore = score; bestNode = node; }
  }
  return { node: bestNode, target: null, score: 0 };
}

function animateMove(unit, path, done) {
  if (!path || path.length <= 1) { if (done) done(); return; }
  let i = 1;
  sfx.move();
  const step = () => {
    if (i >= path.length) {
      unit.px = unit.x; unit.py = unit.y;
      if (done) done();
      return;
    }
    const from = { x: unit.px, y: unit.py };
    const to = path[i++];
    const t0 = performance.now();
    const tick = (now) => {
      const k = clamp((now - t0) / 130, 0, 1);
      unit.px = from.x + (to.x - from.x) * k;
      unit.py = from.y + (to.y - from.y) * k;
      if (k < 1) requestAnimationFrame(tick);
      else step();
    };
    requestAnimationFrame(tick);
  };
  step();
}

function runEnemyPhase() {
  phase = 'enemy'; mode = 'idle'; selected = null;
  banner = { text: 'ENEMY PHASE', sub: 'The Ashen Host moves…', t: 0 };
  sfx.enemyTurn();
  const queue = enemies().slice();
  const next = () => {
    if (checkEnd()) return;
    const unit = queue.shift();
    if (!unit) { startPlayerPhase(); return; }
    if (!unit.alive) { next(); return; }
    const plan = enemyPlan(unit);
    const path = plan.node ? pathTo(plan.node) : null;
    if (plan.node) { unit.x = plan.node.x; unit.y = plan.node.y; }
    animateMove(unit, path, () => {
      if (plan.target && plan.target.alive) {
        resolveAttack(unit, plan.target, () => setTimeout(next, 260));
      } else {
        setTimeout(next, 200);
      }
    });
  };
  setTimeout(next, 750);
}

function startPlayerPhase() {
  turn++;
  phase = 'player'; mode = 'idle'; selected = null;
  for (const u of units) {
    u.acted = false;
    const t = terrainAt(u.x, u.y);
    if (u.alive && t.heal && u.hp < u.maxhp) {
      const amount = Math.min(t.heal, u.maxhp - u.hp);
      u.hp += amount;
      addFloater(u, '+' + amount, '#8fe388');
    }
  }
  banner = { text: 'TURN ' + turn, sub: 'Your company awaits orders.', t: 0 };
  sfx.turn();
  log('— Turn ' + turn + ' —');
}

function endPlayerTurn() {
  if (phase !== 'player' || screen !== 'battle') return;
  selected = null; mode = 'idle'; reachable = new Map();
  runEnemyPhase();
}

function finishUnit(unit) {
  unit.acted = true;
  selected = null; mode = 'idle'; reachable = new Map(); forecastUnit = null;
  if (!checkEnd() && players().every(u => u.acted)) {
    log('All units have acted.');
    setTimeout(endPlayerTurn, 450);
  }
}

// ---------------------------------------------------------------- drawing
function tileCenter(x, y) { return { cx: BX + x * TILE + TILE / 2, cy: BY + y * TILE + TILE / 2 }; }

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function drawTerrain() {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = grid[y][x];
      const px = BX + x * TILE, py = BY + y * TILE;
      const v = hash2(x, y);
      let base = (x + y) % 2 ? '#7d8f4e' : '#86995a';
      if (ch === '~') base = '#2e5f7a';
      if (ch === 'R') base = '#a98d5f';
      if (ch === '#') base = '#8d8578';
      if (ch === '=') base = '#7a5c3e';
      ctx.fillStyle = base;
      ctx.fillRect(px, py, TILE, TILE);
      // speckle
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let i = 0; i < 5; i++) {
        const sx = px + hash2(x * 9 + i, y * 7) * (TILE - 6);
        const sy = py + hash2(x * 5, y * 11 + i) * (TILE - 6);
        ctx.fillRect(sx, sy, 4, 2);
      }
      if (ch === 'F') drawTree(px + TILE / 2, py + TILE / 2, 1, v);
      if (ch === 'H') drawHill(px, py, v);
      if (ch === '~') drawWater(px, py, v);
      if (ch === '#') drawFort(px, py);
      if (ch === '=') drawBridge(px, py);
      ctx.strokeStyle = 'rgba(30,24,12,0.25)';
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  ctx.strokeStyle = '#2c1f10';
  ctx.lineWidth = 3;
  ctx.strokeRect(BX - 1.5, BY - 1.5, COLS * TILE + 3, ROWS * TILE + 3);
  ctx.lineWidth = 1;
}

function drawTree(cx, cy, s, v) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 20 * s, 20 * s, 7 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a4028';
  ctx.fillRect(cx - 3 * s, cy + 6 * s, 6 * s, 16 * s);
  const greens = ['#2f5d33', '#38693c', '#2a5230'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.arc(cx + (i - 1) * 11 * s, cy - 4 * s - (i === 1 ? 10 * s : 0), (17 - i * 2) * s, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,240,190,0.25)';
  ctx.beginPath(); ctx.arc(cx - 7 * s, cy - 16 * s, 6 * s, 0, 7); ctx.fill();
  if (v > 0.7) { ctx.fillStyle = '#c94f38'; ctx.beginPath(); ctx.arc(cx + 8 * s, cy - 2 * s, 3, 0, 7); ctx.fill(); }
}

function drawHill(px, py, v) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(px + 36, py + 54, 28, 8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#9a8a68';
  ctx.beginPath();
  ctx.moveTo(px + 8, py + 56); ctx.lineTo(px + 36, py + 16); ctx.lineTo(px + 64, py + 56);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b3a37e';
  ctx.beginPath();
  ctx.moveTo(px + 36, py + 16); ctx.lineTo(px + 64, py + 56); ctx.lineTo(px + 36, py + 56);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8e2d2';
  ctx.beginPath();
  ctx.moveTo(px + 29, py + 27); ctx.lineTo(px + 36, py + 16); ctx.lineTo(px + 43, py + 27);
  ctx.lineTo(px + 39, py + 24); ctx.lineTo(px + 36, py + 29); ctx.lineTo(px + 33, py + 24);
  ctx.closePath(); ctx.fill();
}

function drawWater(px, py, v) {
  const t = timeMs / 900 + v * 6;
  ctx.strokeStyle = 'rgba(190,225,245,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const yy = py + 16 + i * 20 + Math.sin(t + i) * 2;
    ctx.beginPath();
    ctx.moveTo(px + 8, yy);
    ctx.quadraticCurveTo(px + 24, yy - 5, px + 38, yy);
    ctx.quadraticCurveTo(px + 52, yy + 5, px + 64, yy);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}

function drawFort(px, py) {
  ctx.fillStyle = '#7c7466';
  ctx.fillRect(px + 8, py + 14, TILE - 16, TILE - 24);
  ctx.fillStyle = '#948b7a';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 15, py + 6, 9, 12);
  ctx.fillStyle = '#4c4438';
  ctx.fillRect(px + 29, py + 38, 14, 24);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.strokeRect(px + 8.5, py + 14.5, TILE - 17, TILE - 25);
  ctx.fillStyle = '#b3402e';
  ctx.beginPath();
  ctx.moveTo(px + 36, py + 6); ctx.lineTo(px + 50, py + 10); ctx.lineTo(px + 36, py + 15);
  ctx.closePath(); ctx.fill();
}

function drawBridge(px, py) {
  ctx.fillStyle = '#2e5f7a';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(px, py + 12, TILE, TILE - 24);
  ctx.strokeStyle = 'rgba(60,40,20,0.7)';
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath(); ctx.moveTo(px + i * 18, py + 12); ctx.lineTo(px + i * 18, py + TILE - 12); ctx.stroke();
  }
  ctx.fillStyle = '#6e5233';
  ctx.fillRect(px, py + 8, TILE, 5);
  ctx.fillRect(px, py + TILE - 13, TILE, 5);
}

function drawHighlights() {
  if (mode === 'move' && selected) {
    for (const node of reachable.values()) {
      const px = BX + node.x * TILE, py = BY + node.y * TILE;
      const isStart = node.x === selected.x && node.y === selected.y;
      ctx.fillStyle = isStart ? 'rgba(255,215,94,0.4)' : 'rgba(70,140,255,0.38)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = isStart ? '#ffd75e' : 'rgba(160,200,255,0.9)';
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
    // attack-range preview from hovered reachable tile
    const hn = reachable.get(key(hover.x, hover.y));
    if (hn && selected && !selected.healer) {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = Math.abs(x - hn.x) + Math.abs(y - hn.y);
        if (d >= selected.rmin && d <= selected.rmax) {
          ctx.fillStyle = 'rgba(255,80,60,0.20)';
          ctx.fillRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4);
        }
      }
    }
  }
  if ((mode === 'target' || mode === 'heal-target') && selected) {
    const foes = targetsFrom(selected, selected.x, selected.y, mode === 'heal-target');
    for (const f of foes) {
      const px = BX + f.x * TILE, py = BY + f.y * TILE;
      const pulse = 0.5 + Math.sin(timeMs / 160) * 0.25;
      ctx.strokeStyle = mode === 'heal-target' ? `rgba(120,255,140,${pulse + 0.4})` : `rgba(255,70,50,${pulse + 0.4})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.lineWidth = 1;
    }
  }
  // cursor
  if (inBoard(cursor.x, cursor.y) && phase === 'player' && screen === 'battle') {
    const px = BX + cursor.x * TILE, py = BY + cursor.y * TILE;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 2;
    const L = 14;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 3, cy + dy * (3 + L));
      ctx.lineTo(cx + dx * 3, cy + dy * 3);
      ctx.lineTo(cx + dx * (3 + L), cy + dy * 3);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
}

function drawUnit(u) {
  const { cx, cy } = tileCenter(u.px, u.py);
  const bob = Math.sin(timeMs / 420 + u.bobSeed) * 1.6;
  const dim = u.side === 'player' && u.acted && phase === 'player';
  ctx.save();
  if (dim) ctx.globalAlpha = 0.45;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 21, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? '#7db4ff' : '#ff7a5e';
  ctx.lineWidth = selected === u ? 3.5 : 2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 22, 8, 0, 0, 7); ctx.stroke();
  ctx.lineWidth = 1;
  const flash = u.flash > 0;
  const body = flash ? '#ffffff' : u.color;
  const trim = flash ? '#ffd0c0' : u.trim;
  // cloak / body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 24);
  ctx.quadraticCurveTo(cx - 17, cy - 6, cx - 8, cy - 14);
  ctx.lineTo(cx + 8, cy - 14);
  ctx.quadraticCurveTo(cx + 17, cy - 6, cx + 15, cy + 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy - 14); ctx.lineTo(cx + 8, cy - 14); ctx.lineTo(cx, cy + 4);
  ctx.closePath(); ctx.fill();
  // belt
  ctx.fillStyle = 'rgba(40,26,14,0.85)';
  ctx.fillRect(cx - 13, cy + 8, 26, 4);
  ctx.fillStyle = '#e8b34b';
  ctx.fillRect(cx - 3, cy + 8, 6, 4);
  // head
  ctx.fillStyle = flash ? '#fff' : '#eec39a';
  ctx.beginPath(); ctx.arc(cx, cy - 22 + bob * 0.4, 10, 0, 7); ctx.fill();
  drawHeadgear(u, cx, cy - 22 + bob * 0.4, body, trim);
  drawWeapon(u, cx, cy, body);
  // eyes
  ctx.fillStyle = '#2a1c10';
  ctx.fillRect(cx - 5, cy - 23 + bob * 0.4, 2.4, 3);
  ctx.fillRect(cx + 3, cy - 23 + bob * 0.4, 2.4, 3);
  ctx.restore();
  // hp bar
  const bw = 46, bx = cx - bw / 2, by = cy - 44;
  ctx.fillStyle = 'rgba(10,8,4,0.75)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
  const frac = clamp(u.hp / u.maxhp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8b34b' : '#e05240';
  ctx.fillRect(bx, by, bw * frac, 6);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(u.hp + '', cx, by - 3);
  if (u.side === 'player' && u.level > 1) {
    ctx.fillStyle = '#ffd75e';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText('Lv' + u.level, cx + 26, by + 6);
  }
}

function drawHeadgear(u, cx, cy, body, trim) {
  ctx.fillStyle = body;
  if (u.cls === 'knight' || u.cls === 'captain' || u.cls === 'brute') {
    ctx.beginPath(); ctx.arc(cx, cy - 1, 11, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11, cy - 2, 22, 4);
    ctx.fillStyle = u.cls === 'captain' ? '#e8b34b' : trim;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 18); ctx.quadraticCurveTo(cx + 10, cy - 12, cx + 8, cy - 4);
    ctx.quadraticCurveTo(cx + 3, cy - 9, cx, cy - 10);
    ctx.closePath(); ctx.fill();
  } else if (u.cls === 'mage' || u.cls === 'hexer') {
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 4); ctx.lineTo(cx + 3, cy - 26); ctx.lineTo(cx + 13, cy - 4);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 15, cy - 6, 30, 4);
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(cx + 3, cy - 26, 3, 0, 7); ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.strokeStyle = trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy - 3, 11, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = '#fff2cf';
    ctx.fillRect(cx - 2, cy - 20, 4, 10); ctx.fillRect(cx - 5, cy - 17, 10, 4);
  } else if (u.cls === 'archer' || u.cls === 'bowman' || u.cls === 'scout') {
    ctx.beginPath(); ctx.arc(cx, cy - 2, 11, Math.PI, 0); ctx.fill();
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(cx + 6, cy - 12); ctx.quadraticCurveTo(cx + 16, cy - 18, cx + 18, cy - 10);
    ctx.quadraticCurveTo(cx + 11, cy - 8, cx + 7, cy - 6);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(cx, cy - 3, 10.5, Math.PI, 0); ctx.fill();
  }
}

function drawWeapon(u, cx, cy, body) {
  ctx.save();
  if (u.weapon === 'sword') {
    ctx.translate(cx + 16, cy + 2);
    ctx.rotate(-0.6);
    ctx.fillStyle = '#d7dde6';
    ctx.fillRect(-2, -26, 4.5, 26);
    ctx.beginPath(); ctx.moveTo(-2, -26); ctx.lineTo(0.2, -33); ctx.lineTo(2.5, -26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8b34b'; ctx.fillRect(-6, -1, 12, 3.5);
    ctx.fillStyle = '#5a4028'; ctx.fillRect(-1.6, 2.5, 3.2, 8);
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(cx + 15, cy - 4, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.2;
    const ex = cx + 15 + Math.cos(1.25) * 17, ey = cy - 4 + Math.sin(1.25) * 17;
    const ex2 = cx + 15 + Math.cos(-1.25) * 17, ey2 = cy - 4 + Math.sin(-1.25) * 17;
    ctx.beginPath(); ctx.moveTo(ex2, ey2); ctx.lineTo(cx + 8, cy - 4); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.lineWidth = 1;
  } else {
    // staff
    ctx.strokeStyle = '#6e5233'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 22); ctx.lineTo(cx + 17, cy - 24); ctx.stroke();
    ctx.lineWidth = 1;
    const glow = u.healer ? '#9fe8a8' : (u.side === 'player' ? '#b79aff' : '#ff8a6b');
    ctx.fillStyle = glow;
    ctx.shadowColor = glow; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(cx + 17, cy - 27, 5.5, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function panelBox(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(36,26,16,0.94)';
  ctx.strokeStyle = '#8a6a3e';
  ctx.lineWidth = 1.5;
  roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 1;
  if (title) {
    ctx.fillStyle = '#e8b34b';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(title.toUpperCase(), x + 14, y + 22);
    ctx.strokeStyle = 'rgba(232,179,75,0.35)';
    ctx.beginPath(); ctx.moveTo(x + 14, y + 30); ctx.lineTo(x + w - 14, y + 30); ctx.stroke();
  }
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHeader() {
  ctx.fillStyle = '#241a10';
  ctx.fillRect(0, 0, W, 64);
  ctx.strokeStyle = '#8a6a3e';
  ctx.beginPath(); ctx.moveTo(0, 64.5); ctx.lineTo(W, 64.5); ctx.stroke();
  ctx.fillStyle = '#b3402e';
  ctx.beginPath();
  ctx.moveTo(28, 12); ctx.lineTo(28, 52); ctx.lineWidth = 3;
  ctx.strokeStyle = '#e8b34b'; ctx.stroke(); ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(28, 14); ctx.lineTo(58, 21); ctx.lineTo(28, 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e2bb';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('ASHEN BANNER', 70, 40);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText(STAGES[stageIdx].title, 300, 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f3e2bb';
  ctx.font = 'bold 19px Georgia, serif';
  const phaseText = screen !== 'battle' ? '' :
    phase === 'player' ? 'Your phase' : 'Enemy phase';
  ctx.fillText('Turn ' + turn + (phaseText ? '  ·  ' + phaseText : ''), W - 28, 30);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('Company ' + players().length + '  ·  Host ' + enemies().length +
               '  ·  Foes felled ' + kills, W - 28, 52);
}

function drawUnitCard(u, x, y, w) {
  const c = CLASSES[u.cls];
  ctx.fillStyle = u.color;
  ctx.beginPath(); ctx.arc(x + 22, y + 24, 17, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(c.glyph, x + 22, y + 30);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3e2bb';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(u.name, x + 48, y + 20);
  ctx.font = '14px Georgia, serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText(c.label + ' · Lv ' + u.level + (u.side === 'player' ? ' · XP ' + u.xp + '/100' : ''), x + 48, y + 40);
  // hp
  const bw = w - 28;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x + 14, y + 52, bw, 13);
  const frac = clamp(u.hp / u.maxhp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8b34b' : '#e05240';
  ctx.fillRect(x + 14, y + 52, bw * frac, 13);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('HP ' + u.hp + ' / ' + u.maxhp, x + 14 + bw / 2, y + 62);
  ctx.textAlign = 'left';
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#e6d3ab';
  const range = u.rmin === u.rmax ? '' + u.rmin : u.rmin + '–' + u.rmax;
  ctx.fillText('Atk ' + u.atk + '   Def ' + u.def + '   Move ' + u.mov +
               '   Range ' + range + '   Crit ' + u.crit + '%', x + 14, y + 88);
  const t = terrainAt(u.x, u.y);
  ctx.fillStyle = '#a8c69a';
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText('On ' + t.name + (t.def ? ' (+' + t.def + ' def' : '') +
               (t.avoid ? ', +' + t.avoid + ' avoid' : '') + (t.def || t.avoid ? ')' : '') +
               (t.heal ? ' — mends ' + t.heal + ' HP a turn' : ''), x + 14, y + 110);
}

function drawForecast(attacker, defender, x, y, w) {
  panelBox(x, y, w, 118, 'Combat forecast');
  const dmg = damageOf(attacker, defender);
  const hit = hitChance(attacker, defender);
  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#f3e2bb';
  ctx.fillText(attacker.name + '  →  ' + defender.name, x + 14, y + 56);
  ctx.fillStyle = '#ffb59d';
  ctx.fillText('Damage ' + dmg + '–' + (dmg + 2) + '   Hit ' + hit + '%   Crit ' + attacker.crit + '%', x + 14, y + 80);
  ctx.font = '14px Georgia, serif';
  if (canCounter(defender, attacker)) {
    const cd = damageOf(defender, attacker);
    ctx.fillStyle = '#ff9a7a';
    ctx.fillText('Counter: ' + cd + '–' + (cd + 2) + ' dmg, ' + hitChance(defender, attacker) + '% hit', x + 14, y + 102);
  } else {
    ctx.fillStyle = '#a8c69a';
    ctx.fillText(defender.healer ? 'No counterattack (healer).' : 'No counterattack — out of their range.', x + 14, y + 102);
  }
}

function addButton(x, y, w, h, label, action, disabled = false, hot = false) {
  buttons.push({ x, y, w, h, label, action, disabled });
  ctx.fillStyle = disabled ? 'rgba(80,66,48,0.6)' : hot ? '#8a3b26' : '#4a3820';
  ctx.strokeStyle = disabled ? '#5c4c34' : '#c99a52';
  roundRect(x, y, w, h, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = disabled ? '#9a8a6e' : '#f7ead0';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
  ctx.textAlign = 'left';
}

function drawPanel() {
  buttons = [];
  const x = PX, w = PW;
  let y = BY;
  const focus = forecastUnit || selected ||
    (inBoard(cursor.x, cursor.y) ? unitAt(cursor.x, cursor.y) : null);
  panelBox(x, y, w, 146, focus ? 'Unit' : 'Orders');
  if (focus) drawUnitCard(focus, x, y + 26, w);
  else {
    ctx.fillStyle = '#e6d3ab';
    ctx.font = '16px Georgia, serif';
    const lines = screen !== 'battle' ? ['The battle is decided.', 'Levels and wounds carry on', 'to the next field.'] : phase === 'player'
      ? ['Select a company unit (blue ring).', 'Blue tiles are its move; red shows', 'where it can strike from there.']
      : ['The Ashen Host is moving…', 'Hold the line.'];
    lines.forEach((s, i) => ctx.fillText(s, x + 16, y + 66 + i * 24));
  }
  y += 158;

  if (mode === 'target' && selected && forecastUnit && forecastUnit.side === 'enemy') {
    drawForecast(selected, forecastUnit, x, y, w);
    y += 130;
  } else if (mode === 'menu' && selected) {
    panelBox(x, y, w, 118, selected.name + ' — choose');
    const foes = targetsFrom(selected, selected.x, selected.y, false);
    const allies = selected.healer
      ? targetsFrom(selected, selected.x, selected.y, true).filter(a => a.hp < a.maxhp) : [];
    addButton(x + 14, y + 44, (w - 42) / 2, 40,
      selected.healer ? '✚ Heal' : '⚔ Attack',
      () => { mode = selected.healer ? 'heal-target' : 'target'; sfx.select(); },
      selected.healer ? allies.length === 0 : foes.length === 0, true);
    addButton(x + 28 + (w - 42) / 2, y + 44, (w - 42) / 2, 40, 'Wait',
      () => finishUnit(selected));
    ctx.fillStyle = '#c9a86a';
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillText(selected.healer
      ? (allies.length ? allies.length + ' wounded ally in reach.' : 'No wounded ally in reach.')
      : (foes.length ? foes.length + ' foe' + (foes.length > 1 ? 's' : '') + ' in range — click one.' : 'No foe in range.'),
      x + 14, y + 104);
    y += 130;
  } else if (mode === 'target' || mode === 'heal-target') {
    panelBox(x, y, w, 84, mode === 'target' ? 'Choose a target' : 'Choose an ally');
    ctx.fillStyle = '#e6d3ab';
    ctx.font = '15px Georgia, serif';
    ctx.fillText(mode === 'target' ? 'Click a red-ringed foe to strike.' : 'Click a green-ringed ally to mend.',
                 x + 14, y + 58);
    y += 96;
  }

  // turn order strip
  panelBox(x, y, w, 92, 'Turn order');
  const order = [...players(), ...enemies()];
  order.forEach((u, i) => {
    const cx = x + 30 + i * 34, cy = y + 58;
    ctx.save();
    if (u.side === 'player' && u.acted) ctx.globalAlpha = 0.35;
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 7); ctx.fill();
    ctx.strokeStyle = u.side === 'player' ? '#7db4ff' : '#ff7a5e';
    ctx.lineWidth = selected === u ? 3 : 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 7); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(CLASSES[u.cls].glyph, cx, cy + 5);
    ctx.restore();
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c9a86a';
  ctx.font = '12px Georgia, serif';
  ctx.fillText('company first, then the Host', x + 14, y + 84);
  y += 104;

  // log
  panelBox(x, y, w, 118, 'Battle log');
  ctx.font = '14px Georgia, serif';
  logLines.slice(0, 4).forEach((s, i) => {
    ctx.fillStyle = i === 0 ? '#f3e2bb' : 'rgba(230,211,171,' + (0.75 - i * 0.16) + ')';
    ctx.fillText(s.length > 46 ? s.slice(0, 45) + '…' : s, x + 14, y + 56 + i * 19);
  });
  y += 130;

  if (screen === 'battle' && phase === 'player') {
    addButton(x, y, w, 46, 'End turn  (E)', endPlayerTurn, false, true);
  }
}

function drawBanner() {
  if (!banner) return;
  const t = banner.t;
  const alpha = t < 0.25 ? t / 0.25 : t > 1.9 ? Math.max(0, (2.4 - t) / 0.5) : 1;
  if (alpha <= 0) { banner = null; return; }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(20,12,6,0.82)';
  ctx.fillRect(0, 292, PX - 12, 118);
  ctx.strokeStyle = '#c99a52';
  ctx.beginPath();
  ctx.moveTo(0, 292.5); ctx.lineTo(PX - 12, 292.5);
  ctx.moveTo(0, 409.5); ctx.lineTo(PX - 12, 409.5);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7ead0';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(banner.text, (BX + COLS * TILE + 24) / 2, 348);
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillStyle = '#e0c48d';
  ctx.fillText(banner.sub, (BX + COLS * TILE + 24) / 2, 382);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawFloaters(dt) {
  floaters = floaters.filter(f => f.t < 1.25);
  for (const f of floaters) {
    f.t += dt;
    const { cx, cy } = tileCenter(f.x, f.y);
    ctx.save();
    ctx.globalAlpha = clamp(1.25 - f.t, 0, 1);
    ctx.font = 'bold 21px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,10,4,0.85)';
    const yy = cy - 52 - f.t * 34;
    ctx.strokeText(f.text, cx, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, yy);
    ctx.restore();
  }
  ctx.textAlign = 'left';
}

function drawProjectiles(dt) {
  projectiles = projectiles.filter(p => p.t < 1);
  for (const p of projectiles) {
    p.t += dt * 2.6;
    const a = tileCenter(p.x0, p.y0), b = tileCenter(p.x1, p.y1);
    const k = clamp(p.t, 0, 1);
    const x = a.cx + (b.cx - a.cx) * k;
    const y = a.cy - 18 + (b.cy - 18 - (a.cy - 18)) * k - Math.sin(k * Math.PI) * 46;
    ctx.save();
    if (p.kind === 'magic') {
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
    } else {
      ctx.strokeStyle = '#f3e2bb'; ctx.lineWidth = 2.6;
      const ang = Math.atan2((b.cy - 18) - (a.cy - 18) - Math.cos(k * Math.PI) * 46, b.cx - a.cx);
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(ang) * 16, y - Math.sin(ang) * 16);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    ctx.restore();
  }
}

function drawTitle() {
  drawTerrain();
  for (const u of units) if (u.alive) drawUnit(u);
  ctx.fillStyle = 'rgba(16,9,4,0.62)';
  ctx.fillRect(0, 0, W, H);
  // banner pole
  ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(120, 128); ctx.lineTo(120, 300); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = '#b3402e';
  ctx.beginPath();
  const wave = Math.sin(timeMs / 300) * 6;
  ctx.moveTo(120, 132);
  ctx.quadraticCurveTo(180, 122 + wave, 242, 140 + wave);
  ctx.quadraticCurveTo(180, 158 + wave, 120, 168);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e2bb';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦', 178, 158 + wave * 0.6);
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillStyle = '#f7ead0';
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 18;
  ctx.fillText('ASHEN BANNER', 430, 218);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = '#e0c48d';
  ctx.fillText('A turn-based tactics game in three battles', 430, 258);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#e6d3ab';
  const lines = [
    'Lead Bram, Wren, Odile, Sister Pell and Fenn against the Ashen Host.',
    'Move on the grid, strike from range, hold forests and forts,',
    'mend your wounded, and grow stronger with every foe felled.',
  ];
  lines.forEach((s, i) => ctx.fillText(s, 420, 330 + i * 28));
  panelBox(PX, BY, PW, 300, 'The company');
  COMPANY.forEach((def, i) => {
    const yy = BY + 52 + i * 48;
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(PX + 34, yy + 12, 16, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(CLASSES[def.cls].glyph, PX + 34, yy + 18);
    ctx.textAlign = 'left'; ctx.fillStyle = '#f3e2bb'; ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(def.name, PX + 62, yy + 8);
    ctx.fillStyle = '#c9a86a'; ctx.font = '13px Georgia, serif';
    const c = CLASSES[def.cls];
    ctx.fillText(c.label + ' · HP ' + c.hp + ' · Atk ' + c.atk + ' · Move ' + c.mov +
                 ' · Range ' + (c.rmin === c.rmax ? c.rmin : c.rmin + '–' + c.rmax), PX + 62, yy + 27);
  });
  panelBox(PX, BY + 316, PW, 150, 'Three battles');
  ctx.fillStyle = '#e6d3ab'; ctx.font = '15px Georgia, serif';
  STAGES.forEach((st, i) => ctx.fillText(st.title, PX + 16, BY + 368 + i * 30));
  buttons = [];
  addButton(270, 440, 300, 56, '⚔  Begin the campaign', () => { sfx.turn(); newGame(); }, false, true);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText('Mouse or keyboard · Tab cycles units · E ends turn · Esc cancels · M mutes', 420, 545);
  ctx.textAlign = 'left';
}

function drawEndScreen() {
  drawTerrain();
  drawHighlights();
  for (const u of units) if (u.alive) drawUnit(u);
  drawHeader();
  drawPanel();
  ctx.fillStyle = 'rgba(16,9,4,0.55)';
  ctx.fillRect(0, 64, PX - 12, H - 64);
  const cx = (BX + COLS * TILE + 24) / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7ead0';
  ctx.font = 'bold 52px Georgia, serif';
  const title = screen === 'victory' ? 'THE BANNER FALLS'
    : screen === 'clear' ? 'BATTLE WON' : 'THE COMPANY FALLS';
  ctx.fillText(title, cx, 268);
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillStyle = '#e0c48d';
  const sub = screen === 'victory'
    ? 'Three fields held. The ash settles, and the company marches home.'
    : screen === 'clear'
      ? STAGES[stageIdx].title + ' is yours — the company rests, levels kept.'
      : 'Ash settles over the field.';
  ctx.fillText(sub, cx, 308);
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = '#e6d3ab';
  ctx.fillText('Foes felled ' + kills + '   ·   Company fallen ' + losses +
               '   ·   Turns taken ' + (startTurns || turn), cx, 352);
  const survivors = players().map(u => u.name + ' Lv' + u.level).join('   ');
  if (survivors) ctx.fillText(survivors, cx, 386);
  buttons = [];
  if (screen === 'clear') {
    addButton(cx - 160, 430, 320, 54, 'March to ' + STAGES[stageIdx + 1].title.split('. ')[1] + '  →',
      () => { stageIdx++; loadStage(stageIdx); sfx.turn(); }, false, true);
  } else {
    addButton(cx - 150, 430, 300, 54, '↻  Play again  (R)', () => { newGame(); sfx.turn(); }, false, true);
  }
  ctx.textAlign = 'left';
}

// ------------------------------------------------------------------ input
function boardPos(evt) {
  const r = canvas.getBoundingClientRect();
  const mx = (evt.clientX - r.left) * (W / r.width);
  const my = (evt.clientY - r.top) * (H / r.height);
  return { mx, my, x: Math.floor((mx - BX) / TILE), y: Math.floor((my - BY) / TILE) };
}

function selectUnit(u) {
  selected = u;
  mode = 'move';
  reachable = computeReachable(u);
  cursor = { x: u.x, y: u.y };
  forecastUnit = null;
  sfx.select();
}

function clickTile(x, y) {
  if (!inBoard(x, y)) return;
  cursor = { x, y };
  if (screen !== 'battle' || phase !== 'player') return;
  const clicked = unitAt(x, y);
  if (mode === 'target' && selected) {
    if (clicked && clicked.side === 'enemy' &&
        targetsFrom(selected, selected.x, selected.y, false).includes(clicked)) {
      const atk = selected;
      mode = 'idle'; forecastUnit = null;
      resolveAttack(atk, clicked, () => finishUnit(atk));
      return;
    }
    mode = 'menu'; forecastUnit = null; sfx.cancel();
    return;
  }
  if (mode === 'heal-target' && selected) {
    if (clicked && clicked.side === 'player' && clicked !== selected &&
        targetsFrom(selected, selected.x, selected.y, true).includes(clicked)) {
      const healer = selected;
      mode = 'idle';
      resolveHeal(healer, clicked, () => finishUnit(healer));
      return;
    }
    mode = 'menu'; sfx.cancel();
    return;
  }
  if (mode === 'move' && selected) {
    const node = reachable.get(key(x, y));
    if (node) {
      const unit = selected;
      const path = pathTo(node);
      unit.x = x; unit.y = y;
      mode = 'menu';
      reachable = new Map();
      animateMove(unit, path, () => {});
      return;
    }
    if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
    selected = null; mode = 'idle'; reachable = new Map(); sfx.cancel();
    return;
  }
  if (mode === 'menu') return; // choose Attack / Wait in the panel (or keys 1 / 2)
  if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
  else if (clicked) { forecastUnit = clicked; sfx.select(); }
}

canvas.addEventListener('mousemove', (evt) => {
  const p = boardPos(evt);
  hover = { x: p.x, y: p.y };
  if (inBoard(p.x, p.y)) cursor = { x: p.x, y: p.y };
  if (mode === 'target' && selected) {
    const u = unitAt(p.x, p.y);
    forecastUnit = u && u.side === 'enemy' ? u : forecastUnit;
  }
});

canvas.addEventListener('click', (evt) => {
  canvas.focus();
  const p = boardPos(evt);
  for (const b of buttons) {
    if (!b.disabled && p.mx >= b.x && p.mx <= b.x + b.w && p.my >= b.y && p.my <= b.y + b.h) {
      b.action();
      return;
    }
  }
  clickTile(p.x, p.y);
});

window.addEventListener('keydown', (evt) => {
  const k = evt.key.toLowerCase();
  if (k === 'm') { sfx.toggleMute(); return; }
  if (screen === 'title') {
    if (k === 'enter' || k === ' ') { newGame(); sfx.turn(); }
    return;
  }
  if (screen !== 'battle') {
    if (k === 'r' && screen !== 'clear') newGame();
    if ((k === 'enter' || k === ' ') && screen === 'clear') { stageIdx++; loadStage(stageIdx); }
    return;
  }
  if (phase !== 'player') return;
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                 arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    cursor.x = clamp(cursor.x + dirs[k][0], 0, COLS - 1);
    cursor.y = clamp(cursor.y + dirs[k][1], 0, ROWS - 1);
    hover = { ...cursor };
    if (mode === 'target' && selected) {
      const u = unitAt(cursor.x, cursor.y);
      if (u && u.side === 'enemy') forecastUnit = u;
    }
    evt.preventDefault();
  } else if (k === 'tab') {
    evt.preventDefault();
    const ready = players().filter(u => !u.acted);
    if (!ready.length) return;
    const idx = selected ? ready.indexOf(selected) : -1;
    selectUnit(ready[(idx + 1) % ready.length]);
  } else if (k === 'enter' || k === ' ') {
    evt.preventDefault();
    clickTile(cursor.x, cursor.y);
  } else if (k === 'escape') {
    if (mode === 'target' || mode === 'heal-target') { mode = 'menu'; forecastUnit = null; }
    else { selected = null; mode = 'idle'; reachable = new Map(); }
    sfx.cancel();
  } else if (k === 'e') {
    endPlayerTurn();
  } else if (k === '1' && mode === 'menu' && selected) {
    mode = selected.healer ? 'heal-target' : 'target';
  } else if (k === '2' && mode === 'menu' && selected) {
    finishUnit(selected);
  }
});

// ------------------------------------------------------------------- loop
let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  timeMs = now;
  if (banner) banner.t += dt;
  for (const u of units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3);
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
    shake *= Math.pow(0.001, dt);
  } else shake = 0;
  ctx.fillStyle = '#1d1409';
  ctx.fillRect(-12, -12, W + 24, H + 24);
  if (screen === 'title') {
    drawTitle();
  } else if (screen === 'battle') {
    drawHeader();
    drawTerrain();
    drawHighlights();
    const sorted = units.filter(u => u.alive).sort((a, b) => a.py - b.py);
    for (const u of sorted) drawUnit(u);
    drawProjectiles(dt);
    drawPanel();
    drawBanner();
  } else {
    drawEndScreen();
  }
  drawFloaters(dt);
  ctx.restore();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------- screenshot staging
function stageShot(name) {
  // Real game states, arranged deterministically for screenshots.
  if (name === 'cover') {
    screen = 'title';
    loadStage(0);
    screen = 'title';
    banner = null;
    return;
  }
  newGame();
  banner = null;
  // a mid-battle arrangement: company advanced, some wounds, turn 3
  const spots = { Bram: [5, 3], Wren: [4, 2], Odile: [4, 5], 'Sister Pell': [3, 4], Fenn: [6, 4] };
  for (const u of players()) {
    const [x, y] = spots[u.name];
    u.x = x; u.y = y; u.px = x; u.py = y;
  }
  const foeSpots = [[8, 2], [9, 4], [10, 1], [8, 5], [10, 6], [9, 7]];
  enemies().forEach((u, i) => { u.x = foeSpots[i][0]; u.y = foeSpots[i][1]; u.px = u.x; u.py = u.y; });
  turn = 3; kills = 2;
  const bram = players().find(u => u.name === 'Bram');
  const wren = players().find(u => u.name === 'Wren');
  const fenn = players().find(u => u.name === 'Fenn');
  bram.hp = 19; bram.level = 2; bram.xp = 40;
  wren.hp = 14;
  const raider = enemies()[0];
  raider.hp = 9;
  log('Wren hits Raider 1 for 7.');
  log('Bram holds the bridge.');
  if (name === 'battle') {
    selectUnit(fenn);
    hover = { x: 7, y: 4 };
    cursor = { x: 7, y: 4 };
  } else if (name === 'attack') {
    // Wren in bow range of a raider, forecast open
    wren.x = 6; wren.y = 2; wren.px = 6; wren.py = 2;
    raider.x = 8; raider.y = 2; raider.px = 8; raider.py = 2;
    selected = wren;
    mode = 'target';
    forecastUnit = raider;
    cursor = { x: 8, y: 2 };
    log('Wren takes aim…');
  } else if (name === 'victory') {
    for (const u of enemies()) u.alive = false;
    kills = 6; losses = 0; startTurns = 6;
    bram.level = 3; wren.level = 2;
    screen = 'clear';
    banner = null;
  }
  banner = null;
}

// -------------------------------------------------------------------- boot
loadStage(0);
screen = 'title';
banner = null;
if (SHOT) stageShot(SHOT);
canvas.focus();
requestAnimationFrame(frame);

// small handle for automated play-testing
window.__ashen = {
  get state() { return { screen, phase, mode, turn, stageIdx, kills, losses }; },
  units: () => units.map(u => ({ name: u.name, side: u.side, x: u.x, y: u.y, hp: u.hp, alive: u.alive, acted: u.acted })),
  clickTile, newGame, endPlayerTurn,
};
