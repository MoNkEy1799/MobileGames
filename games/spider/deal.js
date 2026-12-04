// Seeded deal shared by the game and solver.js.
// The same seed and level always give the same deal.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEVEL_SUITS = {
  easy: ['S'],
  medium: ['S', 'H'],
  hard: ['S', 'H', 'C', 'D']
};

// Returns { tab, stock } with cards as { suit, rank }, rank 1..13.
// tab: 10 columns (the first 4 get 6 cards, the rest 5), last card of each
// column is the one that starts face up. stock: 5 deals of 10 cards,
// card i of a deal goes onto column i.
function spiderDeal(seed, level) {
  const suits = LEVEL_SUITS[level];
  const copies = 8 / suits.length;
  const deck = [];
  for (let k = 0; k < copies; k++) {
    for (const suit of suits) {
      for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank });
    }
  }
  const rnd = mulberry32(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tab = [];
  for (let c = 0; c < 10; c++) tab.push([]);
  for (let i = 0; i < 54; i++) tab[i % 10].push(deck[i]);
  const stock = [];
  for (let d = 0; d < 5; d++) stock.push(deck.slice(54 + d * 10, 64 + d * 10));
  return { tab, stock };
}

if (typeof module !== 'undefined') module.exports = { spiderDeal, LEVEL_SUITS };