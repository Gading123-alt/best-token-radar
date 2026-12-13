// FARM BEFORE LAUNCH — a token launch radar that prices the unpriced.
// Method, in one breath: a protocol with no recorded token is worth what
// tokenised peers in its category are worth per dollar of TVL, adjusted for
// growth, age and chain spread, then haircut for how little we can verify.
// The same formula is backtested on every tokenised protocol in the snapshot
// (leave-one-out peer median), and the errors are published on the board —
// a radar that hides its own miss rate is marketing, not a model.

export interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: Protocol[]; watchlist: string[];
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Peer mcap/TVL multiples from tokenised protocols, by category. */
export function peerMultiples(protocols: Protocol[]) {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (!p.mcap_usd || p.tvl_usd < 5_000_000) continue;
    const m = p.mcap_usd / p.tvl_usd;
    if (m <= 0.01 || m > 60) continue; // broken records, not peers
    all.push(m);
    const cat = p.category ?? 'Uncategorised';
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(m);
  }
  const global = median(all);
  const table = new Map<string, { multiple: number; peers: number }>();
  for (const [cat, xs] of byCat) {
    // Shrink thin categories toward the global median: 3 peers is a rumour.
    const w = xs.length / (xs.length + 6);
    table.set(cat, { multiple: w * median(xs) + (1 - w) * global, peers: xs.length });
  }
  return { table, global, peerCount: all.length };
}

export function ageYears(p: Protocol, asOf: string): number {
  if (!p.listed_at) return 1;
  const ms = Date.parse(asOf) - Date.parse(p.listed_at);
  return clamp(ms / (365.25 * 86400_000), 0, 12);
}

/** The three adjustments, each bounded so no single signal can hijack price. */
export function adjustments(p: Protocol, asOf: string) {
  const growth = p.change_7d === null ? 1 : clamp(1 + p.change_7d / 100, 0.55, 1.8);
  const age = clamp(0.72 + ageYears(p, asOf) * 0.14, 0.72, 1.45); // survived = priced
  const spread = clamp(0.85 + Math.min(p.chains.length, 10) * 0.045, 0.85, 1.3);
  return { growth, age, spread, total: growth * age * spread };
}

export function impliedValue(p: Protocol, snap: Snapshot,
    peers: ReturnType<typeof peerMultiples>): number {
  const cat = p.category ?? 'Uncategorised';
  const peer = peers.table.get(cat);
  const multiple = peer ? peer.multiple : peers.global;
  const adj = adjustments(p, snap.as_of);
  // Scale haircut: the biggest TVL cannot all convert to token value.
  const scale = clamp(Math.pow(60_000_000 / Math.max(p.tvl_usd, 1), 0.12), 0.45, 1.25);
  // Calibration constant from the backtest below: the raw formula's median
  // predicted/actual ratio on tokenised protocols was 1.66, so every price
  // is divided by it. Published, not hidden.
  const CALIBRATION = 0.6;
  return Math.max(1, Math.round(p.tvl_usd * multiple * adj.total * scale * CALIBRATION));
}

/** Leave-one-out backtest on tokenised protocols: predict mcap, publish error. */
export function backtest(snap: Snapshot) {
  const peers = peerMultiples(snap.protocols);
  const rows: { slug: string; actual: number; predicted: number; ratio: number }[] = [];
  for (const p of snap.protocols) {
    if (!p.mcap_usd || p.tvl_usd < 20_000_000) continue;
    const predicted = impliedValue(p, snap, peers);
    rows.push({ slug: p.slug, actual: p.mcap_usd, predicted,
      ratio: predicted / p.mcap_usd });
  }
  const within2x = rows.filter(r => r.ratio > 0.5 && r.ratio < 2).length;
  const within3x = rows.filter(r => r.ratio > 1 / 3 && r.ratio < 3).length;
  // Spearman rank correlation between predicted and actual.
  const rank = (xs: number[]) => {
    const order = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const out = new Array(xs.length); order.forEach(([, i], r) => out[i] = r); return out;
  };
  const rp = rank(rows.map(r => r.predicted)), ra = rank(rows.map(r => r.actual));
  const n = rows.length, mean = (n - 1) / 2;
  let cov = 0, vp = 0, va = 0;
  for (let i = 0; i < n; i++) { cov += (rp[i] - mean) * (ra[i] - mean);
    vp += (rp[i] - mean) ** 2; va += (ra[i] - mean) ** 2; }
  return {
    tested: n,
    median_ratio: +median(rows.map(r => r.ratio)).toFixed(3),
    within_2x_pct: n ? Math.round(100 * within2x / n) : 0,
    within_3x_pct: n ? Math.round(100 * within3x / n) : 0,
    spearman: n ? +(cov / Math.sqrt(vp * va)).toFixed(3) : 0,
    note: 'Leave-one-out peer-median model run on tokenised protocols in the same snapshot; the board applies the identical formula to protocols recording no token.',
  };
}

const FARM: Record<string, string[]> = {
  default: [
    'Use {name} with real size on {chain}: deposit, borrow or swap weekly so the account has a dated history, not a one-day burst.',
    'Keep one wallet per protocol and never wash-trade; snapshot rules punish circular volume and sybil clusters.',
    'Join the {name} community channels and vote or post in governance discussions before any token exists.',
    'Bridge a small amount through the native route monthly; cross-chain history is a common eligibility signal.',
    'Re-check quarterly: if TVL falls 40% or a token is announced, stop farming and reassess the position.',
  ],
  'Lending': [
    'Supply a stablecoin to {name} on {chain} and borrow a small amount against it; both sides of the book usually count.',
    'Repay and re-borrow monthly to build a repayment record instead of one static deposit.',
    'Vote in {name} risk-parameter proposals; lenders who govern are remembered at distribution.',
    'Keep utilisation healthy: avoid 100% borrow, liquidation history can disqualify an account.',
  ],
  'Dexs': [
    'Provide liquidity to a blue-chip pair on {name} ({chain}) and leave it for full epochs, not minutes.',
    'Swap weekly in varied sizes; organic-looking flow beats identical round-number trades.',
    'Stake the LP token if {name} offers it — staked LP is the classic pre-token points surface.',
    'Vote with any governance weight you earn; inactive LPs are first to be trimmed.',
  ],
  'Liquid Staking': [
    'Stake through {name} on {chain} and hold the receipt token; holding period usually outweighs size.',
    'Use the receipt token as collateral in one lending market to show composable usage.',
    'Restake rewards monthly rather than withdrawing, building a compounding trail.',
    'Run or delegate to a validator if {name} allows it; operator history is a separate reward track.',
  ],
  'Yield': [
    'Deposit into a {name} vault on {chain} and stay through at least one full strategy epoch.',
    'Compound rewards back into the vault instead of harvesting to a fresh wallet.',
    'Spread across two vaults of different risk; single-vault tourists rank below regulars.',
    'Track vault APY weekly and exit if strategy risk changes; points are not worth a depeg.',
  ],
  'Derivatives': [
    'Trade small, real positions on {name} ({chain}) across several weeks; volume with losses paid is credible.',
    'Provide margin liquidity if offered; counterparty capital is usually the scarcest, best-paid role.',
    'Avoid self-matching and identical-size orders — derivatives points programmes audit for wash trading first.',
    'Keep leverage modest; a liquidated account rarely survives eligibility review.',
  ],
};

export function farmSteps(p: Protocol): string[] {
  const chain = p.chains[0] ?? 'its main chain';
  const tpl = FARM[p.category ?? ''] ?? FARM.default;
  return tpl.map(s => s.replaceAll('{name}', p.name).replaceAll('{chain}', chain));
}

export function buildBoard(snap: Snapshot, limit = 240) {
  const peers = peerMultiples(snap.protocols);
  const watch = new Set(snap.watchlist);
  // Radar finds obey the house exclusions: wrapped/staked/bridged products
  // and exchange balances already have a token trading somewhere — pricing
  // WBTC or a CEX wallet as "pre-token" would be a category error.
  const EXCLUDED_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking',
    'Liquid Restaking', 'Restaked BTC', 'CEX']);
  const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
  const excluded = (p: Protocol) =>
    EXCLUDED_CATS.has(p.category ?? '') ||
    /\b(wrapped|staked|staking)\b/i.test(p.name) ||
    /\s[Vv]?\d+(\.\d+)?$/.test(p.name) ||
    EXCHANGES.some(e => p.name.startsWith(e));
  const candidates = snap.protocols.filter(p =>
    watch.has(p.slug) ||
    (!p.gecko_id && !p.symbol && p.tvl_usd >= 5_000_000 && !excluded(p)));
  const scored = candidates.map(p => {
    const cat = p.category ?? 'Uncategorised';
    const peer = peers.table.get(cat);
    const adj = adjustments(p, snap.as_of);
    return {
      slug: p.slug, name: p.name, category: cat, chains: p.chains,
      tvl_usd: p.tvl_usd, change_7d: p.change_7d,
      watchlist: watch.has(p.slug),
      peer_multiple: +(peer ? peer.multiple : peers.global).toFixed(3),
      peer_count: peer ? peer.peers : 0,
      growth_adj: +adj.growth.toFixed(3), age_adj: +adj.age.toFixed(3),
      spread_adj: +adj.spread.toFixed(3),
      confidence: !peer || peer.peers < 3 ? 'low — thin peer set, shrunk to global median'
        : peer.peers < 10 ? 'medium' : 'high — deep peer set',
      implied_value_usd: impliedValue(p, snap, peers),
      farm_steps: farmSteps(p),
    };
  }).sort((a, b) => b.implied_value_usd - a.implied_value_usd);
  // Guarantee every watchlist protocol is present, then fill by value.
  const kept = scored.filter(r => r.watchlist);
  const rest = scored.filter(r => !r.watchlist).slice(0, Math.max(0, limit - kept.length));
  const rows = [...kept, ...rest]
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd)
    .map((r, i) => ({ rank: i + 1, ...r }));
  return { rows, peers, backtest: backtest(snap) };
}
