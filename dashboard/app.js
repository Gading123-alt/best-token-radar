'use strict';
const { rows, meta } = window.RADAR;
const $ = (id) => document.getElementById(id);
const money = (x) => x >= 1e9 ? '$' + (x / 1e9).toFixed(2) + 'B'
  : x >= 1e6 ? '$' + (x / 1e6).toFixed(1) + 'M' : '$' + Math.round(x / 1e3) + 'K';
const pct = (x) => x == null ? 'n/a' : (x >= 0 ? '+' : '') + x.toFixed(1) + '%';
let selected = rows[0];

$('kpis').innerHTML = [
  [rows.length, 'pre-token ranked'],
  [meta.watchlist + '/' + meta.watchlist, 'watchlist covered'],
  [money(meta.board_implied), 'implied launch value'],
  [meta.tokenised, 'already tokenised, excluded'],
].map(([v, l]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('');

$('method').innerHTML = `<b>How the price is built:</b> implied value = TVL × the category's median
  market-cap/TVL of protocols whose token already trades (global median ${meta.global_ratio}x, thin
  categories shrunk toward it) × 7-day momentum × years running with no token recorded × chain reach.
  Snapshot ${meta.as_of}, watchlist floor ${money(meta.floor_usd)}. No name is hardcoded; change the
  snapshot and the board reprices itself.`;

const fill = (id, values, label) => {
  $(id).innerHTML = `<option value="">${label}</option>` +
    [...new Set(values)].sort().map((v) => `<option>${v}</option>`).join('');
};
fill('cat', rows.map((r) => r.category), 'All categories');
fill('chain', rows.flatMap((r) => r.chains), 'All chains');

function drawScatter(list) {
  const c = $('scatter'), g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = '#1d4356'; g.fillStyle = '#9fc3bd'; g.font = '13px sans-serif';
  for (let i = 1; i < 5; i++) {
    g.beginPath(); g.moveTo(60, i * 44); g.lineTo(c.width - 20, i * 44); g.stroke();
    g.beginPath(); g.moveTo(60 + i * 270, 12); g.lineTo(60 + i * 270, 202); g.stroke();
  }
  g.fillText('implied value ↑', 64, 24); g.fillText('TVL →', c.width - 90, 220);
  const lx = (v) => 60 + (Math.log10(Math.max(v, 1e6)) - 6) / 3.6 * (c.width - 100);
  const ly = (v) => 202 - (Math.log10(Math.max(v, 1e6)) - 6) / 3.6 * 178;
  for (const r of list) {
    g.beginPath();
    g.arc(lx(r.tvl_usd), ly(r.implied_value_usd), r.watchlist ? 6 : 4, 0, 7);
    g.fillStyle = r.watchlist ? '#ffc857' : '#2ee6a8'; g.globalAlpha = 0.82; g.fill();
    g.globalAlpha = 1;
    if (r.rank <= 5) { g.fillStyle = '#e8f4f1'; g.fillText(r.name, lx(r.tvl_usd) + 9, ly(r.implied_value_usd) + 4); }
  }
}

function detail(r) {
  selected = r;
  document.querySelectorAll('tbody tr').forEach((tr) =>
    tr.classList.toggle('sel', tr.dataset.slug === r.slug));
  $('detail').innerHTML = `
    <div class="slug">RANK #${r.rank} · ${r.category}${r.watchlist ? ' · WATCHLIST' : ''}</div>
    <h2>${r.name}</h2>
    <div class="big">${money(r.implied_value_usd)}</div>
    <div>implied launch value if the record held</div>
    <p class="thesis">${r.thesis}</p>
    <div class="facts">
      <div class="fact"><span>TVL</span><b>${money(r.tvl_usd)}</b></div>
      <div class="fact"><span>7-day TVL</span><b class="${(r.change_7d ?? 0) >= 0 ? 'up' : 'down'}">${pct(r.change_7d)}</b></div>
      <div class="fact"><span>Peer multiple</span><b>${r.peer_ratio}x TVL</b></div>
      <div class="fact"><span>No token recorded for</span><b>${r.age_years} years</b></div>
      <div class="fact"><span>Chains</span><b>${r.chains.length}</b></div>
      <div class="fact"><span>Confidence</span><b>${r.confidence}/100</b></div>
      <div class="fact"><span>Implied / TVL</span><b>${(r.implied_value_usd / r.tvl_usd).toFixed(2)}x</b></div>
      <div class="fact"><span>Listed since</span><b>${r.listed_at || 'unreported'}</b></div>
    </div>
    <h3>Chains</h3><div>${r.chains.map((c) => `<span class="tag">${c}</span>`).join('')}</div>
    <h3>Risk flags</h3><div>${r.risks.length
      ? r.risks.map((x) => `<span class="tag risk">${x}</span>`).join('')
      : '<span class="tag">no red flag in snapshot</span>'}</div>
    <h3>Farm plan — concrete steps, costed</h3>
    <ol class="farm">${r.farm_steps.map((s) => `<li>${s}</li>`).join('')}</ol>`;
}

function render() {
  const q = $('q').value.toLowerCase(), cat = $('cat').value, chain = $('chain').value;
  let list = rows.filter((r) =>
    (!q || (r.name + ' ' + r.slug + ' ' + r.chains.join(' ')).toLowerCase().includes(q)) &&
    (!cat || r.category === cat) && (!chain || r.chains.includes(chain)) &&
    (!$('watchOnly').checked || r.watchlist) &&
    (!$('risingOnly').checked || (r.change_7d ?? -99) > 0));
  const key = $('sort').value;
  const by = { rank: (a, b) => a.rank - b.rank, tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    change: (a, b) => (b.change_7d ?? -99) - (a.change_7d ?? -99),
    confidence: (a, b) => b.confidence - a.confidence, age: (a, b) => b.age_years - a.age_years };
  list = [...list].sort(by[key]);
  $('count').textContent = list.length + ' shown';
  $('rows').innerHTML = list.slice(0, 60).map((r) => `<tr data-slug="${r.slug}">
    <td class="rank">${r.rank}</td>
    <td><span class="name">${r.name}</span>${r.watchlist ? '<span class="badge">WATCHLIST</span>' : ''}
      <div class="slug">${r.slug} · ${r.chains.slice(0, 3).join(', ')}</div></td>
    <td>${r.category}</td><td>${money(r.tvl_usd)}</td>
    <td class="${(r.change_7d ?? 0) >= 0 ? 'up' : 'down'}">${pct(r.change_7d)}</td>
    <td>${r.peer_ratio}x</td><td class="value">${money(r.implied_value_usd)}</td>
    <td><div class="bar"><i style="width:${r.confidence}%"></i></div>${r.confidence}</td>
    <td>${r.risks.slice(0, 2).map((x) => `<span class="tag risk">${x}</span>`).join('') ||
      '<span class="tag">clean</span>'}</td></tr>`).join('');
  document.querySelectorAll('tbody tr').forEach((tr) =>
    tr.onclick = () => detail(rows.find((r) => r.slug === tr.dataset.slug)));
  drawScatter(list);
  if (selected) detail(selected);
}
for (const id of ['q', 'cat', 'chain', 'watchOnly', 'risingOnly', 'sort'])
  $(id).addEventListener('input', render);

// Screenshot states: #detail opens rank 2, #filtered shows rising watchlist names.
if (location.hash === '#detail') selected = rows[1] || rows[0];
if (location.hash === '#filtered') { $('watchOnly').checked = true; $('risingOnly').checked = true; }
if (location.hash === '#curators') { $('cat').value = 'Risk Curators'; $('sort').value = 'confidence'; }
render();
