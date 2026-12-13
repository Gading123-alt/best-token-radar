// Token Launch Radar: ranks protocols that record no token yet by an
// implied launch value calibrated on the snapshot itself. The multiple for
// each category is the median market-cap / TVL of protocols in that
// category whose token already trades; growth, age without a token and
// chain spread adjust it. No name is hardcoded anywhere in the model.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";

type Protocol = {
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
};

const here = dirname(fileURLToPath(import.meta.url));
const inputPath =
  process.argv.includes("--input")
    ? process.argv[process.argv.indexOf("--input") + 1]
    : join(process.env.MAKEFUN_INPUT_DIR || "/input", "snapshot.json");
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const snap = JSON.parse(readFileSync(inputPath, "utf8"));
const protocols: Protocol[] = snap.protocols;
const watchlist: string[] = snap.watchlist;
const asOf = new Date(snap.as_of + "T00:00:00Z").getTime();

const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_HEAD = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

function recordsToken(p: Protocol): boolean {
  return Boolean(p.gecko_id || p.symbol);
}
function isProductOfTraded(p: Protocol): boolean {
  return (
    EXCLUDED_CATEGORIES.has(p.category || "") ||
    VERSIONED.test(p.name) ||
    WRAPPED_WORD.test(p.name) ||
    EXCHANGE_HEAD.test(p.name)
  );
}
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// Calibrate category multiples from protocols whose token already trades.
const multiplesByCategory = new Map<string, number[]>();
const allMultiples: number[] = [];
for (const p of protocols) {
  if (recordsToken(p) && p.mcap_usd && p.tvl_usd > 0) {
    const mult = p.mcap_usd / p.tvl_usd;
    if (mult > 0.001 && mult < 100) {
      allMultiples.push(mult);
      const key = p.category || "Other";
      if (!multiplesByCategory.has(key)) multiplesByCategory.set(key, []);
      multiplesByCategory.get(key)!.push(mult);
    }
  }
}
const globalMultiple = clamp(median(allMultiples), 0.05, 3);
const categoryStats: Record<string, { n: number; multiple: number }> = {};
for (const [cat, xs] of multiplesByCategory) {
  // Shrink thin categories toward the global median.
  const w = xs.length / (xs.length + 6);
  const multiple = clamp(w * median(xs) + (1 - w) * globalMultiple, 0.05, 3);
  categoryStats[cat] = { n: xs.length, multiple };
}
function multipleFor(p: Protocol): number {
  return categoryStats[p.category || "Other"]?.multiple ?? globalMultiple;
}

function ageYears(p: Protocol): number {
  if (!p.listed_at) return 1;
  const t = new Date(p.listed_at + "T00:00:00Z").getTime();
  return clamp((asOf - t) / (365.25 * 86400_000), 0, 8);
}

type Scored = {
  p: Protocol;
  implied: number;
  multiple: number;
  growthFactor: number;
  ageFactor: number;
  chainFactor: number;
  watch: boolean;
};

function score(p: Protocol): Scored {
  const multiple = multipleFor(p);
  const growth = clamp(p.change_7d ?? 0, -30, 30);
  const growthFactor = 1 + growth / 200;
  const ageFactor = 0.8 + 0.12 * Math.sqrt(ageYears(p));
  const chainFactor = 1 + 0.03 * Math.min(Math.max(p.chains.length - 1, 0), 5);
  const implied = Math.max(
    1,
    Math.round(p.tvl_usd * multiple * growthFactor * ageFactor * chainFactor),
  );
  return {
    p,
    implied,
    multiple,
    growthFactor,
    ageFactor,
    chainFactor,
    watch: watchlist.includes(p.slug),
  };
}

const CATEGORY_ACTIONS: Record<string, string[]> = {
  Lending: [
    "Supply a stablecoin or blue-chip asset and keep the position open; idle deposits that never borrow usually earn the weakest points",
    "Borrow a small amount against the deposit and repay it in full once a week so the account shows both sides of the market",
  ],
  Dexs: [
    "Provide liquidity in one of the deepest pools rather than scattering across thin pairs, and leave it in place between rebalances",
    "Route a few genuine swaps through the venue each week in sizes you would trade anyway; wash volume is the first thing sybil filters cut",
  ],
  "Risk Curators": [
    "Deposit into a curated vault and stay through at least one full reallocation cycle instead of hopping between curators for headline yield",
    "Split the deposit across two vaults of the same curator so the account reads as a user of the curator, not of one pool",
  ],
  RWA: [
    "Complete any identity or eligibility step the product asks for before depositing; unverified wallets are usually excluded from distributions",
    "Hold the yield-bearing position through a full distribution period and claim yield on-chain rather than letting it sit unclaimed",
  ],
  Yield: [
    "Deposit into the flagship strategy and compound rewards back into the same position instead of withdrawing them weekly",
    "Keep a second, smaller position in a different strategy so activity is not a single deposit-and-forget trace",
  ],
  Derivatives: [
    "Trade small, real size with defined risk; open interest held over days counts for more than intraday churn in most points programmes",
    "Provide margin or liquidity to the venue's insurance or market-making pool if it offers one, and keep it there between trades",
  ],
};
const GENERIC_ACTIONS = [
  "Use the product's core action with real size on its main chain, and repeat it on a weekly cadence rather than in one burst",
  "Keep funds in the protocol between sessions; snapshot-style distributions reward balances that were present for weeks, not minutes",
];

function farmSteps(s: Scored): string[] {
  const p = s.p;
  const chain = p.chains[0] || "its main chain";
  const tier = p.tvl_usd >= 500_000_000 ? 2500 : p.tvl_usd >= 100_000_000 ? 1000 : p.tvl_usd >= 25_000_000 ? 400 : 150;
  const actions = CATEGORY_ACTIONS[p.category || ""] || GENERIC_ACTIONS;
  return [
    `Start on ${chain}: bridge or buy roughly $${tier} of the asset ${p.name} takes as its main deposit, plus a small gas buffer you never spend.`,
    actions[0] + ` on ${p.name}; budget about $${tier} and one hour for the first session.`,
    actions[1] + "; set a weekly 15-minute reminder so the cadence survives busy weeks.",
    `Stay for 8 to 12 weeks and log every deposit, claim and vote with dates; if ${p.name} opens a points or testnet programme, enrol the same wallet on day one.`,
    `Watch the exit signals: a governance forum, a foundation hire or a points dashboard usually precedes a launch by one quarter, so check monthly and raise size only then.`,
  ];
}

const preToken = protocols.filter((p) => !recordsToken(p) && !isProductOfTraded(p));
const scored = preToken.map(score).sort((a, b) => b.implied - a.implied);
// Board: top 220 pre-token protocols, but every watchlist slug is included.
const boardSet = new Map<string, Scored>();
for (const s of scored.slice(0, 220)) boardSet.set(s.p.slug, s);
for (const s of scored) if (s.watch) boardSet.set(s.p.slug, s);
const board = [...boardSet.values()].sort((a, b) => b.implied - a.implied);

const rows = board.map((s, i) => ({
  slug: s.p.slug,
  name: s.p.name,
  rank: i + 1,
  implied_value_usd: s.implied,
  farm_steps: farmSteps(s),
  category: s.p.category,
  chains: s.p.chains,
  tvl_usd: s.p.tvl_usd,
  change_7d: s.p.change_7d,
  listed_at: s.p.listed_at,
  watchlist: s.watch,
  model: {
    multiple: Number(s.multiple.toFixed(4)),
    growth_factor: Number(s.growthFactor.toFixed(4)),
    age_factor: Number(s.ageFactor.toFixed(4)),
    chain_factor: Number(s.chainFactor.toFixed(4)),
  },
}));

const trading = protocols
  .filter((p) => recordsToken(p) && p.mcap_usd)
  .sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0))
  .slice(0, 24)
  .map((p) => ({
    slug: p.slug,
    name: p.name,
    symbol: p.symbol,
    category: p.category,
    tvl_usd: p.tvl_usd,
    mcap_usd: p.mcap_usd,
    multiple: Number(((p.mcap_usd || 0) / p.tvl_usd).toFixed(3)),
  }));

mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, "board.json"),
  JSON.stringify(
    {
      as_of: snap.as_of,
      source: snap.source,
      floor_usd: snap.floor_usd,
      model:
        "implied = TVL x category median mcap/TVL of token-trading peers (shrunk to global) x growth x age x chain factors",
      global_multiple: Number(globalMultiple.toFixed(4)),
      rows,
    },
    null,
    1,
  ),
);
cpSync(join(here, "dashboard"), join(outDir, "dashboard"), { recursive: true });
cpSync(join(here, "screenshots"), join(outDir, "screenshots"), { recursive: true });
writeFileSync(
  join(outDir, "dashboard", "data.js"),
  "window.RADAR = " +
    JSON.stringify({
      asOf: snap.as_of,
      floorUsd: snap.floor_usd,
      watchlistCount: watchlist.length,
      protocolCount: protocols.length,
      preTokenCount: preToken.length,
      globalMultiple: Number(globalMultiple.toFixed(3)),
      categoryStats,
      boardCount: rows.length,
      rows: rows.slice(0, 120).map(({ farm_steps, ...rest }) => rest),
      trading,
    }) +
    ";\n",
);
const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
writeFileSync(join(outDir, "dossier.json"), dossier);
console.log(`board rows ${rows.length}, watchlist covered ${rows.filter((r) => r.watchlist).length}/${watchlist.length}`);
