// FARM BEFORE LAUNCH dashboard: board, filter, detail, farm plan, backtest.
const R = window.RADAR || { rows: [], backtest: {}, as_of: '' };
const $ = s => document.querySelector(s);
const money = v => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
  : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + Math.round(v / 1e3) + 'k';
$('#asof').textContent = `Snapshot ${R.as_of} · ${R.rows.length} protocols ranked · ` +
  `${R.rows.filter(r => r.watchlist).length} watchlist covered.`;
const b = R.backtest;
$('#backtest').innerHTML =
  `<b>Backtest, published:</b> same formula on ${b.tested} tokenised protocols<br>` +
  `median predicted/actual <b>${b.median_ratio}×</b> · within 2× <b>${b.within_2x_pct}%</b> · ` +
  `within 3× <b>${b.within_3x_pct}%</b><br>rank correlation (Spearman) <b>${b.spearman}</b> — ` +
  `the ordering is the product, the dollars are a claim.`;
const cats = [...new Set(R.rows.map(r => r.category))].sort();
for (const c of cats) { const o = document.createElement('option'); o.value = c; o.textContent = c; $('#cat').append(o); }
let selected = R.rows[0];
function visible() {
  const q = $('#q').value.toLowerCase(), cat = $('#cat').value, watch = $('#watch').checked;
  let rows = R.rows.filter(r => (!cat || r.category === cat) && (!watch || r.watchlist) &&
    (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q)));
  const sort = $('#sort').value;
  if (sort === 'tvl') rows = [...rows].sort((a, z) => z.tvl_usd - a.tvl_usd);
  if (sort === 'growth') rows = [...rows].sort((a, z) => (z.change_7d ?? -99) - (a.change_7d ?? -99));
  if (sort === 'multiple') rows = [...rows].sort((a, z) => z.peer_multiple - a.peer_multiple);
  return rows.slice(0, 60);
}
function detail(r) {
  if (!r) { $('#detail').innerHTML = '<p>No protocol matches that filter.</p>'; return; }
  $('#detail').innerHTML =
    `<h2>#${r.rank} ${r.name}</h2><div>${r.category} · ${r.chains.join(', ') || 'chain unlisted'}` +
    `${r.watchlist ? ' · <span class="badge">WATCHLIST</span>' : ' · radar find (below floor / unlisted)'}</div>` +
    `<div class="big">${money(r.implied_value_usd)} implied</div>` +
    `<div class="formula">TVL ${money(r.tvl_usd)} × peer multiple ${r.peer_multiple}× ` +
    `(${r.peer_count} tokenised ${r.category} peers, shrunk to global median)<br>` +
    `× growth ${r.growth_adj} × age ${r.age_adj} × chain spread ${r.spread_adj} × scale haircut<br>` +
    `7d TVL change: ${r.change_7d === null ? 'unreported' : r.change_7d.toFixed(1) + '%'}</div>` +
    `<h3>Farm it before launch</h3><ol>${r.farm_steps.map(s => `<li>${s}</li>`).join('')}</ol>` +
    `<p>Records no token in the snapshot. If a token is announced, this plan ` +
    `becomes a claim checklist: same wallet, same history, no new sybils.</p>`;
}
function render() {
  const rows = visible(), max = Math.max(...R.rows.map(r => r.implied_value_usd), 1);
  document.querySelector('#board tbody').innerHTML = rows.map(r =>
    `<tr class="row${selected && r.slug === selected.slug ? ' sel' : ''}" data-slug="${r.slug}">` +
    `<td class="rank">${r.rank}</td>` +
    `<td><span class="name">${r.name}</span> ${r.watchlist ? '<span class="badge">WATCH</span>' : ''}` +
    `<div class="bar"><i style="width:${Math.max(2, 100 * r.implied_value_usd / max)}%"></i></div></td>` +
    `<td>${r.category}</td><td>${money(r.tvl_usd)}</td>` +
    `<td class="${(r.change_7d ?? 0) >= 0 ? 'up' : 'down'}">${r.change_7d === null ? '—' : r.change_7d.toFixed(1) + '%'}</td>` +
    `<td>${r.peer_multiple}×</td><td class="val">${money(r.implied_value_usd)}</td><td>›</td></tr>`).join('');
  for (const tr of document.querySelectorAll('tr.row'))
    tr.onclick = () => { selected = R.rows.find(r => r.slug === tr.dataset.slug); render(); };
  detail(selected);
}
for (const el of ['#q', '#cat', '#watch', '#sort'])
  $(el).addEventListener('input', render);
// Screenshot scenes: ?scene=detail|filtered stages the same real UI.
const scene = new URLSearchParams(location.search).get('scene');
if (scene === 'detail' && R.rows[2]) selected = R.rows[2];
if (scene === 'filtered') { $('#watch').checked = true; $('#sort').value = 'growth'; }
render();
