// Dormant Giants — a token launch radar that prices pre-token protocols with
// an uncertainty band, a confidence grade and a farm-cost score, instead of
// pretending one number is the truth.
// Reads the sealed DefiLlama snapshot, writes board.json, a static dashboard
// (with its data inlined as data.js), copies screenshots, writes dossier.json.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: Protocol[]; watchlist: string[]; }

const here = dirname(fileURLToPath(import.meta.url));
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && process.argv[at + 1]) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.slice(name.length + 3) : fallback;
}
const inputArg = arg('input', '/input/snapshot.json');
const inputFile = existsSync(inputArg) && statSync(inputArg).isDirectory() ? join(inputArg, 'snapshot.json') : inputArg;
if (!existsSync(inputFile)) { console.error(`no snapshot at ${inputFile}`); process.exit(1); }
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snap = JSON.parse(readFileSync(inputFile, 'utf8')) as Snapshot;
const watch = new Set(snap.watchlist);

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}
const median = (xs: number[]) => quantile([...xs].sort((a, b) => a - b), 0.5);

// ---- comparable set: token-bearing protocols, mcap/TVL multiple per category
const comps = snap.protocols.filter((p) => p.mcap_usd && p.mcap_usd > 0 && p.tvl_usd >= 5_000_000);
const ratioOf = (p: Protocol) => clamp(p.mcap_usd! / p.tvl_usd, 0.01, 3);
const globalMedian = median(comps.map(ratioOf));
const byCat = new Map<string, number[]>();
for (const p of comps) {
  const key = p.category ?? 'Other';
  if (!byCat.has(key)) byCat.set(key, []);
  byCat.get(key)!.push(ratioOf(p));
}
interface CatStat { ratio: number; lo: number; hi: number; n: number; }
function catStat(category: string | null): CatStat {
  const xs = [...(byCat.get(category ?? 'Other') ?? [])].sort((a, b) => a - b);
  const n = xs.length, w = n / (n + 4); // shrink thin categories toward the global median
  const shrink = (v: number) => Math.exp(w * Math.log(Math.max(v, 1e-6)) + (1 - w) * Math.log(globalMedian));
  if (!n) return { ratio: globalMedian, lo: globalMedian * 0.45, hi: globalMedian * 2.1, n: 0 };
  return { ratio: shrink(quantile(xs, 0.5)), lo: shrink(quantile(xs, 0.25)), hi: shrink(quantile(xs, 0.75)), n };
}

// ---- candidate pool: records no token, not a wrapped/staked/bridged product
const EXCLUDED_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
function isCandidate(p: Protocol): boolean {
  if (p.gecko_id || p.symbol) return false;
  if (p.category && EXCLUDED_CATS.has(p.category)) return false;
  if (/\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)) return false;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

const FARM_ACTION: Record<string, string> = {
  'Lending': 'supply a blue-chip asset and borrow a small amount against it, then repay and repeat weekly',
  'Dexs': 'provide liquidity in a major pair and route a few real swaps through the pool each week',
  'Yield': 'deposit into a core vault and let it compound, topping up after any points-program announcement',
  'Yield Aggregator': 'deposit into a core vault and let it compound, topping up after any points-program announcement',
  'Derivatives': 'open small, fully-collateralised positions and close them cleanly rather than chasing volume',
  'RWA': 'complete any identity checks early and hold a small position in the flagship product',
  'Restaking': 'restake a modest amount through the native flow and keep it parked through snapshot windows',
  'Basis Trading': 'hold the delta-neutral position through a full funding cycle instead of entering and exiting fast',
  'Risk Curators': 'allocate to a curated vault and stay through at least one full rebalancing cycle',
  'CDP': 'mint a small amount of the stablecoin against over-collateral and keep the position healthy',
  'Onchain Capital Allocator': 'deposit into the flagship strategy and leave it untouched through a full epoch',
  'Liquidity Manager': 'place a narrow-range position in a busy pair and rebalance it when it drifts out of range',
  'Chain': 'bridge a small amount in, use two or three native apps, and keep a balance on the chain',
};
function farmSteps(p: Protocol, chains: string): string[] {
  const action = FARM_ACTION[p.category ?? ''] ?? 'use the core product with real size, not dust, and repeat on a weekly cadence';
  return [
    `Start on ${chains}: bridge or buy a working balance there first, because ${p.name} activity only counts where its TVL actually sits.`,
    `Do the core action: ${action}. Size it like a real user would; sybil-style dust wallets are the first thing filtered out.`,
    `Stay for duration, not a weekend: keep the position open for 60-90 days and add a small top-up every two weeks so the history shows loyalty.`,
    `Cover the social layer: follow ${p.name}'s official channels, join its Discord or forum, and complete any quests or testnet tasks it publishes.`,
    `Watch for the snapshot signals: a points program, a foundation announcement or a governance forum launch usually precedes the token by weeks.`,
    `Protect the downside: cap total exposure at money you can leave locked, use a fresh wallet you control, and never sign approvals you cannot revoke.`,
  ];
}

// Curators and allocators mostly re-label TVL that already sits in other
// protocols, so their headline TVL double-counts the same dollars. Pricing
// them at face value would crown an accounting artefact; haircut instead.
const DOUBLE_COUNT_HAIRCUT: Record<string, number> = {
  'Risk Curators': 0.45, 'Onchain Capital Allocator': 0.65, 'Yield Aggregator': 0.8,
  'Liquidity Manager': 0.85,
};
const asOf = Date.parse(snap.as_of + 'T00:00:00Z');
interface Row {
  slug: string; name: string; rank: number; implied_value_usd: number; farm_steps: string[];
  category: string; chains: string[]; tvl_usd: number; change_7d: number | null;
  implied_low_usd: number; implied_high_usd: number; multiple: number;
  confidence: string; farm_score: number; watchlist: boolean; comp_ratio: number; comp_count: number;
  signal: string; haircut: number;
}
const rows: Row[] = snap.protocols.filter(isCandidate).map((p) => {
  const stat = catStat(p.category);
  const sizeDamp = Math.pow(p.tvl_usd / 1e8, -0.08);            // giants do not scale linearly
  const momentum = 1 + 0.25 * Math.tanh((p.change_7d ?? 0) / 25);
  const ageYears = p.listed_at ? Math.max(0, (asOf - Date.parse(p.listed_at)) / 3.156e10) : null;
  const maturity = ageYears === null ? 0.92 : 0.85 + 0.15 * (1 - Math.exp(-ageYears / 2));
  const breadth = Math.min(1.12, 1 + 0.03 * Math.log2(Math.max(1, p.chains.length)));
  const haircut = DOUBLE_COUNT_HAIRCUT[p.category ?? ''] ?? 1;
  const factor = sizeDamp * momentum * maturity * breadth * haircut;
  const implied = Math.max(1000, Math.round(p.tvl_usd * stat.ratio * factor));
  // Confidence is mostly about the comparable set: a giant with one peer is
  // still a guess, however big its TVL is.
  const confScore = (stat.n >= 8 ? 3 : stat.n >= 4 ? 2 : stat.n >= 2 ? 1 : 0)
    + (ageYears !== null && ageYears >= 1 ? 1 : 0);
  const confidence = confScore >= 4 ? 'A' : confScore >= 2 ? 'B' : 'C';
  const density = implied / Math.max(p.tvl_usd, 1);
  const farmScore = Math.round(clamp(
    46 + 30 * Math.tanh(Math.log10(Math.max(density, 1e-4)) + 0.75)
    + 9 * Math.tanh((p.change_7d ?? 0) / 30) + 3.5 * Math.log2(Math.max(1, p.chains.length))
    - 7 * Math.max(0, Math.log10(p.tvl_usd / 1e9))
    + (confidence === 'A' ? 4 : confidence === 'C' ? -5 : 0), 1, 99));
  const signal = haircut < 1 ? 'TVL double-count haircut applied'
    : density >= 0.35 && p.tvl_usd < 3e8 ? 'uncrowded value density'
    : (p.change_7d ?? 0) >= 15 ? 'TVL momentum surging'
    : p.tvl_usd >= 1e9 ? 'dormant giant'
    : stat.n < 2 ? 'thin comps — wide band'
    : p.chains.length >= 6 ? 'broad chain footprint'
    : 'steady compounder';
  return {
    slug: p.slug, name: p.name, rank: 0, implied_value_usd: implied,
    farm_steps: farmSteps(p, p.chains.slice(0, 3).join(', ') || 'its home chain'),
    category: p.category ?? 'Other', chains: p.chains, tvl_usd: p.tvl_usd, change_7d: p.change_7d,
    // Thin comparable sets collapse the IQR to a point; enforce a minimum
    // width that widens as confidence falls, so the band never lies.
    implied_low_usd: Math.max(500, Math.round(Math.min(p.tvl_usd * stat.lo * factor,
      implied * (confidence === 'A' ? 0.72 : confidence === 'B' ? 0.58 : 0.42)))),
    implied_high_usd: Math.round(Math.max(p.tvl_usd * stat.hi * factor,
      implied * (confidence === 'A' ? 1.45 : confidence === 'B' ? 1.8 : 2.4))),
    multiple: Math.round((implied / p.tvl_usd) * 1000) / 1000,
    confidence, farm_score: farmScore, watchlist: watch.has(p.slug),
    comp_ratio: Math.round(stat.ratio * 1000) / 1000, comp_count: stat.n,
    signal, haircut,
  };
}).sort((a, b) => b.implied_value_usd - a.implied_value_usd);
rows.forEach((r, i) => { r.rank = i + 1; });
const missing = snap.watchlist.filter((s) => !rows.some((r) => r.slug === s));
if (missing.length) { console.error(`watchlist not covered: ${missing.join(',')}`); process.exit(1); }

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), JSON.stringify({
  title: 'Dormant Giants — launch-value bands and farm-cost scores for pre-token protocols',
  as_of: snap.as_of, source: snap.source, floor_usd: snap.floor_usd,
  method: 'Category mcap/TVL multiples from token-bearing protocols, shrunk toward the global median; size-dampened, momentum-, maturity- and breadth-adjusted, with a double-count haircut for curators/allocators whose TVL re-labels other protocols. Bands are the category interquartile range; confidence grades the depth of the comparable set.',
  rows,
}, null, 1));

function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src)) {
    const s = join(src, name), d = join(dst, name);
    if (statSync(s).isDirectory()) copyTree(s, d); else copyFileSync(s, d);
  }
}
copyTree(join(here, 'dashboard'), join(out, 'dashboard'));
copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
// Compact data for the static page: arrays, not objects, so the dossier text stays whole.
const compact = rows.map((r) => [r.rank, r.name, r.slug, r.category, r.chains.join(' · '), r.tvl_usd,
  r.change_7d, r.implied_value_usd, r.implied_low_usd, r.implied_high_usd, r.multiple,
  r.confidence, r.farm_score, r.watchlist ? 1 : 0, r.comp_ratio, r.comp_count, r.signal]);
writeFileSync(join(out, 'dashboard', 'data.js'),
  `window.RADAR={asOf:${JSON.stringify(snap.as_of)},floor:${snap.floor_usd},watch:${snap.watchlist.length},rows:${JSON.stringify(compact)}};\n`);
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: 65536 }));
console.log(`board: ${rows.length} rows, watchlist ${snap.watchlist.length} covered, top: ${rows[0]!.name} $${rows[0]!.implied_value_usd}`);
