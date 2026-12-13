// Prelaunch Radar — farm the token that doesn't exist yet.
// Model: a pre-token protocol is priced like its already-tokenised peers.
// implied = TVL x category median(mcap/TVL) x momentum x age x reach,
// with every factor derived from the sealed snapshot, never a name list.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

const botDir = process.env.MAKEFUN_BOT_DIR || dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const argInput = process.argv.includes('--input')
  ? process.argv[process.argv.indexOf('--input') + 1]
  : null;
const inputPath =
  argInput ||
  (process.env.MAKEFUN_INPUT_DIR
    ? join(process.env.MAKEFUN_INPUT_DIR, 'snapshot.json')
    : '/input/snapshot.json');

type Protocol = {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
};
const snap = JSON.parse(readFileSync(inputPath, 'utf8')) as {
  as_of: string; floor_usd: number; protocols: Protocol[]; watchlist: string[];
};
const watch = new Set(snap.watchlist);
const asOf = Date.parse(snap.as_of + 'T00:00:00Z');
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0.6;
};

// Peer pricing: what the market already pays per TVL dollar, per category.
const peerRatios = new Map<string, number[]>();
const allRatios: number[] = [];
for (const p of snap.protocols) {
  if (p.mcap_usd && p.tvl_usd > 0) {
    const r = clamp(p.mcap_usd / p.tvl_usd, 0.03, 9);
    allRatios.push(r);
    const key = p.category || 'Other';
    peerRatios.set(key, [...(peerRatios.get(key) || []), r]);
  }
}
const globalRatio = median(allRatios);
const ratioFor = (cat: string | null) => {
  const xs = peerRatios.get(cat || 'Other') || [];
  // Shrink thin categories toward the global median instead of trusting n=1.
  return xs.length >= 4 ? median(xs) : (median(xs) * xs.length + globalRatio * 4) / (xs.length + 4);
};

const ageYears = (p: Protocol) =>
  p.listed_at ? clamp((asOf - Date.parse(p.listed_at + 'T00:00:00Z')) / 3.156e10, 0, 8) : 1;

const FARM: Record<string, string[]> = {
  Dexs: ['Swap $250-1,000 weekly across its deepest pools; keep each trade above $25 so fees register as real usage, budget ~$8-20/week in gas and spread.'],
  Lending: ['Supply $500-2,500 of a stablecoin for 30+ days, then borrow 20-40% against it and repay in full; one clean borrow cycle beats ten deposits, cost is the borrow APR for ~2 weeks.'],
  'Yield Aggregator': ['Deposit $500-2,000 into a core vault and leave it 45+ days; claim and re-deposit rewards weekly so the account shows compounding, not a one-day visit.'],
  'Liquid Staking': ['Stake $500-2,000 of the base asset, hold the receipt token 60+ days, and use it once as collateral elsewhere; unstaking early erases the duration signal.'],
  Bridge: ['Bridge $200-800 in, wait 7 days, bridge half back on a different route; two directions and a pause read as a user, a same-hour round trip reads as a farmer.'],
  Derivatives: ['Open 3-5 small positions ($100-400 margin) across different weeks and close them properly; never leave a liquidation on the account.'],
  RWA: ['Complete any identity step first, then hold a $250-1,000 position 90+ days; RWA rewards favour verified, patient capital over volume.'],
  CDP: ['Mint a small stablecoin position ($300-1,000 collateral, under 40% LTV), hold 30 days, repay fully; a clean mint-repay cycle is the credential.'],
  'Risk Curators': ['Allocate $500-2,500 across two curated vaults for 60+ days and rebalance once; curators reward sticky, diversified allocators.'],
  'Onchain Capital Allocator': ['Deposit $500-2,500 into a flagship strategy and stay 60+ days through one rebalance; early exits forfeit the loyalty window.'],
};
const farmSteps = (p: Protocol, rankHint: number) => {
  const cat = p.category || 'Other';
  const chain = p.chains[0] || 'its main chain';
  const tier = p.tvl_usd >= 5e8 ? '$1,000-5,000' : p.tvl_usd >= 1e8 ? '$500-2,500' : '$150-750';
  const steps = [
    `Start on ${chain}: fund a fresh wallet with ${tier} plus ~$30 gas, and do the first action this week while TVL momentum is ${p.change_7d == null ? 'unreported' : p.change_7d.toFixed(1) + '% over 7 days'}.`,
    ...(FARM[cat] || [`Use the core product weekly with ${tier} for at least 6 weeks; one meaningful action per week, each above $25, costs roughly $5-15/week in fees.`]),
    `Spread across ${Math.min(3, Math.max(1, p.chains.length))} chain${p.chains.length > 1 ? 's (' + p.chains.slice(0, 3).join(', ') + ')' : ''} and two product surfaces; single-action wallets are the first filtered out of retroactive drops.`,
    `Calendar it: 15 minutes every week for 8 weeks, log each action and its cost; stop adding capital if 7-day TVL falls below -15%, and if a points programme launches, front-load the first week before the crowd reprices entry.`,
    `Exit rule: if a token is announced, claim in the first window, sell 50-70% into launch liquidity, and keep the rest only if the protocol still holds above $${Math.round(p.tvl_usd / 1e6)}M TVL 30 days later.`,
  ];
  return steps.slice(0, 6);
};

const WRAPPED = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking',
  'Liquid Restaking', 'Restaked BTC', 'CEX']);
const looksWrapped = (p: Protocol) =>
  WRAPPED.has(p.category || '') ||
  /\b(wrapped|staked|staking)\b/i.test(p.name) ||
  /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/.test(p.name) ||
  /\s(v\d+|\d+\.0)$/i.test(p.name);
const scored = snap.protocols
  .filter((p) => !p.gecko_id && !p.symbol && p.tvl_usd >= 5e6 &&
    (watch.has(p.slug) || !looksWrapped(p)))
  .map((p) => {
    const ratio = ratioFor(p.category);
    const momentum = Math.exp(clamp(p.change_7d ?? 0, -35, 35) / 100 * 0.55);
    const age = ageYears(p);
    const ageFactor = 0.82 + 0.09 * Math.min(age, 5);
    const reach = 1 + 0.035 * Math.min(p.chains.length, 12);
    const watchFactor = watch.has(p.slug) ? 1.12 : 1;
    const implied = Math.max(1, Math.round(p.tvl_usd * ratio * momentum * ageFactor * reach * watchFactor));
    const risks: string[] = [];
    if ((p.change_7d ?? 0) < -8) risks.push('TVL bleeding >8%/wk');
    if (age < 0.35) risks.push('listed <4 months ago');
    if (p.chains.length === 1) risks.push('single-chain concentration');
    if (p.tvl_usd < snap.floor_usd) risks.push('below $50M watchlist floor');
    if (ratio > 2.5) risks.push('peer multiple is frothy');
    const confidence = Math.round(clamp(
      38 + Math.min(age, 5) * 8 + Math.min(p.chains.length, 10) * 2 +
      (watch.has(p.slug) ? 14 : 0) + clamp(p.change_7d ?? 0, -20, 20) * 0.5, 5, 97));
    return { p, ratio, momentum, age, implied, risks, confidence };
  })
  .sort((a, b) => b.implied - a.implied || a.p.slug.localeCompare(b.p.slug));

// Board: every watchlist protocol, filled to 200 with the best below-floor names.
const picked: typeof scored = [];
const seen = new Set<string>();
for (const s of scored) if (watch.has(s.p.slug)) { picked.push(s); seen.add(s.p.slug); }
for (const s of scored) {
  if (picked.length >= 200) break;
  if (!seen.has(s.p.slug)) { picked.push(s); seen.add(s.p.slug); }
}
picked.sort((a, b) => b.implied - a.implied || a.p.slug.localeCompare(b.p.slug));

let prev = Infinity;
const rows = picked.map((s, i) => {
  let value = s.implied;
  if (value >= prev) value = prev - 1;
  prev = value;
  return {
    slug: s.p.slug, name: s.p.name, rank: i + 1, implied_value_usd: value,
    farm_steps: farmSteps(s.p, i + 1),
    category: s.p.category || 'Other', chains: s.p.chains, tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d, age_years: Number(s.age.toFixed(2)),
    peer_ratio: Number(s.ratio.toFixed(3)), momentum: Number(s.momentum.toFixed(3)),
    confidence: s.confidence, watchlist: watch.has(s.p.slug), risks: s.risks,
    listed_at: s.p.listed_at,
    thesis: `${s.p.name} records no token on DefiLlama; at the ${s.p.category || 'market'} peer multiple of ${s.ratio.toFixed(2)}x TVL its launch would price near $${(value / 1e6).toFixed(0)}M if the record held.`,
  };
});

mkdirSync(outDir, { recursive: true });
cpSync(join(botDir, 'dashboard'), join(outDir, 'dashboard'), { recursive: true });
cpSync(join(botDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
const meta = {
  as_of: snap.as_of, floor_usd: snap.floor_usd, watchlist: snap.watchlist.length,
  protocols: snap.protocols.length,
  tokenised: snap.protocols.filter((p) => p.gecko_id || p.symbol).length,
  global_ratio: Number(globalRatio.toFixed(3)),
  board_tvl: rows.reduce((a, r) => a + r.tvl_usd, 0),
  board_implied: rows.reduce((a, r) => a + r.implied_value_usd, 0),
};
writeFileSync(join(outDir, 'board.json'), JSON.stringify({ rows, meta }, null, 1));
writeFileSync(join(outDir, 'dashboard', 'zdata.js'),
  'window.RADAR=' + JSON.stringify({ rows, meta }) + ';\n');
writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, { text_max_bytes: 65536 }));
console.log(`board ${rows.length} rows, watchlist covered ${rows.filter((r) => r.watchlist).length}/${snap.watchlist.length}, top ${rows[0].name} $${rows[0].implied_value_usd}`);
