/**
 * Fuzzy name matching (0 = totally different, 1 = identical).
 *
 * Used to check that the name on a document matches the profile name,
 * e.g. "RAHUL KUMAR SHARMA" vs "Rahul K Sharma".
 *
 * Method: Dice coefficient on letter pairs (bigrams).
 *   "rahul" -> ra, ah, hu, ul
 *   score = 2 * (shared pairs) / (pairs in A + pairs in B)
 * We compare both the names as written AND with words sorted, and keep the
 * better score, so "Sharma Rahul" still matches "Rahul Sharma".
 */

// Words that are not part of the actual name
const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'shri', 'smt', 'kumari', 'sri']);

function normalizeName(name = '') {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ') // drop dots, digits, punctuation
    .split(/\s+/)
    .filter((word) => word && !TITLES.has(word))
    .join(' ');
}

function bigrams(text) {
  const compact = text.replace(/\s+/g, '');
  const pairs = [];
  for (let i = 0; i < compact.length - 1; i++) pairs.push(compact.slice(i, i + 2));
  return pairs;
}

function diceCoefficient(a, b) {
  if (a === b) return a.length > 0 ? 1 : 0;
  const pairsA = bigrams(a);
  const pairsB = bigrams(b);
  if (pairsA.length === 0 || pairsB.length === 0) return 0;

  // Count pairs of A, then "use up" matching pairs from B
  const counts = new Map();
  pairsA.forEach((p) => counts.set(p, (counts.get(p) || 0) + 1));
  let shared = 0;
  pairsB.forEach((p) => {
    if (counts.get(p) > 0) {
      shared++;
      counts.set(p, counts.get(p) - 1);
    }
  });
  return (2 * shared) / (pairsA.length + pairsB.length);
}

function nameSimilarity(nameA, nameB) {
  const a = normalizeName(nameA);
  const b = normalizeName(nameB);
  const sortWords = (s) => s.split(' ').sort().join(' ');
  const score = Math.max(diceCoefficient(a, b), diceCoefficient(sortWords(a), sortWords(b)));
  return Math.round(score * 100) / 100; // 2 decimals, e.g. 0.87
}

module.exports = { nameSimilarity, normalizeName };
