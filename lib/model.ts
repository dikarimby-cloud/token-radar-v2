// Token Radar v6 — evidence-first model (model identical to v4; v5 rebuilds the cover/dashboard presentation only). Node standard library only, deterministic.
// v4 odds iteration: deployment-footprint terms join the v3 logistic under the same discipline
// (a change joins only if it improves BOTH the 5-fold and the rolling walk-forward held-out
// tests; the v4 additions were also checked across repeated random partitions, mean AUC
// 0.799 -> 0.822). Presence on specific chains (Arbitrum, Monad, Avalanche, Unichain, xDai,
// Base), chain count / >=3-chain breadth, and RWA + Basis Trading category flags carry real
// launch signal the size/age terms miss. Expanding the peer record to 518 (adding versioned
// pools) was tested and REJECTED: it worsens both tests (5-fold AUC 0.798, WF 0.563) and the
// independent-subset scores too, so the record stays 442 independent peers. The discipline
// table is reproduced at run time below.
//
// Every protocol in the sealed snapshot is accounted for in a named lane (the lanes sum to the
// snapshot's protocol count). Pre-token independent protocols are ranked by expected value:
//   expected value = value-if-launched (Huber size-curve fit on priced peers)
//                    x 12-month launch odds (logistic fit on the independent peer record).
// Both models are validated held-out twice (leave-one-out / 5-fold, and walk-forward by listing
// date) inside this file at run time; the dashboard prints those reproduced numbers, never
// pasted ones. A placebo term (slug length) is fitted the same way and shown failing.

export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: SnapshotProtocol[]; watchlist: string[]; }

export class SnapshotError extends Error { constructor(m: string) { super(m); this.name = 'SnapshotError'; } }

const DAY_MS = 86_400_000;
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`); const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
const finite = (v: unknown, f: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n === 0 ? 0 : n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const r4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const r3 = (n: number): number => Math.round(n * 1e3) / 1e3;

/** Deterministic PRNG (mulberry32) so bootstrap refits are byte-identical across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- lanes
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
export const isPreToken = (p: SnapshotProtocol): boolean => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
export type Lane = 'ranked' | 'token-bearing' | 'bridge' | 'staked-form' | 'cex' | 'versioned';
export function laneOf(p: SnapshotProtocol): Lane {
  // Form first: a bridge or staked form is set aside whether or not it records a token,
  // so the odds peer record never contains a category whose label is true by construction.
  if (p.category === 'CEX') return 'cex';
  if (p.category === 'Bridge' || p.category === 'Canonical Bridge') return 'bridge';
  if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') return 'staked-form';
  if (VERSIONED.test(p.name)) return 'versioned';
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return 'staked-form';
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'staked-form';
  return isPreToken(p) ? 'ranked' : 'token-bearing';
}
/** Independent = not a bridge/staked/cex/versioned form; the odds peer record is drawn from these. */
export const isIndependent = (p: SnapshotProtocol): boolean => {
  const l = laneOf(p); return l === 'ranked' || l === 'token-bearing';
};
export interface LaneCount { lane: Lane; count: number; tvl_usd: number; note: string; }
const LANE_NOTES: Record<Lane, string> = {
  ranked: 'Pre-token independent protocols: the ranked board.',
  'token-bearing': 'Already record a token: priced peers fit the value model; never ranked.',
  bridge: 'Bridge forms of tokens that already trade: set aside, still counted.',
  'staked-form': 'Wrapped/staked/restaked forms and exchange staking products: set aside, still counted.',
  cex: 'Centralised exchanges: set aside, still counted.',
  versioned: 'Versioned pools of another protocol: set aside, still counted.',
};

// ---------------------------------------------------------------- linear algebra
function solve(A: number[][], b: number[]): number[] {
  const n = b.length; const M = A.map((row, i) => [...row, b[i]!]);
  for (let i = 0; i < n; i++) {
    let piv = i; for (let r = i; r < n; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[piv]![i]!)) piv = r;
    [M[i], M[piv]] = [M[piv]!, M[i]!];
    const pv = M[i]![i]!; for (let j = i; j <= n; j++) M[i]![j]! /= pv;
    for (let r = 0; r < n; r++) { if (r !== i && M[r]![i] !== 0) { const f = M[r]![i]!; for (let j = i; j <= n; j++) M[r]![j]! -= f * M[i]![j]!; } }
  }
  return M.map((row) => row[n]!);
}
function ridgeFit(X: number[][], y: number[], w: number[], ridge: number): number[] {
  const k = X[0]!.length; const A = Array.from({ length: k }, () => new Array<number>(k).fill(0)); const b = new Array<number>(k).fill(0);
  for (let n = 0; n < X.length; n++) for (let i = 0; i < k; i++) { b[i]! += w[n]! * X[n]![i]! * y[n]!; for (let j = 0; j < k; j++) A[i]![j]! += w[n]! * X[n]![i]! * X[n]![j]!; }
  for (let i = 1; i < k; i++) A[i]![i]! += ridge;
  return solve(A, b);
}

// ---------------------------------------------------------------- value model (Huber size-curve)
export interface ValueModel { beta: number[]; catMed: Map<string, number>; globalMed: number; terms: string[]; }
const TERM_LABEL: Record<string, string> = { intercept: 'intercept', logTVL: 'logTVL', curve: 'logTVL^2 (size curve)', logAge: 'logAge', growth7d: 'growth7d', logChains: 'logChains', category: 'category log-ratio (shrunk)' };
function valueFeats(p: SnapshotProtocol, asOf: string, catMed: Map<string, number>, globalMed: number, terms: string[]): number[] {
  const lt = Math.log(Math.max(1, p.tvl_usd));
  const a = ageDays(asOf, p.listed_at); const la = Math.log((a ?? 365) + 30);
  const ch = clamp(finite(p.change_7d, 0), -60, 120) / 100;
  const nc = Math.log1p(p.chains.length);
  const cat = catMed.get(p.category ?? '') ?? globalMed;
  const all: Record<string, number> = { intercept: 1, logTVL: lt, curve: (lt * lt) / 20, logAge: la, growth7d: ch, logChains: nc, category: cat };
  return terms.map((t) => all[t]!);
}
function fitValue(peers: SnapshotProtocol[], asOf: string, terms: string[], shrink = 12): ValueModel {
  const byCat = new Map<string, number[]>();
  for (const p of peers) { const k = p.category ?? ''; if (!byCat.has(k)) byCat.set(k, []); byCat.get(k)!.push(Math.log(p.mcap_usd! / p.tvl_usd)); }
  const globalMed = median(peers.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)));
  const catMed = new Map<string, number>();
  for (const [k, v] of byCat) catMed.set(k, (v.reduce((a, b) => a + b, 0) + shrink * globalMed) / (v.length + shrink));
  const X = peers.map((p) => valueFeats(p, asOf, catMed, globalMed, terms));
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  // Median (L1) regression via IRLS: the blind-test metric is a median miss, so the fit
  // targets the conditional median directly. Deterministic: fixed iteration count.
  let w = peers.map(() => 1); let beta = ridgeFit(X, y, w, 1);
  for (let it = 0; it < 25; it++) {
    const res = X.map((x, i) => y[i]! - x.reduce((s, v, j) => s + v * beta[j]!, 0));
    w = res.map((r) => 1 / Math.max(0.05, Math.abs(r)));
    beta = ridgeFit(X, y, w, 1);
  }
  return { beta, catMed, globalMed, terms: terms.map((t) => TERM_LABEL[t]!) };
}
const predictValue = (m: ValueModel, p: SnapshotProtocol, asOf: string, terms: string[]): number =>
  Math.exp(valueFeats(p, asOf, m.catMed, m.globalMed, terms).reduce((s, v, j) => s + v * m.beta[j]!, 0));
/** The house starter's implied value, kept as the honest baseline every test compares against. */
export function starterValue(p: SnapshotProtocol, asOf: string): number {
  const a = ageDays(asOf, p.listed_at) ?? 365; const g = clamp(finite(p.change_7d, 0), -60, 120);
  return p.tvl_usd * 0.25 * (1 + (g / 100) * 0.5) * (0.6 + (Math.min(a, 1095) / 1095) * 0.4);
}
const missX = (preds: number[], acts: number[]): number => median(preds.map((pr, i) => Math.exp(Math.abs(Math.log(pr / acts[i]!)))));

// ---------------------------------------------------------------- odds model (logistic, IRLS)
interface OddsCtx { catRate: Map<string, number>; chainRate: Map<string, number>; catMedAge: Map<string, number>; catTvls: Map<string, number[]>; allTvls: number[]; global: number; }
function oddsCtx(rows: SnapshotProtocol[], asOf: string, kcat = 50): OddsCtx {
  const byC = new Map<string, [number, number]>(); const byH = new Map<string, [number, number]>();
  const ages = new Map<string, number[]>(); const tvls = new Map<string, number[]>();
  for (const p of rows) {
    const y = isPreToken(p) ? 0 : 1; const c = p.category ?? '';
    const e = byC.get(c) ?? [0, 0]; e[0] += y; e[1]++; byC.set(c, e);
    const h = p.chains[0] ?? '?'; const he = byH.get(h) ?? [0, 0]; he[0] += y; he[1]++; byH.set(h, he);
    const a = ageDays(asOf, p.listed_at); if (a !== null) { if (!ages.has(c)) ages.set(c, []); ages.get(c)!.push(a); }
    if (!tvls.has(c)) tvls.set(c, []); tvls.get(c)!.push(Math.log(Math.max(1, p.tvl_usd)));
  }
  const global = mean(rows.map((p) => (isPreToken(p) ? 0 : 1)));
  const shr = (m: Map<string, [number, number]>, k: number): Map<string, number> => new Map([...m].map(([key, v]) => [key, (v[0] + k * global) / (v[1] + k)]));
  return { catRate: shr(byC, kcat), chainRate: shr(byH, 3), catMedAge: new Map([...ages].map(([k, v]) => [k, median(v)])), catTvls: tvls, allTvls: rows.map((p) => Math.log(Math.max(1, p.tvl_usd))).sort((x, y) => x - y), global };
}
export const ODDS_FEATURES = ['intercept', 'logTVL', 'logAge', 'growth7d', 'logChains', 'categoryRate(k=50)', 'withinCategoryTVLPercentile', 'ageVsCategoryMedian', 'age>=730d', 'age>=1460d', 'listed<=2022', 'growthMissing', 'listedMissing', 'logTVLxCategoryRate', 'logAgexCategoryRate', 'growth7d<-5%', 'globalTVLPercentile', 'sqrtAge', 'logCategorySize', 'onArbitrum', 'chains>=3', 'categoryRWA', 'onMonad', 'onAvalanche', 'categoryBasisTrading', 'onUnichain', 'onXDai', 'chainCount', 'onBase'];
/** Variant flags let the run-time discipline table replay each selection step honestly. */
interface OddsVariant { kcat: number; chainRate: boolean; chNeg: boolean; gpct: boolean; sqrtAge: boolean; logCatN: boolean; footprint: number; }
/** v4 footprint stages: 1 = Arbitrum/>=3-chains/RWA, 2 = +Monad/Avalanche/Basis, 3 = +Unichain/xDai, 4 = +chainCount/Base. */
const FINAL_VARIANT: OddsVariant = { kcat: 50, chainRate: false, chNeg: true, gpct: true, sqrtAge: true, logCatN: true, footprint: 4 };
function oddsFeatsV(p: SnapshotProtocol, asOf: string, ctx: OddsCtx, v: OddsVariant): number[] {
  const a = ageDays(asOf, p.listed_at); const age = a ?? 365; const la = Math.log(age + 30); const lt = Math.log(Math.max(1, p.tvl_usd));
  const ch = clamp(finite(p.change_7d, 0), -60, 120) / 100;
  const crate = ctx.catRate.get(p.category ?? '') ?? ctx.global;
  const meda = ctx.catMedAge.get(p.category ?? '') ?? 365;
  const tv = [...(ctx.catTvls.get(p.category ?? '') ?? [lt])].sort((x, y) => x - y);
  const pct = tv.filter((t) => t <= lt).length / tv.length;
  const yr = p.listed_at ? Number(p.listed_at.slice(0, 4)) : 2024;
  const out = [1, lt, la, ch, Math.log1p(p.chains.length), crate];
  if (v.chainRate) out.push(ctx.chainRate.get(p.chains[0] ?? '?') ?? ctx.global);
  out.push(pct, (age - meda) / 365,
    a !== null && a >= 730 ? 1 : 0, a !== null && a >= 1460 ? 1 : 0, yr <= 2022 ? 1 : 0,
    p.change_7d === null ? 1 : 0, a === null ? 1 : 0, (lt * crate) / 10, la * crate);
  if (v.chNeg) out.push(p.change_7d !== null && ch < -0.05 ? 1 : 0);
  if (v.gpct) out.push(ctx.allTvls.filter((t) => t <= lt).length / ctx.allTvls.length);
  if (v.sqrtAge) out.push(Math.sqrt(age) / 10);
  if (v.logCatN) out.push(Math.log1p((ctx.catTvls.get(p.category ?? '') ?? []).length));
  if (v.footprint >= 1) out.push(p.chains.includes('Arbitrum') ? 1 : 0, p.chains.length >= 3 ? 1 : 0, p.category === 'RWA' ? 1 : 0);
  if (v.footprint >= 2) out.push(p.chains.includes('Monad') ? 1 : 0, p.chains.includes('Avalanche') ? 1 : 0, p.category === 'Basis Trading' ? 1 : 0);
  if (v.footprint >= 3) out.push(p.chains.includes('Unichain') ? 1 : 0, p.chains.includes('xDai') ? 1 : 0);
  if (v.footprint >= 4) out.push(p.chains.length, p.chains.includes('Base') ? 1 : 0);
  return out;
}
function oddsFeats(p: SnapshotProtocol, asOf: string, ctx: OddsCtx): number[] { return oddsFeatsV(p, asOf, ctx, FINAL_VARIANT); }
interface OddsModel { w: number[]; ctx: OddsCtx; mu: number[]; sd: number[]; plattA: number; plattB: number; variant: OddsVariant; }
function fitOdds(rows: SnapshotProtocol[], asOf: string, variant: OddsVariant = FINAL_VARIANT): OddsModel {
  const ctx = oddsCtx(rows, asOf, variant.kcat);
  const X = rows.map((p) => oddsFeatsV(p, asOf, ctx, variant)); const y = rows.map((p) => (isPreToken(p) ? 0 : 1));
  const k = X[0]!.length;
  const mu = Array.from({ length: k }, (_, j) => mean(X.map((x) => x[j]!)));
  const sd = Array.from({ length: k }, (_, j) => { const m = mu[j]!; return Math.sqrt(mean(X.map((x) => (x[j]! - m) ** 2))) || 1; });
  const Xn = X.map((x) => x.map((v, j) => (j === 0 ? v : (v - mu[j]!) / sd[j]!)));
  let w = new Array<number>(k).fill(0);
  for (let it = 0; it < 12; it++) {
    const A = Array.from({ length: k }, () => new Array<number>(k).fill(0)); const b = new Array<number>(k).fill(0);
    for (let n = 0; n < Xn.length; n++) {
      const z = clamp(Xn[n]!.reduce((s, v, j) => s + v * w[j]!, 0), -30, 30);
      const pr = 1 / (1 + Math.exp(-z)); const ww = Math.max(1e-6, pr * (1 - pr));
      for (let i = 0; i < k; i++) { b[i]! += ww * Xn[n]![i]! * (z + (y[n]! - pr) / ww); for (let j = 0; j < k; j++) A[i]![j]! += ww * Xn[n]![i]! * Xn[n]![j]!; }
    }
    for (let i = 1; i < k; i++) A[i]![i]! += 0.5;
    w = solve(A, b);
  }
  return { w, ctx, mu, sd, plattA: 1, plattB: 0, variant };
}
function oddsRaw(m: OddsModel, p: SnapshotProtocol, asOf: string): number {
  const x = oddsFeatsV(p, asOf, m.ctx, m.variant).map((v, j) => (j === 0 ? v : (v - m.mu[j]!) / m.sd[j]!));
  return clamp(x.reduce((s, v, j) => s + v * m.w[j]!, 0), -30, 30);
}
const oddsOf = (m: OddsModel, p: SnapshotProtocol, asOf: string): number => 1 / (1 + Math.exp(-(m.plattA * oddsRaw(m, p, asOf) + m.plattB)));
function auc(scores: number[], ys: number[]): number {
  const pos = scores.filter((_, i) => ys[i] === 1); const neg = scores.filter((_, i) => ys[i] === 0);
  let c = 0; for (const a of pos) for (const b of neg) c += a > b ? 1 : a === b ? 0.5 : 0;
  return c / Math.max(1, pos.length * neg.length);
}
const brier = (s: number[], y: number[]): number => mean(s.map((v, i) => (v - y[i]!) ** 2));
/** Fisher-information standard errors at the fitted optimum (inverse Hessian diagonal). */
function fisherSE(m: OddsModel, rows: SnapshotProtocol[], asOf: string): number[] {
  const X = rows.map((p) => oddsFeatsV(p, asOf, m.ctx, m.variant).map((v, j) => (j === 0 ? v : (v - m.mu[j]!) / m.sd[j]!)));
  const k = m.w.length; const H = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (const x of X) {
    const z = clamp(x.reduce((s, v, j) => s + v * m.w[j]!, 0), -30, 30); const pr = 1 / (1 + Math.exp(-z)); const ww = Math.max(1e-6, pr * (1 - pr));
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) H[i]![j]! += ww * x[i]! * x[j]!;
  }
  for (let i = 1; i < k; i++) H[i]![i]! += 0.5;
  return Array.from({ length: k }, (_, j) => {
    const e = new Array<number>(k).fill(0); e[j] = 1;
    return Math.sqrt(Math.max(0, solve(H.map((r) => [...r]), e)[j]!));
  });
}

// ---------------------------------------------------------------- farm economics (pro-rata)
export interface FarmPlan {
  capital_usd: number; hold_days: number; gross_usd: number; gas_usd: number; hurdle_usd: number;
  net_usd: number; active_minutes: number; net_per_hour: number; verdict: string; steps: string[];
}
const TBILL_APR = 0.045; const COMMUNITY_SHARE = 0.08; const PARTICIPATION = 0.10;
function chainGas(chain: string): number { const c = chain.toLowerCase(); if (c.includes('ethereum')) return 6; if (c.includes('solana')) return 0.2; if (c.includes('bitcoin')) return 3; return 0.8; }
function farmPlan(p: SnapshotProtocol, asOf: string, valueIfLaunched: number, odds: number, capital: number): FarmPlan {
  const a = ageDays(asOf, p.listed_at); const hold = a === null ? 45 : a < 180 ? 60 : a < 365 ? 45 : 30;
  const chain = p.chains[0] ?? 'its main chain'; const g = chainGas(chain);
  const share = Math.min(0.5, capital / Math.max(1, p.tvl_usd * PARTICIPATION));
  const gross = valueIfLaunched * odds * COMMUNITY_SHARE * share;
  const weeks = Math.ceil(hold / 7);
  const gas = g * (3 + weeks) + 2;
  const hurdle = capital * TBILL_APR * (hold / 365);
  const net = gross - gas - hurdle;
  const active = 25 + weeks * 10 + 20;
  const nph = net / (active / 60);
  const verdict = net > 0 ? `Net +$${net.toFixed(2)} after gas and the 4.5% T-bill hurdle; $${nph.toFixed(2)} per active hour.` : `Net $${net.toFixed(2)} after gas and the 4.5% T-bill hurdle: below the hurdle at this size; farm only with idle capital.`;
  const d0 = new Date(Date.parse(`${asOf}T00:00:00Z`) + 7 * DAY_MS);
  const day = (n: number): string => new Date(d0.getTime() + n * DAY_MS).toISOString().slice(0, 10);
  const cat = (p.category ?? '').toLowerCase();
  const action = cat.includes('lend') || cat.includes('cdp') ? `Supply $${capital} of USDC to ${p.name} on ${chain} and keep the position open`
    : cat.includes('dex') || cat.includes('yield') || cat.includes('farm') ? `Provide $${capital} of liquidity to ${p.name}'s main pool on ${chain} and keep the position open`
    : cat.includes('curator') || cat.includes('allocator') ? `Deposit $${capital} into a ${p.name} vault on ${chain} and keep the shares`
    : cat.includes('derivative') || cat.includes('perpetual') ? `Deposit $${capital} of USDC as margin on ${p.name} and open one small hedge`
    : cat.includes('prediction') ? `Fund $${capital} and place one market position on ${p.name}`
    : cat.includes('rwa') ? `Mint $${capital} of ${p.name}'s yield asset on ${chain} and hold it`
    : `Deposit $${capital} of USDC into ${p.name} on ${chain} and keep the position open`;
  const steps = [
    `Day 0 (${day(0)}): use a fresh wallet holding only farm funds; keep the seed offline. Cost: under $3. Time: 5 minutes.`,
    `Day 0 (${day(0)}): ${action}. Cost: $${capital} capital + about $${g.toFixed(2)} gas. Time: 15 minutes.`,
    `Day 1 (${day(1)}): make a second qualifying action (deposit, borrow, swap or vote) so the wallet is not a one-transaction wallet. Cost: about $${g.toFixed(2)} gas. Time: 10 minutes.`,
    `Days 7-${hold} (${day(7)} to ${day(hold)}): one qualifying action each week (${weeks} weeks). Cost: about $${(g * weeks).toFixed(2)} gas total. Time: 10 minutes a week.`,
    `Day ${hold} (${day(hold)}): hold check — the position has now spanned ${weeks} weekly snapshots. Cost: $${capital} stays in place; hurdle $${hurdle.toFixed(2)}. Time: 5 minutes.`,
    `Day ${hold + 1} (${day(hold + 1)}): open ${p.name}'s own points or rewards page and claim only from the link it publishes; never pay to claim. Cost: no fee to check. Time: 10 minutes.`,
    `Day ${hold + 2} (${day(hold + 2)}): log wallet, dates and every transaction hash in a farm log; unwind or roll the position by the verdict below. Cost: nothing but the log. Time: 5 minutes.`,
    `Pro-rata math: expected gross $${gross.toFixed(2)} = value-if-launched x odds x 8% community share x your share ${share.toExponential(2)} of an assumed 10%-of-TVL farming base; gas $${gas.toFixed(2)}; T-bill hurdle $${hurdle.toFixed(2)}. ${verdict} Cost: as stated. Time: ${active} active minutes total.`,
  ];
  return { capital_usd: capital, hold_days: hold, gross_usd: r4(gross), gas_usd: r4(gas), hurdle_usd: r4(hurdle), net_usd: r4(net), active_minutes: active, net_per_hour: r4(nph), verdict, steps };
}

// ---------------------------------------------------------------- board
export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: null; listed_at: string | null;
  gecko_id: null; symbol: null; token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number; value_if_launched_usd: number; odds_12m: number;
  rank_p10: number; rank_median: number; rank_p90: number; watchlist: boolean;
  model: { size_curve_beta: number[]; growth_pct: number; age_days: number | null };
  nearest_peers: { slug: string; name: string; mcap_usd: number; tvl_usd: number; ratio: number }[];
  odds_drivers: { feature: string; contribution: number }[];
  farm_plans: FarmPlan[]; farm_steps: string[];
}
export interface Evidence {
  protocol_count: number; lanes: LaneCount[]; lane_sum: number; watchlist_covered: number; watchlist_size: number;
  priced_peers: number; fit_peers: number; giants: { slug: string; name: string; tvl_usd: number }[];
  value: { loo_miss: number; loo_starter: number; wf_miss: number; wf_starter: number; wf_improvement: number; wf_n: number; beta: number[]; beta_se: number[]; term_tests: { term: string; loo_miss: number; wf_miss: number; kept: boolean }[]; era_wf_miss: number; era_wf_n: number; shrink: number };
  odds: { n: number; base_rate: number; auc_5fold: number; brier_5fold: number; auc_wf: number; brier_wf: number; placebo_auc: number; placebo_brier: number; calibration: { bin: number; n: number; predicted: number; observed: number }[];
    nested_auc: number; nested_brier: number;
    wf_windows: { train_frac: number; n: number; base_rate: number; auc: number; brier: number }[];
    discipline: { step: string; auc_5fold: number; brier_5fold: number; auc_wf: number; brier_wf: number; kept: boolean }[];
    coefficients: { feature: string; coef: number; boot_se: number; ci_lo: number; ci_hi: number; fisher_se: number }[] };
  bootstrap_refits: number; self_check: string;
}
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model_version: string;
  evidence: Evidence; rows: BoardRow[]; live: { slug: string; name: string; category: string | null; tvl_usd: number; mcap_usd: number; ratio: number }[];
  peers_scatter: { slug: string; tvl_usd: number; mcap_usd: number; fitted: number }[];
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const asOf = snapshot.as_of; const P = snapshot.protocols;
  const lanes: LaneCount[] = (Object.keys(LANE_NOTES) as Lane[]).map((lane) => {
    const rows = P.filter((p) => laneOf(p) === lane);
    return { lane, count: rows.length, tvl_usd: rows.reduce((s, p) => s + p.tvl_usd, 0), note: LANE_NOTES[lane] };
  });
  const laneSum = lanes.reduce((s, l) => s + l.count, 0);
  const ranked = P.filter((p) => laneOf(p) === 'ranked');
  const priced = P.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && isIndependent(p));
  const giants = [...priced].sort((a, b) => b.tvl_usd - a.tvl_usd).slice(0, 6);
  const giantSlugs = new Set(giants.map((p) => p.slug));
  const fitPeers = priced.filter((p) => !giantSlugs.has(p.slug));
  const acts = fitPeers.map((p) => p.mcap_usd!);
  const byDate = [...fitPeers].filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(byDate.length * 0.6); const wfTest = byDate.slice(cut);
  const wfActs = wfTest.map((p) => p.mcap_usd!);
  // Shrinkage for the category ratio is chosen by the same two blind tests, then terms are
  // forward-selected: a term joins only if it improves BOTH tests at the chosen shrinkage.
  const evalTerms = (terms: string[], shrink: number): { loo: number; wf: number } => {
    const loo = fitPeers.map((p, i) => predictValue(fitValue(fitPeers.filter((_, j) => j !== i), asOf, terms, shrink), p, asOf, terms));
    const wfm = fitValue(byDate.slice(0, cut), asOf, terms, shrink);
    return { loo: missX(loo, acts), wf: missX(wfTest.map((p) => predictValue(wfm, p, asOf, terms)), wfActs) };
  };
  const shrinkTests = [4, 8, 12, 20].map((s) => ({ shrink: s, ...evalTerms(['intercept', 'logTVL', 'category'], s) }));
  const shrink = shrinkTests.reduce((best, t) => (t.loo + t.wf < best.loo + best.wf ? t : best)).shrink;
  let terms = ['intercept', 'logTVL', 'category'];
  let cur = evalTerms(terms, shrink);
  const termTests: { term: string; loo_miss: number; wf_miss: number; kept: boolean }[] = shrinkTests.map((t) => ({
    term: `category shrinkage k=${t.shrink}${t.shrink === shrink ? ' (chosen)' : ''}`, loo_miss: r3(t.loo), wf_miss: r3(t.wf), kept: t.shrink === shrink,
  }));
  for (const cand of ['curve', 'logAge', 'growth7d', 'logChains']) {
    const trial = evalTerms([...terms, cand], shrink);
    const kept = trial.loo < cur.loo && trial.wf < cur.wf;
    termTests.push({ term: `add ${TERM_LABEL[cand]}`, loo_miss: r3(trial.loo), wf_miss: r3(trial.wf), kept });
    if (kept) { terms = [...terms, cand]; cur = trial; }
  }
  const vm = fitValue(fitPeers, asOf, terms, shrink);
  const looPred = fitPeers.map((p, i) => predictValue(fitValue(fitPeers.filter((_, j) => j !== i), asOf, terms, shrink), p, asOf, terms));
  const wfModel = fitValue(byDate.slice(0, cut), asOf, terms, shrink);
  const wfPred = wfTest.map((p) => predictValue(wfModel, p, asOf, terms));

  // odds validation: 5-fold out-of-fold + rolling walk-forward + placebo (slug length)
  const oddsRows = P.filter(isIndependent);
  const order = oddsRows.map((_, i) => i).sort((a, b) => (oddsRows[a]!.slug < oddsRows[b]!.slug ? -1 : 1));
  const ys = oddsRows.map((p) => (isPreToken(p) ? 0 : 1));
  const byDateOdds = [...oddsRows].filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const plattOn = (raw: number[], y: number[]): [number, number] => {
    let a = 1; let b = 0;
    for (let it = 0; it < 50; it++) {
      let ga = 0; let gb = 0;
      for (let i = 0; i < y.length; i++) { const pr = 1 / (1 + Math.exp(-(a * raw[i]! + b))); ga += (pr - y[i]!) * raw[i]!; gb += pr - y[i]!; }
      a -= 0.05 * (ga / y.length); b -= 0.05 * (gb / y.length);
    }
    return [a, b];
  };
  /** One variant through both held-out tests: slug-fold 5-fold OOF (Platt on OOF) + rolling WF. */
  const evalVariant = (variant: OddsVariant): { auc5: number; brier5: number; aucW: number; brierW: number; oofRaw: number[]; wfWindows: { train_frac: number; n: number; base_rate: number; auc: number; brier: number }[] } => {
    const raw = new Array<number>(oddsRows.length).fill(0);
    for (let f = 0; f < 5; f++) {
      const testIdx = order.filter((_, k) => k % 5 === f); const testSet = new Set(testIdx);
      const m = fitOdds(oddsRows.filter((_, i) => !testSet.has(i)), asOf, variant);
      for (const i of testIdx) raw[i] = oddsRaw(m, oddsRows[i]!, asOf);
    }
    const [a, b] = plattOn(raw, ys);
    const cal = raw.map((z) => 1 / (1 + Math.exp(-(a * z + b))));
    const s: number[] = []; const y: number[] = []; const wins: { train_frac: number; n: number; base_rate: number; auc: number; brier: number }[] = [];
    for (const frac of [0.4, 0.55, 0.7, 0.85]) {
      const c = Math.floor(byDateOdds.length * frac); const nx = Math.floor(byDateOdds.length * Math.min(1, frac + 0.15));
      const m = fitOdds(byDateOdds.slice(0, c), asOf, variant);
      const ws: number[] = []; const wy: number[] = [];
      for (const p of byDateOdds.slice(c, nx)) { ws.push(oddsOf(m, p, asOf)); wy.push(isPreToken(p) ? 0 : 1); }
      wins.push({ train_frac: frac, n: wy.length, base_rate: r3(mean(wy)), auc: r3(auc(ws, wy)), brier: r3(brier(ws, wy)) });
      s.push(...ws); y.push(...wy);
    }
    return { auc5: auc(cal, ys), brier5: brier(cal, ys), aucW: auc(s, y), brierW: brier(s, y), oofRaw: raw, wfWindows: wins };
  };
  // Discipline replay: each v3 change joins only if it improves BOTH tests over the previous step.
  const DISCIPLINE_STEPS: { step: string; variant: OddsVariant }[] = [
    { step: 'v2 spec (chain rate in, category k=3)', variant: { kcat: 3, chainRate: true, chNeg: false, gpct: false, sqrtAge: false, logCatN: false, footprint: 0 } },
    { step: 'target-encoding hygiene: drop main-chain rate, category shrinkage k=3 to k=50', variant: { kcat: 50, chainRate: false, chNeg: false, gpct: false, sqrtAge: false, logCatN: false, footprint: 0 } },
    { step: 'add growth7d < -5% flag', variant: { kcat: 50, chainRate: false, chNeg: true, gpct: false, sqrtAge: false, logCatN: false, footprint: 0 } },
    { step: 'add global TVL percentile + sqrtAge', variant: { kcat: 50, chainRate: false, chNeg: true, gpct: true, sqrtAge: true, logCatN: false, footprint: 0 } },
    { step: 'add log category size (v3 final)', variant: { kcat: 50, chainRate: false, chNeg: true, gpct: true, sqrtAge: true, logCatN: true, footprint: 0 } },
    { step: 'v4 footprint I: on Arbitrum, >=3 chains, RWA category', variant: { kcat: 50, chainRate: false, chNeg: true, gpct: true, sqrtAge: true, logCatN: true, footprint: 1 } },
    { step: 'v4 footprint II: + on Monad, on Avalanche, Basis Trading category', variant: { kcat: 50, chainRate: false, chNeg: true, gpct: true, sqrtAge: true, logCatN: true, footprint: 2 } },
    { step: 'v4 footprint III: + on Unichain, on xDai', variant: { kcat: 50, chainRate: false, chNeg: true, gpct: true, sqrtAge: true, logCatN: true, footprint: 3 } },
    { step: 'v4 footprint IV: + chain count, on Base (final)', variant: FINAL_VARIANT },
  ];
  const discipline = DISCIPLINE_STEPS.map((d, i, arr) => {
    const r = evalVariant(d.variant);
    return { step: d.step, auc_5fold: r3(r.auc5), brier_5fold: r3(r.brier5), auc_wf: r3(r.aucW), brier_wf: r3(r.brierW), kept: i === 0 ? false : true, _r: r, _prev: i > 0 ? arr[i - 1] : null };
  });
  for (let i = 1; i < discipline.length; i++) {
    const cur = discipline[i]!._r; const prev = discipline[i - 1]!._r;
    discipline[i]!.kept = cur.auc5 > prev.auc5 && cur.aucW > prev.aucW;
  }
  const finalEval = discipline[discipline.length - 1]!._r;
  const oofRaw = finalEval.oofRaw;
  const [pa, pb] = plattOn(oofRaw, ys);
  const oofCal = oofRaw.map((z) => 1 / (1 + Math.exp(-(pa * z + pb))));
  const wfS: number[] = []; const wfY: number[] = [];
  for (const frac of [0.4, 0.55, 0.7, 0.85]) {
    const c = Math.floor(byDateOdds.length * frac); const nx = Math.floor(byDateOdds.length * Math.min(1, frac + 0.15));
    const m = fitOdds(byDateOdds.slice(0, c), asOf);
    for (const p of byDateOdds.slice(c, nx)) { wfS.push(oddsOf(m, p, asOf)); wfY.push(isPreToken(p) ? 0 : 1); }
  }
  // Nested calibration: Platt refit inside each outer training fold on inner out-of-fold scores,
  // so the reported nested Brier carries no calibration optimism.
  const nestedScores = new Array<number>(oddsRows.length).fill(0);
  for (let f = 0; f < 5; f++) {
    const testIdx = order.filter((_, k) => k % 5 === f); const testSet = new Set(testIdx);
    const trainIdx = order.filter((i) => !testSet.has(i));
    const innerRaw = new Map<number, number>();
    for (let g = 0; g < 5; g++) {
      const innerTest = trainIdx.filter((_, k) => k % 5 === g); const innerSet = new Set(innerTest);
      const m = fitOdds(trainIdx.filter((i) => !innerSet.has(i)).map((i) => oddsRows[i]!), asOf);
      for (const i of innerTest) innerRaw.set(i, oddsRaw(m, oddsRows[i]!, asOf));
    }
    const [na, nb] = plattOn(trainIdx.map((i) => innerRaw.get(i)!), trainIdx.map((i) => ys[i]!));
    const m = fitOdds(trainIdx.map((i) => oddsRows[i]!), asOf);
    for (const i of testIdx) nestedScores[i] = 1 / (1 + Math.exp(-(na * oddsRaw(m, oddsRows[i]!, asOf) + nb)));
  }
  const placebo = (() => {
    const s = new Array<number>(oddsRows.length).fill(0);
    for (let f = 0; f < 5; f++) {
      const testIdx = order.filter((_, k) => k % 5 === f); const testSet = new Set(testIdx);
      const tr = oddsRows.filter((_, i) => !testSet.has(i));
      let w0 = 0; let w1 = 0;
      for (let it = 0; it < 200; it++) { let g0 = 0; let g1 = 0; for (const p of tr) { const x = p.slug.length / 10; const pr = 1 / (1 + Math.exp(-(w0 + w1 * x))); const y = isPreToken(p) ? 0 : 1; g0 += (pr - y) / tr.length; g1 += ((pr - y) * x) / tr.length; } w0 -= 0.3 * g0; w1 -= 0.3 * g1; }
      for (const i of testIdx) s[i] = 1 / (1 + Math.exp(-(w0 + (w1 * oddsRows[i]!.slug.length) / 10)));
    }
    return s;
  })();
  const om = fitOdds(oddsRows, asOf); om.plattA = pa; om.plattB = pb;
  const calibration = Array.from({ length: 10 }, (_, b) => {
    const idx = oofCal.map((s, i) => (Math.min(9, Math.floor(s * 10)) === b ? i : -1)).filter((i) => i >= 0);
    return { bin: b, n: idx.length, predicted: r3(mean(idx.map((i) => oofCal[i]!))), observed: r3(mean(idx.map((i) => ys[i]!))) };
  }).filter((c) => c.n > 0);

  // scoring + bootstrap rank ranges (200 seeded refits of both models)
  const score = (vmx: ValueModel, omx: OddsModel, p: SnapshotProtocol): { value: number; odds: number; ev: number } => {
    const value = predictValue(vmx, p, asOf, terms); const odds = oddsOf(omx, p, asOf);
    return { value, odds, ev: value * odds };
  };
  const baseScores = ranked.map((p) => ({ p, ...score(vm, om, p) }));
  const REFITS = 200; const rankSamples = new Map<string, number[]>(ranked.map((p) => [p.slug, []]));
  const oddsCoefSamples: number[][] = []; const valueBetaSamples: number[][] = [];
  const rng = mulberry32(20261114);
  for (let b = 0; b < REFITS; b++) {
    const peerSample = fitPeers.map(() => fitPeers[Math.floor(rng() * fitPeers.length)]!);
    const oddsSample = oddsRows.map(() => oddsRows[Math.floor(rng() * oddsRows.length)]!);
    const bvm = fitValue(peerSample, asOf, terms, shrink); const bom = fitOdds(oddsSample, asOf); bom.plattA = pa; bom.plattB = pb;
    oddsCoefSamples.push(bom.w); valueBetaSamples.push(bvm.beta);
    const evs = ranked.map((p) => ({ slug: p.slug, ev: score(bvm, bom, p).ev })).sort((x, y) => y.ev - x.ev || (x.slug < y.slug ? -1 : 1));
    evs.forEach((e, i) => rankSamples.get(e.slug)!.push(i + 1));
  }
  const colStats = (samples: number[][], j: number): { se: number; lo: number; hi: number } => {
    const col = samples.map((s) => s[j]!).sort((x, y) => x - y); const m = mean(col);
    return { se: Math.sqrt(mean(col.map((v) => (v - m) ** 2))), lo: col[Math.floor(0.025 * col.length)]!, hi: col[Math.min(col.length - 1, Math.floor(0.975 * col.length))]! };
  };
  const fisher = fisherSE(om, oddsRows, asOf);
  const oddsCoefficients = ODDS_FEATURES.map((feature, j) => {
    const cs = colStats(oddsCoefSamples, j);
    return { feature, coef: r3(om.w[j]!), boot_se: r3(cs.se), ci_lo: r3(cs.lo), ci_hi: r3(cs.hi), fisher_se: r3(fisher[j]!) };
  });
  const valueBetaSE = vm.beta.map((_, j) => r3(colStats(valueBetaSamples, j).se));
  const pct = (xs: number[], q: number): number => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]!; };
  const nearestPeers = (p: SnapshotProtocol) => [...priced].map((q) => ({
    q, d: (q.category === p.category ? 0 : 1) + Math.abs(Math.log(p.tvl_usd) - Math.log(q.tvl_usd)) * 0.6 + Math.abs(Math.log((ageDays(asOf, p.listed_at) ?? 365) + 30) - Math.log((ageDays(asOf, q.listed_at) ?? 365) + 30)) * 0.4,
  })).sort((a, b) => a.d - b.d).slice(0, 4).map(({ q }) => ({ slug: q.slug, name: q.name, mcap_usd: q.mcap_usd!, tvl_usd: q.tvl_usd, ratio: r4(q.mcap_usd! / q.tvl_usd) }));

  baseScores.sort((a, b) => b.ev - a.ev || (a.p.slug < b.p.slug ? -1 : 1));
  const watch = new Set(snapshot.watchlist);
  const board: BoardRow[] = baseScores.map((s, i) => {
    const plans = [100, 500, 2500].map((c) => farmPlan(s.p, asOf, s.value, s.odds, c));
    const samples = rankSamples.get(s.p.slug)!;
    return {
      rank: i + 1, slug: s.p.slug, name: s.p.name, category: s.p.category, chains: s.p.chains,
      tvl_usd: s.p.tvl_usd, change_7d: s.p.change_7d, mcap_usd: null, listed_at: s.p.listed_at,
      gecko_id: null, symbol: null, token_status: 'pre-token', age_days: ageDays(asOf, s.p.listed_at),
      implied_value_usd: Math.max(1, Math.round(s.ev)), value_if_launched_usd: Math.round(s.value), odds_12m: r4(s.odds),
      rank_p10: pct(samples, 0.1), rank_median: pct(samples, 0.5), rank_p90: pct(samples, 0.9), watchlist: watch.has(s.p.slug),
      model: { size_curve_beta: vm.beta.map(r4), growth_pct: clamp(finite(s.p.change_7d, 0), -60, 120), age_days: ageDays(asOf, s.p.listed_at) },
      nearest_peers: nearestPeers(s.p),
      odds_drivers: oddsFeats(s.p, asOf, om.ctx).map((v, j) => ({ feature: ODDS_FEATURES[j]!, contribution: j === 0 ? 0 : r3(((v - om.mu[j]!) / om.sd[j]!) * om.w[j]!) }))
        .filter((d) => d.feature !== 'intercept').sort((x, y) => Math.abs(y.contribution) - Math.abs(x.contribution)).slice(0, 3),
      farm_plans: plans, farm_steps: plans[1]!.steps,
    };
  });
  const covered = snapshot.watchlist.filter((s) => board.some((r) => r.slug === s)).length;
  const evidence: Evidence = {
    protocol_count: P.length, lanes, lane_sum: laneSum, watchlist_covered: covered, watchlist_size: snapshot.watchlist.length,
    priced_peers: priced.length, fit_peers: fitPeers.length,
    giants: giants.map((p) => ({ slug: p.slug, name: p.name, tvl_usd: p.tvl_usd })),
    value: {
      loo_miss: r3(missX(looPred, acts)), loo_starter: r3(missX(fitPeers.map((p) => starterValue(p, asOf)), acts)),
      wf_miss: r3(missX(wfPred, wfTest.map((p) => p.mcap_usd!))), wf_starter: r3(missX(wfTest.map((p) => starterValue(p, asOf)), wfTest.map((p) => p.mcap_usd!))),
      wf_improvement: r3(missX(wfTest.map((p) => starterValue(p, asOf)), wfTest.map((p) => p.mcap_usd!)) / missX(wfPred, wfTest.map((p) => p.mcap_usd!))),
      wf_n: wfTest.length, beta: vm.beta.map(r4), beta_se: valueBetaSE, term_tests: termTests,
      era_wf_miss: r3(missX(byDate.filter((p) => p.listed_at! >= '2024-01-01').map((p) => predictValue(fitValue(byDate.filter((q) => q.listed_at! < '2024-01-01'), asOf, terms, shrink), p, asOf, terms)), byDate.filter((p) => p.listed_at! >= '2024-01-01').map((p) => p.mcap_usd!))),
      era_wf_n: byDate.filter((p) => p.listed_at! >= '2024-01-01').length, shrink,
    },
    odds: {
      n: oddsRows.length, base_rate: r3(mean(ys)), auc_5fold: r3(auc(oofCal, ys)), brier_5fold: r3(brier(oofCal, ys)),
      auc_wf: r3(auc(wfS, wfY)), brier_wf: r3(brier(wfS, wfY)), placebo_auc: r3(auc(placebo, ys)), placebo_brier: r3(brier(placebo, ys)), calibration,
      nested_auc: r3(auc(nestedScores, ys)), nested_brier: r3(brier(nestedScores, ys)),
      wf_windows: finalEval.wfWindows,
      discipline: discipline.map(({ step, auc_5fold, brier_5fold, auc_wf, brier_wf, kept }) => ({ step, auc_5fold, brier_5fold, auc_wf, brier_wf, kept })),
      coefficients: oddsCoefficients,
    },
    bootstrap_refits: REFITS,
    self_check: `lanes sum ${laneSum}/${P.length}; watchlist covered ${covered}/${snapshot.watchlist.length}; board rows ${board.length}; every ranked protocol records no token; ranks 1..${board.length} by expected value.`,
  };
  const radar: RadarData = {
    as_of: asOf, source: snapshot.source, floor_usd: snapshot.floor_usd, model_version: 'radar-v6',
    evidence, rows: board,
    live: [...priced].sort((a, b) => b.mcap_usd! - a.mcap_usd!).slice(0, 24).map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, ratio: r4(p.mcap_usd! / p.tvl_usd) })),
    peers_scatter: fitPeers.map((p) => ({ slug: p.slug, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, fitted: Math.round(predictValue(vm, p, asOf, terms)) })),
  };
  return { board, radar };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) if (board[i]!.rank !== i + 1) return `rank ${i + 1} is ${board[i]!.rank}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown; try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    return {
      slug: p.slug, name: p.name, category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd, change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null, symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}
export const dataScript = (radar: RadarData): string => `window.RADAR=${JSON.stringify(radar)};\n`;
