// Spider solver that builds deals.js (the lists of winnable deals).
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
const { spiderDeal, LEVEL_SUITS } = require('./deal.js');

const LEVELS = Object.keys(LEVEL_SUITS);
const NODE_LIMIT = 100000;
const SUIT_INDEX = { S: 0, H: 1, C: 2, D: 3 };

// card number: suit * 13 + rank - 1
const suitOf = (n) => (n / 13) | 0;
const rankOf = (n) => n % 13;
// true when card b can sit on card a in a same-suit run
const follows = (a, b) => a === b + 1 && rankOf(b) !== 12;

function initialState(seed, level) {
  const d = spiderDeal(seed, level);
  const num = (c) => SUIT_INDEX[c.suit] * 13 + c.rank - 1;
  return {
    col: d.tab.map((p) => p.map(num)),
    down: d.tab.map((p) => p.length - 1),
    stock: d.stock.map((p) => p.map(num)),
    dealt: 0,
    done: 0
  };
}

function solve(seed, level, limit = NODE_LIMIT) {
  const s = initialState(seed, level);
  const { col, down, stock } = s;
  const seen = new Set();
  let nodes = 0;

  // first index of the same-suit descending run at the bottom of column c
  function runStart(c) {
    const p = col[c];
    let i = p.length - 1;
    while (i > down[c] && follows(p[i - 1], p[i])) i--;
    return i;
  }

  // removes a completed K..A run from the bottom of column c, returns it or null
  function complete(c) {
    const p = col[c];
    const n = p.length;
    if (n < 13 || n - 13 < down[c] || rankOf(p[n - 1]) !== 0) return null;
    for (let i = n - 12; i < n; i++) if (!follows(p[i - 1], p[i])) return null;
    s.done++;
    return p.splice(n - 13, 13);
  }

  function flip(c) {
    if (down[c] > 0 && down[c] === col[c].length) {
      down[c]--;
      return true;
    }
    return false;
  }

  function apply(m) {
    if (m.deal) {
      const cards = stock[s.dealt++];
      const runs = [];
      const flips = [];
      for (let c = 0; c < 10; c++) {
        col[c].push(cards[c]);
        const run = complete(c);
        runs.push(run);
        flips.push(run ? flip(c) : false);
      }
      return () => {
        for (let c = 9; c >= 0; c--) {
          if (flips[c]) down[c]++;
          if (runs[c]) { col[c].push(...runs[c]); s.done--; }
          col[c].pop();
        }
        s.dealt--;
      };
    }
    const { from, at, to } = m;
    const moved = col[from].splice(at);
    const f1 = flip(from);
    col[to].push(...moved);
    const run = complete(to);
    const f2 = run ? flip(to) : false;
    return () => {
      if (f2) down[to]++;
      if (run) { col[to].push(...run); s.done--; }
      col[to].length -= moved.length;
      if (f1) down[from]++;
      col[from].push(...moved);
    };
  }

  function genMoves() {
    const moves = [];
    let empty = -1;
    for (let c = 0; c < 10; c++) if (col[c].length === 0) { empty = c; break; }
    for (let from = 0; from < 10; from++) {
      const p = col[from];
      if (!p.length) continue;
      const i = runStart(from);
      const reveals = i === down[from] && down[from] > 0;
      const parentNatural = i > down[from] && rankOf(p[i - 1]) === rankOf(p[i]) + 1;
      for (let to = 0; to < 10; to++) {
        if (to === from) continue;
        const q = col[to];
        if (!q.length) {
          if (to !== empty || i === 0) continue;
          moves.push({ from, at: i, to, score: reveals ? 30 : parentNatural ? 1 : 8 });
          continue;
        }
        const top = q[q.length - 1];
        const at = i + rankOf(p[i]) - (rankOf(top) - 1);
        if (at < i || at >= p.length) continue;
        const same = suitOf(top) === suitOf(p[at]);
        if (at > i) {
          if (same) moves.push({ from, at, to, score: 2 });
          continue;
        }
        if (parentNatural && !same) continue;
        let score = same ? 20 : 5;
        if (reveals) score += 40;
        else if (i === 0) score += 25;
        moves.push({ from, at, to, score });
      }
    }
    if (s.dealt < 5 && empty < 0) moves.push({ deal: true, score: 3 });
    moves.sort((a, b) => b.score - a.score);
    return moves;
  }

  function key() {
    const parts = [];
    for (let c = 0; c < 10; c++) {
      parts.push(String.fromCharCode(48 + down[c], ...col[c].map((n) => n + 100)));
    }
    parts.sort();
    return s.dealt + parts.join('|');
  }

  const solution = [];

  // ---- best-first search: always expand the most promising position ----

  function score() {
    let v = s.done * 100 - s.dealt * 4;
    for (let c = 0; c < 10; c++) {
      const p = col[c];
      if (!p.length) { v += 12; continue; }
      v -= down[c] * 8;
      for (let i = down[c] + 1; i < p.length; i++) {
        if (follows(p[i - 1], p[i])) v += 4;
        else if (rankOf(p[i - 1]) === rankOf(p[i]) + 1) v += 1;
        else v -= 3;
      }
    }
    return v;
  }

  function load(n) {
    for (let c = 0; c < 10; c++) {
      col[c] = n.col[c].slice();
      down[c] = n.down[c];
    }
    s.dealt = n.dealt;
    s.done = n.done;
  }

  function snap(parent, move) {
    return { col: col.map((p) => p.slice()), down: down.slice(), dealt: s.dealt, done: s.done,
      parent, move, v: score() };
  }

  // binary max-heap on v
  const heap = [];
  function push(n) {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (heap[j].v >= heap[i].v) break;
      [heap[i], heap[j]] = [heap[j], heap[i]];
      i = j;
    }
  }
  function pop() {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].v > heap[m].v) m = l;
        if (r < heap.length && heap[r].v > heap[m].v) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  }

  function best() {
    seen.add(key());
    push(snap(null, null));
    while (heap.length) {
      const n = pop();
      load(n);
      for (const m of genMoves()) {
        const undo = apply(m);
        if (s.done === 8) {
          const path = [m];
          for (let x = n; x.move; x = x.parent) path.push(x.move);
          solution.push(...path.reverse());
          return true;
        }
        const k = key();
        if (!seen.has(k)) {
          seen.add(k);
          if (++nodes > limit) return false;
          push(snap(n, m));
        }
        undo();
      }
    }
    return false;
  }

  const won = best();
  return { won, nodes, solution: won ? solution.map(({ score, ...m }) => m) : null };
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
    if (seed % 50 === 0) report(seeds.length, seed);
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
  const jobs = LEVELS.map((level) => new Promise((resolve, reject) => {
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
      LEVELS.map((level) => `  ${level}: [${out[level].join(',')}]`).join(',\n') +
      '\n};\n';
    fs.writeFileSync(path.join(__dirname, 'deals.js'), text);
    console.log('deals.js written');
  });
}