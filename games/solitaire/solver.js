// Klondike solver that builds deals.js (the lists of winnable deals).
// Not part of the game itself and not cached by the service worker.
//
// Run with Node.js in the game folder:
//   node solver.js            -> 10000 deals per difficulty
//   node solver.js 500        -> 500 deals per difficulty
//
// A seed is only listed when the solver finds a complete win with the
// game's exact rules for that difficulty, so every listed deal is winnable.
// Deals the solver can't finish within its search limit are skipped.

const fs = require('fs');
const path = require('path');
const { shuffledDeck } = require('./deal.js');

const LEVELS = {
  easy: { draw: 1, passes: Infinity },
  medium: { draw: 3, passes: Infinity },
  hard: { draw: 3, passes: 3 }
};
const NODE_LIMIT = 200000;
const SUIT_INDEX = { S: 0, H: 1, C: 2, D: 3 };

// random numbers for position hashing (zones: 7 columns x 20 rows, 24 waste, 24 stock)
const ZONES = 7 * 20 + 24 + 24;
const Z1 = new Int32Array(52 * ZONES + 7 * 20 + 8);
const Z2 = new Int32Array(52 * ZONES + 7 * 20 + 8);
{
  let x = 123456789;
  const rnd = () => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return x | 0;
  };
  for (let i = 0; i < Z1.length; i++) {
    Z1[i] = rnd();
    Z2[i] = rnd();
  }
}

// card number: suit * 13 + (rank - 1); suits S H C D, hearts and diamonds red
const suitOf = (c) => (c / 13) | 0;
const rankOf = (c) => (c % 13) + 1;
const redOf = (c) => suitOf(c) === 1 || suitOf(c) === 3;

function initialState(seed) {
  const deck = shuffledDeck(seed).map((card) => SUIT_INDEX[card.suit] * 13 + card.rank - 1);
  const tab = [];
  const down = [];
  for (let c = 0; c < 7; c++) {
    tab.push([]);
    for (let r = 0; r <= c; r++) tab[c].push(deck.pop());
    down.push(c);
  }
  return { tab, down, stock: deck, waste: [], found: [0, 0, 0, 0], pass: 1 };
}

function solve(seed, levelName) {
  const L = LEVELS[levelName];
  const s = initialState(seed);
  const seen = new Set();
  let nodes = 0;

  const canFound = (c) => s.found[suitOf(c)] === rankOf(c) - 1;
  const canStack = (c, col) => {
    const t = s.tab[col];
    if (!t.length) return rankOf(c) === 13;
    const top = t[t.length - 1];
    return rankOf(top) === rankOf(c) + 1 && redOf(top) !== redOf(c);
  };
  // a card is safe to auto-play when no opposite-colour card could still need it
  const isSafe = (c) => {
    const r = rankOf(c);
    if (r <= 2) return true;
    const red = redOf(c);
    const o1 = red ? s.found[0] : s.found[1];
    const o2 = red ? s.found[2] : s.found[3];
    return o1 >= r - 1 && o2 >= r - 1;
  };

  // 53-bit hash of the position. A rare collision can only make the solver
  // skip a position (miss a win), never report a false win.
  function key() {
    let h1 = 0;
    let h2 = 0;
    for (let col = 0; col < 7; col++) {
      const t = s.tab[col];
      for (let i = 0; i < t.length; i++) {
        const z = t[i] * ZONES + col * 20 + i;
        h1 ^= Z1[z];
        h2 ^= Z2[z];
      }
      const zd = 52 * ZONES + col * 20 + s.down[col];
      h1 ^= Z1[zd];
      h2 ^= Z2[zd];
    }
    for (let i = 0; i < s.waste.length; i++) {
      const z = s.waste[i] * ZONES + 140 + i;
      h1 ^= Z1[z];
      h2 ^= Z2[z];
    }
    for (let i = 0; i < s.stock.length; i++) {
      const z = s.stock[i] * ZONES + 164 + i;
      h1 ^= Z1[z];
      h2 ^= Z2[z];
    }
    if (L.passes !== Infinity) {
      const zp = 52 * ZONES + 140 + s.pass;
      h1 ^= Z1[zp];
      h2 ^= Z2[zp];
    }
    return (h1 >>> 0) * 2097152 + (h2 & 0x1FFFFF);
  }

  // ---- moves: each apply returns an undo function ----

  function takeFromTab(col, n) {
    const moved = s.tab[col].splice(s.tab[col].length - n, n);
    let flipped = false;
    if (s.tab[col].length && s.tab[col].length === s.down[col]) {
      s.down[col]--;
      flipped = true;
    }
    return { moved, flipped };
  }

  function putBackToTab(col, moved, flipped) {
    if (flipped) s.down[col]++;
    s.tab[col].push(...moved);
  }

  function apply(m) {
    switch (m.t) {
      case 'wf': {
        const c = s.waste.pop();
        s.found[suitOf(c)]++;
        return () => { s.found[suitOf(c)]--; s.waste.push(c); };
      }
      case 'tf': {
        const { moved, flipped } = takeFromTab(m.c, 1);
        s.found[suitOf(moved[0])]++;
        return () => { s.found[suitOf(moved[0])]--; putBackToTab(m.c, moved, flipped); };
      }
      case 'wt': {
        const c = s.waste.pop();
        s.tab[m.d].push(c);
        return () => { s.tab[m.d].pop(); s.waste.push(c); };
      }
      case 'tt': {
        const { moved, flipped } = takeFromTab(m.c, m.n);
        s.tab[m.d].push(...moved);
        return () => { s.tab[m.d].splice(s.tab[m.d].length - m.n, m.n); putBackToTab(m.c, moved, flipped); };
      }
      case 'draw': {
        if (s.stock.length) {
          const n = Math.min(L.draw, s.stock.length);
          for (let i = 0; i < n; i++) s.waste.push(s.stock.pop());
          return () => { for (let i = 0; i < n; i++) s.stock.push(s.waste.pop()); };
        }
        const oldWaste = s.waste;
        s.stock = oldWaste.slice().reverse();
        s.waste = [];
        s.pass++;
        return () => { s.pass--; s.waste = oldWaste; s.stock = []; };
      }
    }
    return null;
  }

  function safeMove() {
    const w = s.waste[s.waste.length - 1];
    if (w !== undefined && canFound(w) && isSafe(w)) return { t: 'wf' };
    for (let c = 0; c < 7; c++) {
      const t = s.tab[c];
      const top = t[t.length - 1];
      if (top !== undefined && canFound(top) && isSafe(top)) return { t: 'tf', c };
    }
    return null;
  }

  function genMoves() {
    const reveal = [];
    const other = [];
    const found = [];
    const w = s.waste[s.waste.length - 1];

    for (let c = 0; c < 7; c++) {
      const t = s.tab[c];
      if (!t.length) continue;
      const first = s.down[c];
      // whole face-up run to another column
      for (let d = 0; d < 7; d++) {
        if (d === c || !canStack(t[first], d)) continue;
        if (first === 0 && !s.tab[d].length) continue; // king run to empty column, pointless
        const m = { t: 'tt', c, d, n: t.length - first };
        (first > 0 ? reveal : other).push(m);
      }
      // partial run, only if it frees a card for the foundation
      for (let i = first + 1; i < t.length; i++) {
        if (!canFound(t[i - 1])) continue;
        for (let d = 0; d < 7; d++) {
          if (d !== c && s.tab[d].length && canStack(t[i], d)) other.push({ t: 'tt', c, d, n: t.length - i });
        }
      }
      const top = t[t.length - 1];
      if (canFound(top)) {
        const m = { t: 'tf', c };
        (t.length - 1 === first && first > 0 ? reveal : found).push(m);
      }
    }

    const wasteMoves = [];
    if (w !== undefined) {
      if (canFound(w)) found.push({ t: 'wf' });
      let emptyDone = false;
      for (let d = 0; d < 7; d++) {
        if (!canStack(w, d)) continue;
        if (!s.tab[d].length) {
          if (emptyDone) continue;
          emptyDone = true;
        }
        wasteMoves.push({ t: 'wt', d });
      }
    }

    const moves = [...reveal, ...wasteMoves, ...found, ...other];
    if (s.stock.length || (s.waste.length && s.pass < L.passes)) moves.push({ t: 'draw' });
    return moves;
  }

  // ---- search ----

  const solution = [];

  function dfs() {
    if (s.found[0] + s.found[1] + s.found[2] + s.found[3] === 52) return true;
    if (++nodes > NODE_LIMIT) return false;
    const k = key();
    if (seen.has(k)) return false;
    seen.add(k);

    const forced = safeMove();
    const moves = forced ? [forced] : genMoves();
    for (const m of moves) {
      const undo = apply(m);
      solution.push(m);
      if (dfs()) return true;
      solution.pop();
      undo();
      if (nodes > NODE_LIMIT) return false;
    }
    return false;
  }

  const won = dfs();
  return { won, nodes, solution: won ? solution : null };
}

module.exports = { solve, initialState, LEVELS };

// ---- command line: build deals.js ----
// Each difficulty runs in its own worker thread, so several CPU cores are used.

const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

function findSeeds(level, count, report) {
  const seeds = [];
  let seed = 0;
  while (seeds.length < count) {
    seed++;
    if (solve(seed, level).won) seeds.push(seed);
    if (seed % 1000 === 0) report(seeds.length, seed);
  }
  return { seeds, tried: seed };
}

if (!isMainThread) {
  const { level, count } = workerData;
  const result = findSeeds(level, count, (found, tried) => {
    parentPort.postMessage({ type: 'progress', found, tried });
  });
  parentPort.postMessage({ type: 'done', ...result });
} else if (require.main === module) {
  const count = parseInt(process.argv[2], 10) || 10000;
  const t0 = Date.now();
  const out = {};
  const jobs = Object.keys(LEVELS).map((level) => new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: { level, count } });
    w.on('message', (msg) => {
      const secs = ((Date.now() - t0) / 1000).toFixed(0);
      if (msg.type === 'progress') {
        console.log(`${level}: ${msg.found}/${count} found, ${msg.tried} tried, ${secs} s`);
      } else {
        out[level] = msg.seeds;
        console.log(`${level}: done, ${count} winnable of ${msg.tried} tried ` +
          `(${(100 * count / msg.tried).toFixed(1)} %), ${secs} s`);
        resolve();
      }
    });
    w.on('error', reject);
  }));
  Promise.all(jobs).then(() => {
    const text = '// Winnable deal seeds per difficulty, generated by solver.js. Do not edit.\n' +
      'const DEALS = {\n' +
      Object.keys(LEVELS).map((level) => `  ${level}: [${out[level].join(',')}]`).join(',\n') +
      '\n};\n';
    fs.writeFileSync(path.join(__dirname, 'deals.js'), text);
    console.log('deals.js written');
  });
}