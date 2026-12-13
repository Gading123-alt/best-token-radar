// Pre-Token Pulse — the valuation model.
//
// One question: if this protocol issued a token today and the market priced it
// like its already-tokenised peers, what would that token be worth?
//
//   implied = TVL x category multiple x growth factor x age factor x chain factor
//
// - Category multiple: the MEDIAN market-cap/TVL of tokenised protocols in the
//   same category, computed from the snapshot itself (never hardcoded), clamped
//   to [0.15, 3.0] so one outlier cannot crown a protocol. Categories with too
//   few tokenised peers fall back to the global median.
// - Growth factor: 7-day TVL change, clamped to [-30%, +30%], worth at most
//   +/-15% of value. Momentum matters, a single week does not decide.
// - Age factor: how long the protocol has run while recording no token. Older
//   and still tokenless = more overdue, up to +35%; brand new = 0.85x.
// - Chain factor: +3% per extra chain, capped at +18% — distribution is reach.
//
// Only protocols that RECORD no token are ranked (gecko_id and symbol both
// null). Wrapped/staked/bridged products of tokens that already trade, bridges
// and CEXs are excluded from the board beyond the watchlist, because farming
// them farms somebody else's token. The watchlist is always covered in full.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Row {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  multiple: number;
  multiple_source: "category" | "global";
  growth_factor: number;
  age_factor: number;
  chain_factor: number;
  score: number;
  watchlist: boolean;
  tier: string;
}

const EXCLUDED_CATEGORIES = new Set([
  "Bridge", "Canonical Bridge", "Liquid Staking", "Liquid Restaking",
  "Restaked BTC", "CEX",
]);

export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface CategoryMultiple {
  category: string;
  multiple: number;
  peers: number;
  median_tvl: number;
}

export function categoryMultiples(snapshot: Snapshot): {
  byCategory: Map<string, CategoryMultiple>;
  global: number;
} {
  const ratios = new Map<string, number[]>();
  const tvls = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd && p.mcap_usd > 0 && p.tvl_usd > 0 && !recordsNoToken(p)) {
      const ratio = p.mcap_usd / p.tvl_usd;
      if (ratio > 0.01 && ratio < 50) {
        all.push(ratio);
        const cat = p.category || "Uncategorised";
        if (!ratios.has(cat)) { ratios.set(cat, []); tvls.set(cat, []); }
        ratios.get(cat)!.push(ratio);
        tvls.get(cat)!.push(p.tvl_usd);
      }
    }
  }
  const global = clamp(median(all), 0.15, 3.0);
  const byCategory = new Map<string, CategoryMultiple>();
  for (const [cat, list] of ratios) {
    byCategory.set(cat, {
      category: cat,
      // shrink thin categories toward the global median: 3 peers = half weight
      multiple: clamp(
        (median(list) * list.length + global * 3) / (list.length + 3),
        0.15, 3.0,
      ),
      peers: list.length,
      median_tvl: median(tvls.get(cat)!),
    });
  }
  return { byCategory, global };
}

export function ageDays(p: Protocol, asOf: string): number | null {
  if (!p.listed_at) return null;
  const days = Math.floor(
    (Date.parse(asOf) - Date.parse(p.listed_at)) / 86_400_000,
  );
  return Number.isFinite(days) ? Math.max(0, days) : null;
}

export function scoreProtocol(
  p: Protocol,
  snapshot: Snapshot,
  multiples: ReturnType<typeof categoryMultiples>,
  watchlist: Set<string>,
): Omit<Row, "rank" | "farm_steps"> {
  const category = p.category || "Uncategorised";
  const cat = multiples.byCategory.get(category);
  const multiple = cat && cat.peers >= 2 ? cat.multiple : multiples.global;
  const growth = p.change_7d === null ? null : clamp(p.change_7d, -30, 30);
  const growthFactor = growth === null ? 0.97 : 1 + growth / 200;
  const age = ageDays(p, snapshot.as_of);
  const ageFactor = age === null ? 1.0 : 0.85 + (Math.min(age, 900) / 900) * 0.5;
  const chainFactor = 1 + Math.min(Math.max(p.chains.length - 1, 0), 6) * 0.03;
  const implied = Math.max(
    1,
    Math.round(p.tvl_usd * multiple * growthFactor * ageFactor * chainFactor),
  );

  // Radar score 0-100: how hard this protocol pings, separate from its price.
  const tvlScore = clamp((Math.log10(Math.max(p.tvl_usd, 1)) - 6) / 3.5, 0, 1) * 42;
  const growthScore = growth === null ? 6 : clamp((growth + 15) / 45, 0, 1) * 20;
  const ageScore = age === null ? 7 : clamp(age / 900, 0, 1) * 18;
  const chainScore = clamp(p.chains.length / 7, 0, 1) * 10;
  const watchScore = watchlist.has(p.slug) ? 10 : 0;
  const score = Math.round(tvlScore + growthScore + ageScore + chainScore + watchScore);

  return {
    slug: p.slug,
    name: p.name,
    implied_value_usd: implied,
    category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    age_days: age,
    multiple: Math.round(multiple * 1000) / 1000,
    multiple_source: cat && cat.peers >= 2 ? "category" : "global",
    growth_factor: Math.round(growthFactor * 1000) / 1000,
    age_factor: Math.round(ageFactor * 1000) / 1000,
    chain_factor: Math.round(chainFactor * 1000) / 1000,
    score,
    watchlist: watchlist.has(p.slug),
    tier: score >= 72 ? "S" : score >= 58 ? "A" : score >= 44 ? "B" : "C",
  };
}

// ---- farm plans: concrete steps, sized to the protocol, with cost and time ----
function money(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

function positionSize(tvl: number): string {
  if (tvl >= 5e8) return "$1,000-$5,000";
  if (tvl >= 1e8) return "$500-$2,000";
  if (tvl >= 5e7) return "$250-$1,000";
  if (tvl >= 1e7) return "$100-$500";
  return "$50-$250";
}

const CATEGORY_PLANS: Record<string, (name: string, chain: string, size: string) => string[]> = {
  "Dexs": (n, c, s) => [
    `Swap ${s} of volume on ${n} (${c}) split over 4-6 trades a week; budget roughly $2-$15 in fees per trade depending on the chain.`,
    `Provide liquidity to a major ${n} pool for at least 30 days; start with ${s} in a stable pair to limit impermanent loss.`,
    `Use every ${n} feature once: limit orders, aggregator routing and any points page, 15 minutes total, so no activity category is empty.`,
  ],
  "Lending": (n, c, s) => [
    `Supply ${s} of a stablecoin or ETH on ${n} (${c}) and leave it for 60+ days; gas to enter is typically $1-$10.`,
    `Borrow a small amount against the supply (under 30% LTV) and repay after 2-4 weeks, so the account shows both sides of the market.`,
    `Repeat supply/borrow once a month and keep the position open through any snapshot window instead of farming in bursts.`,
  ],
  "Risk Curators": (n, c, s) => [
    `Deposit ${s} into a flagship ${n} vault (${c}); curator vaults reward sticky capital, so plan to stay 60-90 days.`,
    `Split the deposit across two ${n} vaults with different risk profiles rather than one, 10 minutes of setup.`,
    `Check the vault allocation weekly (5 minutes) and top up after any TVL dip, when your share of a future allocation is cheapest.`,
  ],
  "Onchain Capital Allocator": (n, c, s) => [
    `Allocate ${s} through ${n} (${c}) into its core strategy and hold 60+ days; entry gas is usually under $10.`,
    `Use a second ${n} product line (different chain or strategy) with a smaller ${s} ticket so the account is not single-strategy.`,
    `Rebalance once a month instead of withdrawing: allocators snapshot duration, not just balance.`,
  ],
  "CDP": (n, c, s) => [
    `Open a vault on ${n} (${c}) with ${s} of collateral and mint a conservative amount (under 40% LTV); budget $5-$20 gas.`,
    `Hold the minted stablecoin or put it to work in a paired pool for 30+ days instead of selling it immediately.`,
    `Top up collateral monthly and keep the vault healthy through volatility; liquidated vaults rarely get rewarded.`,
  ],
  "Derivatives": (n, c, s) => [
    `Trade ${s} of notional volume on ${n} (${c}) across 8-12 sessions over a month; keep leverage low and fees under $30 total.`,
    `Provide liquidity to the ${n} market-maker vault if one exists, ${s} for 30+ days, separate from your trading account activity.`,
    `Use limit and stop orders at least once each; feature breadth is a common airdrop filter.`,
  ],
  "Yield": (n, c, s) => [
    `Deposit ${s} into a core ${n} yield product (${c}) and compound rewards weekly for 60+ days.`,
    `Lock a portion for the longest term ${n} offers if the lock is under 6 months; duration usually outweighs size.`,
    `Bridge a small amount through ${n}'s own routes if it has them, so cross-chain activity is on the record.`,
  ],
  "RWA": (n, c, s) => [
    `Complete any KYC ${n} requires first (15-30 minutes); RWA allocations almost always exclude unverified wallets.`,
    `Hold ${s} of the tokenised asset on ${n} (${c}) for 90+ days; yield-bearing RWA rewards patience over turnover.`,
    `Reinvest distributions back into ${n} monthly instead of withdrawing, and keep records for tax reporting.`,
  ],
  "Collateral Markets": (n, c, s) => [
    `Restake or deposit ${s} of collateral through ${n} (${c}) and delegate to an active operator; budget $5-$15 gas.`,
    `Stay delegated 90+ days and avoid frequent operator switching, which resets duration counters.`,
    `Use one downstream service secured by ${n} collateral so the account shows ecosystem activity, not just a deposit.`,
  ],
};

const GENERIC_PLAN = (n: string, c: string, s: string) => [
  `Use ${n}'s core product on ${c} with ${s} of real activity, spread over at least 4 sessions in a month; budget $5-$25 in fees.`,
  `Keep a balance or position open on ${n} for 60+ days instead of one burst of activity before a rumoured snapshot.`,
  `Try every public ${n} feature once (15-30 minutes) so no usage category is empty if eligibility is feature-based.`,
];

export function farmSteps(p: Protocol, row: Omit<Row, "rank" | "farm_steps">): string[] {
  const chain = p.chains[0] || "its main chain";
  const size = positionSize(p.tvl_usd);
  const plan = (CATEGORY_PLANS[row.category] || GENERIC_PLAN)(p.name, chain, size);
  const steps = [
    `Verify first (5 minutes): ${p.name} records no token in the snapshot and holds ${money(p.tvl_usd)} TVL across ${p.chains.length} chain${p.chains.length === 1 ? "" : "s"}; confirm on its official site before depositing anything.`,
    ...plan,
    `Protect the farm: use a dedicated wallet, revoke token approvals monthly, and never sign from links in DMs; cost is $0 and 5 minutes.`,
    row.watchlist
      ? `This is a watchlist protocol (TVL above the $50M floor, no token recorded): start now and stay active monthly until it either issues a token or the thesis breaks.`
      : `Below the $50M watchlist floor, so size smaller (${size}) and re-check TVL monthly; if it crosses the floor with no token, scale up.`,
  ];
  return steps.map((s) => s.slice(0, 600));
}

export function buildBoard(snapshot: Snapshot, targetRows = 220): {
  rows: Row[];
  multiples: CategoryMultiple[];
  globalMultiple: number;
  stats: Record<string, number>;
} {
  const watchlist = new Set(snapshot.watchlist);
  const multiples = categoryMultiples(snapshot);
  const scored = snapshot.protocols
    .filter(recordsNoToken)
    .filter((p) => watchlist.has(p.slug) || !EXCLUDED_CATEGORIES.has(p.category || ""))
    .filter((p) => watchlist.has(p.slug) || p.tvl_usd >= 5_000_000)
    .map((p) => ({ p, row: scoreProtocol(p, snapshot, multiples, watchlist) }))
    .sort((a, b) => b.row.implied_value_usd - a.row.implied_value_usd);

  const chosen = scored.slice(0, targetRows);
  // the watchlist is a floor, never a ceiling: guarantee full coverage
  const chosenSlugs = new Set(chosen.map((c) => c.p.slug));
  for (const entry of scored) {
    if (watchlist.has(entry.p.slug) && !chosenSlugs.has(entry.p.slug)) {
      chosen.push(entry);
      chosenSlugs.add(entry.p.slug);
    }
  }
  chosen.sort((a, b) => b.row.implied_value_usd - a.row.implied_value_usd);

  const rows: Row[] = chosen.map((entry, i) => ({
    ...entry.row,
    rank: i + 1,
    farm_steps: farmSteps(entry.p, entry.row),
  }));

  const tokenised = snapshot.protocols.filter((p) => !recordsNoToken(p)).length;
  return {
    rows,
    // only the multiples that actually price this board, strongest first
    multiples: [...multiples.byCategory.values()]
      .filter((m) => m.peers >= 2 && rows.some((r) => r.category === m.category))
      .sort((a, b) => b.multiple - a.multiple),
    globalMultiple: multiples.global,
    stats: {
      protocols: snapshot.protocols.length,
      tokenised,
      preToken: snapshot.protocols.length - tokenised,
      watchlist: snapshot.watchlist.length,
      boardRows: rows.length,
      boardTvl: rows.reduce((sum, r) => sum + r.tvl_usd, 0),
      boardImplied: rows.reduce((sum, r) => sum + r.implied_value_usd, 0),
    },
  };
}
