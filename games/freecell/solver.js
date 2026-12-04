// FreeCell solver that builds deals.js (the graded lists of winnable deals).
// Not part of the game itself and not cached by the service worker.
//
// Run with Node.js in the game folder:
//   node solver.js            -> 10000 deals per difficulty
//   node solver.js 500        -> 500 deals per difficulty
//
// Every deal is first solved with the game's rules (4 free cells). Only
// deals with a complete win are used. The difficulty is the smallest
// number of free cells the solver still wins the deal with:
//   easy: 1 or 2 cells are enough, medium: 3 cells, hard: all 4 needed.
// The game always plays with 4 cells; fewer needed cells means more slack.
// Roughly 65 % of deals are easy, 22 % medium and 10 % hard, so the hard
// list takes longest to fill.
// Deals the solver can't finish within its search limit are skipped.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { freecellDeal, maxStack, isSafeAuto } = require('./deal.js');

const LEVELS = ['easy', 'medium', 'hard'];
const NODE_LIMIT = 20000;
const SUIT_INDEX = { S: 0, H: 1, C: 2, D: 3 };

// card number: suit * 13 + rank - 1
const suitOf = (n) => (n / 13) | 0;
const rankOf = (n) => (n % 13) + 1;
const redOf = (n) => (suitOf(n) & 1) === 1;
// true when card b can sit on card a in a column
const fits = (a, b) => rankOf(a) === rankOf(b) + 1 && redOf(a) !== redOf(b);

function initialState(seed, cells = 4) {
  const tab = freecellDeal(seed).map((p) => p.map((c) => SUIT_INDEX[c.suit] * 13 + c.rank - 1));
  return { tab, cell: new Array(cells).fill(-1), found: [0, 0, 0, 0] };
}

// ---- search ----
// Greedy best-first search: the position that looks best by score() is
// expanded next. Positions are stored as { tab, cell, found } copies.

function copyState(s) {
  return { tab: s.tab.map((p) => p.slice()), cell: s.cell.slice(), found: s.found.slice() };
}

const canFound = (s, c) => s.found[suitOf(c)] === rankOf(c) - 1;
const freeCells = (s) => s.cell.reduce((n, c) => n + (c < 0 ? 1 : 0), 0);
const emptyCols = (s) => s.tab.reduce((n, p) => n + (p.length ? 0 : 1), 0);

// moves safe cards to the foundations like the game does
function autoPlay(s) {
  const { tab, cell, found } = s;
  const otherLow = (c) => (redOf(c) ? Math.min(found[0], found[2]) : Math.min(found[1], found[3]));
  let again = true;
  while (again) {
    again = false;
    for (let i = 0; i < cell.length; i++) {
      const c = cell[i];
      if (c >= 0 && canFound(s, c) && isSafeAuto(rankOf(c), otherLow(c))) {
        cell[i] = -1;
        found[suitOf(c)]++;
        again = true;
      }
    }
    for (const p of tab) {
      const c = p[p.length - 1];
      if (p.length && canFound(s, c) && isSafeAuto(rankOf(c), otherLow(c))) {
        p.pop();
        found[suitOf(c)]++;
        again = true;
      }
    }
  }
}

// position key: columns and cells sorted, so equivalent layouts match
function keyOf(s) {
  const cols = s.tab.map((p) => String.fromCharCode(...p.map((c) => c + 48)));
  cols.sort();
  const cs = s.cell.filter((c) => c >= 0).sort((a, b) => a - b);
  return cols.join('|') + '#' + String.fromCharCode(...cs.map((c) => c + 48));
}

// start index of the movable run at the bottom of a column
function runStart(p) {
  let i = p.length - 1;
  while (i > 0 && fits(p[i - 1], p[i])) i--;
  return i;
}

// all child positions of s (after auto-play)
function children(s) {
  const out = [];
  const { tab, cell } = s;
  const fc = freeCells(s);
  const ec = emptyCols(s);
  const firstEmptyCol = tab.findIndex((p) => !p.length);
  const firstFreeCell = cell.indexOf(-1);
  const push = (fn) => {
    const t = copyState(s);
    fn(t);
    autoPlay(t);
    out.push(t);
  };

  for (let i = 0; i < cell.length; i++) {
    const c = cell[i];
    if (c < 0) continue;
    if (canFound(s, c)) push((t) => { t.cell[i] = -1; t.found[suitOf(c)]++; });
    for (let to = 0; to < 8; to++) {
      const q = tab[to];
      if (q.length ? fits(q[q.length - 1], c) : to === firstEmptyCol) {
        push((t) => { t.cell[i] = -1; t.tab[to].push(c); });
      }
    }
  }

  for (let from = 0; from < 8; from++) {
    const p = tab[from];
    if (!p.length) continue;
    const top = p[p.length - 1];
    if (canFound(s, top)) push((t) => { t.tab[from].pop(); t.found[suitOf(top)]++; });
    const start = runStart(p);
    for (let to = 0; to < 8; to++) {
      const q = tab[to];
      if (to === from) continue;
      if (q.length) {
        const qt = q[q.length - 1];
        for (let i = start; i < p.length; i++) {
          if (!fits(qt, p[i])) continue;
          const n = p.length - i;
          if (n <= maxStack(fc, ec)) push((t) => t.tab[to].push(...t.tab[from].splice(i)));
          break;
        }
      } else if (to === firstEmptyCol) {
        const n = Math.min(p.length - start, maxStack(fc, ec - 1));
        if (n < p.length) push((t) => t.tab[to].push(...t.tab[from].splice(p.length - n)));
        if (n > 1) push((t) => t.tab[to].push(t.tab[from].pop()));
      }
    }
    if (firstFreeCell >= 0) push((t) => { t.cell[firstFreeCell] = t.tab[from].pop(); });
  }
  return out;
}

// higher is better: cards on foundations, free space, ordered columns,
// and few cards lying on top of the cards the foundations need next
function score(s) {
  const { tab, found } = s;
  let v = (found[0] + found[1] + found[2] + found[3]) * 12;
  v += freeCells(s) * 4 + emptyCols(s) * 10;
  for (const p of tab) {
    for (let i = 0; i < p.length; i++) {
      const c = p[i];
      const need = rankOf(c) - found[suitOf(c)];
      if (need <= 3) v -= (p.length - 1 - i) * (4 - need);
    }
    v += (p.length - runStart(p)) * 2;
  }
  return v;
}

// binary max-heap on .v
function push(heap, item) {
  heap.push(item);
  let i = heap.length - 1;
  while (i > 0) {
    const j = (i - 1) >> 1;
    if (heap[j].v >= heap[i].v) break;
    [heap[i], heap[j]] = [heap[j], heap[i]];
    i = j;
  }
}

function pop(heap) {
  const top = heap[0];
  const end = heap.pop();
  if (heap.length) {
    heap[0] = end;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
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

// Returns { won, nodes }. cells: number of free cells to play with.
function solve(seed, cells = 4, limit = NODE_LIMIT) {
  const start = initialState(seed, cells);
  autoPlay(start);
  const seen = new Set([keyOf(start)]);
  const heap = [{ s: start, v: score(start) }];
  let nodes = 0;
  while (heap.length && nodes < limit) {
    const { s } = pop(heap);
    nodes++;
    for (const t of children(s)) {
      if (t.found.every((h) => h === 13)) return { won: true, nodes };
      const k = keyOf(t);
      if (seen.has(k)) continue;
      seen.add(k);
      push(heap, { s: t, v: score(t) });
    }
  }
  return { won: false, nodes };
}

// Level of a deal, or null when it isn't solved with 4 cells.
// open: the levels that still need deals; checks that can't lead to one
// of them are skipped (e.g. only 4 vs 3 cells once easy and medium are full).
function gradeDeal(seed, open) {
  if (!solve(seed, 4).won) return null;
  if (solve(seed, 3).won === false) return 'hard';
  if (!open.includes('easy') && !open.includes('medium')) return 'easy';
  return solve(seed, 2).won ? 'easy' : 'medium';
}

module.exports = { solve, gradeDeal, initialState, LEVELS };

// ---- command line: build deals.js ----
// The seeds are split over worker threads (seed % workers), so several CPU
// cores are used. Each worker grades its seeds until every level is full.

const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

if (!isMainThread) {
  const { index, workers, count } = workerData;
  const out = { easy: [], medium: [], hard: [] };
  let tried = 0;
  for (let seed = 1 + index; LEVELS.some((l) => out[l].length < count); seed += workers) {
    const lvl = gradeDeal(seed, LEVELS.filter((l) => out[l].length < count));
    tried++;
    if (lvl && out[lvl].length < count) out[lvl].push(seed);
    if (tried % 200 === 0) {
      parentPort.postMessage({ type: 'progress', tried, sizes: LEVELS.map((l) => out[l].length) });
    }
  }
  parentPort.postMessage({ type: 'done', tried, out });
} else if (require.main === module) {
  const count = parseInt(process.argv[2], 10) || 10000;
  const workers = Math.max(1, os.cpus().length - 1);
  const perWorker = Math.ceil(count / workers);
  const t0 = Date.now();
  const progress = new Array(workers).fill(null);
  const results = [];
  let lastLog = 0;
  const jobs = [];
  for (let index = 0; index < workers; index++) {
    jobs.push(new Promise((resolve, reject) => {
      const w = new Worker(__filename, { workerData: { index, workers, count: perWorker } });
      w.on('message', (msg) => {
        progress[index] = msg;
        if (msg.type === 'done') {
          results.push(msg.out);
          resolve();
        }
        const now = Date.now();
        if (now - lastLog > 5000) {
          lastLog = now;
          const tried = progress.reduce((n, p) => n + (p ? p.tried : 0), 0);
          const sizes = LEVELS.map((l, k) => progress.reduce((n, p) => n + (p ? Math.min(p.sizes ? p.sizes[k] : p.out[l].length, perWorker) : 0), 0));
          console.log(`${tried} tried, ` + LEVELS.map((l, k) => `${l} ${sizes[k]}`).join(', ') +
            `, ${((now - t0) / 1000).toFixed(0)} s`);
        }
      });
      w.on('error', reject);
    }));
  }
  Promise.all(jobs).then(() => {
    const merged = {};
    for (const l of LEVELS) {
      merged[l] = results.flatMap((r) => r[l]).sort((a, b) => a - b).slice(0, count);
    }
    const text = '// Winnable deal seeds per difficulty, generated by solver.js. Do not edit.\n' +
      'const DEALS = {\n' +
      LEVELS.map((l) => `  ${l}: [${merged[l].join(',')}]`).join(',\n') +
      '\n};\n';
    fs.writeFileSync(path.join(__dirname, 'deals.js'), text);
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    console.log(`deals.js written (${LEVELS.map((l) => `${l} ${merged[l].length}`).join(', ')}), ${secs} s`);
  });
}