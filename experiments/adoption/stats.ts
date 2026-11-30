// The statistics the summary gives beside the counts: an interval for a share, and two-sided exact tests
// for comparing two conditions. Exact or closed-form methods only, so the same runs always give the same numbers.

/** The Wilson score interval of k successes in n tries, at 95 percent. */
export function wilson(k: number, n: number, z = 1.959964): readonly [number, number] {
  if (n === 0) return [0, 1];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

const logFactorials: number[] = [0];

function logFactorial(n: number): number {
  for (let i = logFactorials.length; i <= n; i++) logFactorials.push((logFactorials[i - 1] ?? 0) + Math.log(i));
  return logFactorials[n] ?? Number.NaN;
}

/**
 * The two-sided p of Fisher's exact test on a 2x2 table: k1 successes of n1 against k2 of n2.
 * It sums the probability of every table with the same margins that is no more likely than the one seen.
 */
export function fisher(k1: number, n1: number, k2: number, n2: number): number {
  const k = k1 + k2;
  const n = n1 + n2;
  const logP = (a: number): number =>
    logFactorial(k) + logFactorial(n - k) + logFactorial(n1) + logFactorial(n2) - logFactorial(n) - logFactorial(a) - logFactorial(k - a) - logFactorial(n1 - a) - logFactorial(n2 - k + a);
  const seen = logP(k1);
  let p = 0;
  for (let a = Math.max(0, k - n2); a <= Math.min(k, n1); a++) {
    const l = logP(a);
    if (l <= seen + 1e-7) p += Math.exp(l);
  }
  return Math.min(1, p);
}

/**
 * The two-sided p of the exact McNemar test on paired outcomes: `onlyFirst` pairs where only the first member
 * has the outcome, `onlySecond` where only the second does; it is the exact binomial test on the discordant pairs.
 */
export function mcnemar(onlyFirst: number, onlySecond: number): number {
  const n = onlyFirst + onlySecond;
  if (n === 0) return 1;
  const k = Math.min(onlyFirst, onlySecond);
  let tail = 0;
  for (let i = 0; i <= k; i++) tail += Math.exp(logFactorial(n) - logFactorial(i) - logFactorial(n - i) - n * Math.LN2);
  return Math.min(1, 2 * tail);
}

/** A p value as the summaries print it. */
export function formatP(p: number): string {
  if (Number.isNaN(p)) return 'n/a';
  if (p < 0.001) return '< 0.001';
  return p < 0.01 ? p.toFixed(3) : p.toFixed(2);
}
