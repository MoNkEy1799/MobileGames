// Seeded shuffle shared by the game and solver.js.
// The same seed always gives the same deck order.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Returns 52 cards as { suit, rank }, suit in 'S','H','C','D', rank 1..13.
// Dealing pops from the end: the first 28 pops fill the columns one after
// another (column 0 gets 1 card, column 1 gets 2, ...), the rest is the
// stock with its top card at the end.
function shuffledDeck(seed) {
  const deck = [];
  for (const suit of ['S', 'H', 'C', 'D']) {
    for (let rank = 1; rank <= 13; rank++) deck.push({ suit, rank });
  }
  const rnd = mulberry32(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

if (typeof module !== 'undefined') module.exports = { shuffledDeck };