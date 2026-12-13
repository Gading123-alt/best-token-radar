// Pre-Token Pulse dashboard: renders window.PULSE_DATA (written by main.ts as
// z-data.js from the sealed snapshot). Board, filters, sorting, detail view
// with the valuation breakdown and the farm plan for every protocol.
(function () {
  "use strict";
  var data = window.PULSE_DATA;
  var rows = data.rows;
  var selectedSlug = null;
  var $ = function (id) { return document.getElementById(id); };

  function money(n) {
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return "$" + Math.round(n / 1e3) + "K";
    return "$" + Math.round(n);
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function ageText(days) {
    if (days === null) return "—";
    if (days >= 365) return (days / 365).toFixed(1) + " yrs";
    if (days >= 30) return Math.round(days / 30) + " mo";
    return days + "d";
  }
  function growthText(g) {
    if (g === null) return '<span style="color:#93b8c7">n/a</span>';
    var cls = g >= 0 ? "up" : "down";
    var arrow = g >= 0 ? "▲" : "▼";
    return '<span class="' + cls + '">' + arrow + " " + Math.abs(g).toFixed(1) + "%</span>";
  }

  // ---- masthead, KPIs, model strip ----
  $("snapshot-meta").innerHTML =
    "Sealed snapshot as of <b>" + esc(data.asOf) + "</b> · DefiLlama<br>" +
    "<b>" + data.stats.protocols + "</b> protocols tracked · watchlist floor <b>" +
    money(data.floorUsd) + "</b> TVL";
  $("kpis").innerHTML = [
    [data.stats.preToken, "protocols record no token", "teal"],
    [data.stats.tokenised, "already trade (pricing peers only)", ""],
    [data.stats.watchlist + " / " + data.stats.watchlist, "watchlist covered on this board", "amber"],
    [money(data.stats.boardTvl), "TVL across the ranked board", ""],
    [money(data.stats.boardImplied), "combined implied value if all issued today", "amber"],
  ].map(function (k) {
    return '<div class="kpi"><div class="kpi-num ' + k[2] + '">' + k[0] +
      '</div><div class="kpi-label">' + k[1] + "</div></div>";
  }).join("");

  $("multiples").innerHTML = data.multiples.slice(0, 10).map(function (m) {
    return '<span class="mult-chip">' + esc(m.category) + " <b>" +
      m.multiple.toFixed(2) + "×</b> · " + m.peers + " peers</span>";
  }).join("") +
    '<span class="mult-chip">global fallback <b>' + data.globalMultiple.toFixed(2) + "×</b></span>";

  var top = rows[0];
  $("top-signal").innerHTML =
    "<h2>📡 Strongest signal</h2>" +
    '<div class="signal-name">' + esc(top.name) + "</div>" +
    '<div class="signal-value">' + money(top.implied_value_usd) + "</div>" +
    "<p><b>" + money(top.tvl_usd) + "</b> of TVL, <b>" + ageText(top.age_days) +
    "</b> running while recording no token, priced at " +
    (top.multiple_source === "category"
      ? "the <b>" + esc(top.category) + "</b> peer multiple"
      : "the <b>global peer multiple</b> (too few tokenised " + esc(top.category) + " peers to price it alone)") +
    " of <b>" + top.multiple.toFixed(2) + "×</b>. " +
    "If it issued today at peer pricing, that is the number. The farm plan is one click away.</p>";

  // ---- filter options from the data itself ----
  function fillSelect(id, values) {
    var sel = $(id);
    values.forEach(function (v) {
      var opt = document.createElement("option");
      opt.value = v; opt.textContent = v;
      sel.appendChild(opt);
    });
  }
  var categories = [], chainCounts = {};
  rows.forEach(function (r) {
    if (categories.indexOf(r.category) < 0) categories.push(r.category);
    r.chains.forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; });
  });
  fillSelect("f-category", categories.sort());
  fillSelect("f-chain", Object.keys(chainCounts)
    .sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 24));

  // ---- board rendering ----
  function currentRows() {
    var q = $("f-search").value.trim().toLowerCase();
    var cat = $("f-category").value;
    var chain = $("f-chain").value;
    var watchOnly = $("f-watch").checked;
    var tierOnly = $("f-tier").checked;
    var sort = $("f-sort").value;
    var out = rows.filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) < 0) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      if (watchOnly && !r.watchlist) return false;
      if (tierOnly && r.tier !== "S" && r.tier !== "A") return false;
      return true;
    });
    var key = {
      rank: function (r) { return r.rank; },
      score: function (r) { return -r.score; },
      tvl: function (r) { return -r.tvl_usd; },
      growth: function (r) { return -(r.change_7d === null ? -999 : r.change_7d); },
      age: function (r) { return -(r.age_days === null ? -1 : r.age_days); },
    }[sort];
    return out.sort(function (a, b) { return key(a) - key(b); });
  }

  function renderBoard() {
    var list = currentRows();
    var shown = list.slice(0, 60);
    $("result-count").textContent = list.length + " protocols pinging";
    $("board-body").innerHTML = shown.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '"' +
        (r.rank <= 3 ? ' class="top3' + (r.slug === selectedSlug ? " selected" : "") + '"' :
          r.slug === selectedSlug ? ' class="selected"' : "") + ">" +
        '<td class="rank">' + r.rank + "</td>" +
        '<td><span class="proto-name">' + esc(r.name) + "</span>" +
        (r.watchlist ? '<span class="watch-badge">WATCHLIST</span>' : "") +
        '<div class="proto-sub">' + esc(r.chains.slice(0, 3).join(" · ")) +
        (r.chains.length > 3 ? " +" + (r.chains.length - 3) : "") + "</div></td>" +
        '<td><span class="cat-badge">' + esc(r.category) + "</span></td>" +
        '<td class="num">' + money(r.tvl_usd) + "</td>" +
        '<td class="num">' + growthText(r.change_7d) + "</td>" +
        '<td class="num">' + ageText(r.age_days) + "</td>" +
        '<td class="implied">' + money(r.implied_value_usd) + "</td>" +
        '<td class="score-cell"><span class="tier tier-' + r.tier + '">' + r.tier +
        " · " + r.score + '</span><div class="score-bar"><div style="width:' +
        r.score + '%"></div></div></td>' +
        '<td class="row-arrow">›</td></tr>';
    }).join("");
    $("board-foot").textContent = list.length > shown.length
      ? "Showing the top " + shown.length + " of " + list.length +
        " matching protocols — filter or search to narrow the sweep. Every row carries a farm plan in its detail view."
      : "Every row carries a farm plan in its detail view — click a protocol.";
    Array.prototype.forEach.call($("board-body").querySelectorAll("tr"), function (tr) {
      tr.addEventListener("click", function () { select(tr.dataset.slug, true); });
    });
  }

  // ---- detail view: breakdown + farm plan ----
  function select(slug, scroll) {
    selectedSlug = slug;
    var r = rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    $("detail-empty").classList.add("hidden");
    var body = $("detail-body");
    body.classList.remove("hidden");
    var base = r.tvl_usd * r.multiple;
    body.innerHTML =
      "<h2>" + esc(r.name) + (r.watchlist ? '<span class="watch-badge">WATCHLIST</span>' : "") + "</h2>" +
      '<div class="detail-sub">Rank #' + r.rank + " · " + esc(r.category) + " · " +
      esc(r.chains.join(", ")) + "<br>Records no token in the snapshot · radar tier " +
      r.tier + " (" + r.score + "/100)</div>" +
      '<div class="detail-value">' + money(r.implied_value_usd) + "</div>" +
      '<div class="detail-value-label">Implied value if it issued today at peer pricing</div>' +
      '<table class="breakdown">' +
      "<tr><td>TVL in the snapshot</td><td>" + money(r.tvl_usd) + "</td></tr>" +
      "<tr><td>× " + (r.multiple_source === "category"
        ? esc(r.category) + " peer multiple (median mcap/TVL)"
        : "global peer multiple (thin " + esc(r.category) + " peer set)") + "</td><td>" +
      r.multiple.toFixed(2) + "× → " + money(base) + "</td></tr>" +
      "<tr><td>× growth factor (7d " +
      (r.change_7d === null ? "unreported" : r.change_7d.toFixed(1) + "%") +
      ")</td><td>" + r.growth_factor.toFixed(2) + "×</td></tr>" +
      "<tr><td>× age factor (" + ageText(r.age_days) + " with no token recorded)</td><td>" +
      r.age_factor.toFixed(2) + "×</td></tr>" +
      "<tr><td>× chain factor (" + r.chains.length + " chains)</td><td>" +
      r.chain_factor.toFixed(2) + "×</td></tr>" +
      '<tr class="total"><td>Implied value</td><td>' + money(r.implied_value_usd) + "</td></tr>" +
      "</table>" +
      "<h3>🌾 Farm plan — what, cost, how long</h3>" +
      r.farm_steps.map(function (step, i) {
        return '<div class="farm-step"><span class="step-num">' + (i + 1) +
          "</span><div>" + esc(step) + "</div></div>";
      }).join("") +
      '<div class="risk-note">⚠️ A token may never come, may come with eligibility that ' +
      "excludes farmers, or may already exist outside this snapshot's record. Treat the " +
      "plan as paid research with capped downside, not a guaranteed airdrop.</div>";
    renderBoard();
    if (scroll && window.innerWidth < 1080) {
      $("detail").scrollIntoView({ behavior: "smooth" });
    }
  }

  ["f-search", "f-category", "f-chain", "f-sort", "f-watch", "f-tier"].forEach(function (id) {
    $(id).addEventListener("input", renderBoard);
    $(id).addEventListener("change", renderBoard);
  });

  // Screenshot / deep-link presets: #detail-view opens a derivatives protocol,
  // #filtered sweeps watchlist risk curators only. (Not #detail: that is an
  // element id, and the browser would anchor-scroll to it.)
  if (location.hash === "#filtered") {
    $("f-category").value = "Risk Curators";
    $("f-watch").checked = true;
    renderBoard();
    var first = currentRows()[0];
    if (first) select(first.slug, false);
  } else if (location.hash === "#detail-view") {
    renderBoard();
    // a derivatives protocol: its farm plan shows trading, vault and feature steps
    var deriv = rows.filter(function (r) { return r.category === "Derivatives"; })[0];
    select(deriv ? deriv.slug : top.slug, false);
  } else {
    renderBoard();
    select(top.slug, false);
  }
})();
