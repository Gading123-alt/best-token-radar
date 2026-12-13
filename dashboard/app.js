const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const money = (v) =>
  v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "B" :
  v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" :
  v >= 1e3 ? "$" + (v / 1e3).toFixed(0) + "k" : "$" + v;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

$("stats").innerHTML = [
  [R.boardCount, "pre-token ranked"],
  [R.watchlistCount, "watchlist floor covered"],
  [R.preTokenCount, "pre-token in snapshot"],
  [R.globalMultiple + "x", "global mcap / TVL"],
].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join("");

$("method").innerHTML = `<div class="card"><h2>How the implied value is derived — no hardcoded names</h2>
<p><code>implied = TVL × category multiple × growth × age × chain spread</code>, where the category multiple is the
median market-cap / TVL of protocols in the same category whose token already trades (thin categories shrink toward the
global ${R.globalMultiple}x). Growth uses the snapshot's 7-day TVL change, age rewards protocols that have run longest
with no token recorded, and chain spread credits multi-chain reach. The board reaches below the
${money(R.floorUsd)} watchlist floor: every watchlist protocol is included, and the rest of the board is the radar's own find.</p></div>`;

const cats = [...new Set(R.rows.map((r) => r.category || "Other"))].sort();
$("cat").innerHTML = `<option value="">All categories</option>` + cats.map((c) => `<option>${esc(c)}</option>`).join("");
const chains = [...new Set(R.rows.flatMap((r) => r.chains))].sort();
$("chain").innerHTML = `<option value="">All chains</option>` + chains.map((c) => `<option>${esc(c)}</option>`).join("");

const ACTIONS = {
  Lending: ["Supply a stablecoin or blue-chip asset and keep the position open; idle deposits that never borrow usually earn the weakest points",
    "Borrow a small amount against the deposit and repay it in full once a week so the account shows both sides of the market"],
  Dexs: ["Provide liquidity in one of the deepest pools rather than scattering across thin pairs, and leave it in place between rebalances",
    "Route a few genuine swaps through the venue each week in sizes you would trade anyway; wash volume is the first thing sybil filters cut"],
  "Risk Curators": ["Deposit into a curated vault and stay through at least one full reallocation cycle instead of hopping between curators for headline yield",
    "Split the deposit across two vaults of the same curator so the account reads as a user of the curator, not of one pool"],
  RWA: ["Complete any identity or eligibility step the product asks for before depositing; unverified wallets are usually excluded from distributions",
    "Hold the yield-bearing position through a full distribution period and claim yield on-chain rather than letting it sit unclaimed"],
  Yield: ["Deposit into the flagship strategy and compound rewards back into the same position instead of withdrawing them weekly",
    "Keep a second, smaller position in a different strategy so activity is not a single deposit-and-forget trace"],
  Derivatives: ["Trade small, real size with defined risk; open interest held over days counts for more than intraday churn in most points programmes",
    "Provide margin or liquidity to the venue's insurance or market-making pool if it offers one, and keep it there between trades"],
};
const GENERIC = ["Use the product's core action with real size on its main chain, and repeat it on a weekly cadence rather than in one burst",
  "Keep funds in the protocol between sessions; snapshot-style distributions reward balances that were present for weeks, not minutes"];

function farmPlan(r) {
  const tier = r.tvl_usd >= 5e8 ? 2500 : r.tvl_usd >= 1e8 ? 1000 : r.tvl_usd >= 25e6 ? 400 : 150;
  const a = ACTIONS[r.category] || GENERIC;
  return [
    `Start on ${r.chains[0] || "its main chain"}: bridge or buy roughly $${tier} of the asset ${r.name} takes as its main deposit, plus a small gas buffer you never spend.`,
    `${a[0]} on ${r.name}; budget about $${tier} and one hour for the first session.`,
    `${a[1]}; set a weekly 15-minute reminder so the cadence survives busy weeks.`,
    `Stay for 8 to 12 weeks and log every deposit, claim and vote with dates; if ${r.name} opens a points or testnet programme, enrol the same wallet on day one.`,
    `Watch the exit signals: a governance forum, a foundation hire or a points dashboard usually precedes a launch by one quarter, so check monthly and raise size only then.`,
  ];
}

let selected = R.rows[0]?.slug;
function ageYears(r) {
  if (!r.listed_at) return 1;
  return Math.max(0, (new Date(R.asOf) - new Date(r.listed_at)) / (365.25 * 864e5));
}
function visible() {
  const q = $("q").value.toLowerCase();
  const cat = $("cat").value, chain = $("chain").value, watch = $("watchOnly").checked;
  let rows = R.rows.filter((r) =>
    (!watch || r.watchlist) &&
    (!cat || (r.category || "Other") === cat) &&
    (!chain || r.chains.includes(chain)) &&
    (!q || (r.name + " " + (r.category || "") + " " + r.chains.join(" ")).toLowerCase().includes(q)));
  const sort = $("sort").value;
  if (sort === "tvl") rows = [...rows].sort((a, b) => b.tvl_usd - a.tvl_usd);
  if (sort === "growth") rows = [...rows].sort((a, b) => (b.change_7d ?? -99) - (a.change_7d ?? -99));
  if (sort === "age") rows = [...rows].sort((a, b) => ageYears(b) - ageYears(a));
  return rows;
}
function render() {
  const rows = visible();
  const top = R.rows[0]?.implied_value_usd || 1;
  $("rows").innerHTML = rows.map((r) => `<tr data-slug="${esc(r.slug)}" class="${r.slug === selected ? "sel" : ""}">
    <td class="rank">${r.rank}</td>
    <td><span class="pname">${esc(r.name)}</span>${r.watchlist ? '<span class="badge floor">watchlist</span>' : '<span class="badge">below floor</span>'}
      <div class="psub">${esc(r.chains.slice(0, 3).join(" · "))}${r.chains.length > 3 ? " +" + (r.chains.length - 3) : ""}</div></td>
    <td>${esc(r.category || "Other")}</td>
    <td class="num">${money(r.tvl_usd)}</td>
    <td class="num ${r.change_7d == null ? "" : r.change_7d >= 0 ? "pos" : "neg"}">${r.change_7d == null ? "—" : (r.change_7d >= 0 ? "+" : "") + r.change_7d.toFixed(1) + "%"}</td>
    <td class="num">${r.model.multiple.toFixed(2)}x</td>
    <td class="num"><span class="implied">${money(r.implied_value_usd)}</span>
      <div class="bar"><i style="width:${Math.max(2, (r.implied_value_usd / top) * 100)}%"></i></div></td>
    <td>›</td></tr>`).join("");
  $("count").textContent = `${rows.length} protocols shown · snapshot ${R.asOf} · click a row for its model breakdown and farm plan`;
  for (const tr of document.querySelectorAll("#rows tr")) {
    tr.addEventListener("click", () => { selected = tr.dataset.slug; render(); });
  }
  renderDetail();
}
function renderDetail() {
  const r = R.rows.find((x) => x.slug === selected) || R.rows[0];
  if (!r) return;
  const cat = R.categoryStats[r.category || "Other"];
  $("detail").innerHTML = `
    <h2>#${r.rank} ${esc(r.name)}</h2>
    <div class="meta">${esc(r.category || "Other")} · ${esc(r.chains.join(", "))} · records no token in the snapshot${r.watchlist ? " · on the watchlist floor" : " · found below the floor"}</div>
    <div class="formula">${money(r.tvl_usd)} TVL × ${r.model.multiple}x multiple × ${r.model.growth_factor} growth × ${r.model.age_factor} age × ${r.model.chain_factor} chains = ${money(r.implied_value_usd)}</div>
    <dl class="kv">
      <dt>Implied launch value</dt><dd><b>${money(r.implied_value_usd)}</b></dd>
      <dt>TVL</dt><dd>${money(r.tvl_usd)}</dd>
      <dt>7-day TVL change</dt><dd>${r.change_7d == null ? "not reported" : r.change_7d.toFixed(2) + "%"}</dd>
      <dt>Tracked since</dt><dd>${r.listed_at || "not reported"} (${ageYears(r).toFixed(1)}y without a token)</dd>
      <dt>Category calibration</dt><dd>${cat ? `${cat.n} trading peers, ${cat.multiple.toFixed(2)}x median` : "global median"}</dd>
    </dl>
    <h3>Farm plan — concrete steps, cost and time</h3>
    <ol>${farmPlan(r).map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
}
$("trading").innerHTML = R.trading.map((t) =>
  `<span class="chip">${esc(t.name)} <b>${esc(t.symbol || "")}</b> · mcap ${money(t.mcap_usd)} · ${t.multiple}x TVL</span>`).join("");
$("source").textContent = `Snapshot as of ${R.asOf}: ${R.protocolCount} protocols at or above $5M TVL, ${R.preTokenCount} recording no token and not a wrapped/staked product of a traded token.`;
for (const id of ["q", "cat", "chain", "watchOnly", "sort"]) $(id).addEventListener("input", render);
render();
