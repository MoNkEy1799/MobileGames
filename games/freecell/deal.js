// Seeded deal and rules shared by the game and solver.js.
// The same seed always gives the same deal.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Returns 8 columns of cards as { suit, rank }, suit in 'S','H','C','D',
// rank 1..13. The deck is dealt row by row, so the first 4 columns get
// 7 cards and the last 4 get 6. The last card of a column is the open one.
function freecellDeal(seed) {
  const deck = [];
  for (const suit of ['S', 'H', 'C', 'D']) {
    for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank });
  }
  const rnd = mulberry32(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tab = [];
  for (let c = 0; c < 8; c++) tab.push([]);
  deck.forEach((card, i) => tab[i % 8].push(card));
  return tab;
}

// Rules shared by the game and solver.js.

// Most cards that can move as one stack: every free cell and every empty
// column (not counting the target) works as temporary space.
function maxStack(freeCells, emptyCols) {
  return (freeCells + 1) * Math.pow(2, emptyCols);
}

// A card goes to the foundation automatically only when no card in the
// columns could still need it: aces and twos always, otherwise when both
// foundations of the other colour already hold at least rank - 1.
// otherLow: the smaller height of those two foundations.
function isSafeAuto(rank, otherLow) {
  return rank <= 2 || otherLow >= rank - 1;
}

if (typeof module !== 'undefined') module.exports = { freecellDeal, maxStack, isSafeAuto };