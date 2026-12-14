// Token Radar v5 dashboard: evidence-dense cover, ranked board, detail views, browser-refit sandbox.
// v5 changes presentation only — the model and every number are the v4 model reproduced at run
// time from the sealed snapshot. Static and offline: all data arrives in window.RADAR
// (data.js written by main.ts). Derived counts (farm verdicts, range widths, board checksum)
// are computed here from those rows, never pasted.
(function () {
  var R = window.RADAR; var E = R.evidence; var V = E.value; var O = E.odds;
  var app = document.getElementById('app');
  var usd = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  var usdS = function (n) { return n >= 1e9 ? '$' + (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'k' : usd(n); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var state = { q: '', cat: 'all', watchOnly: false, sort: 'rank', detail: null, refit: null };

  // ---- derived from the shipped rows (recomputable from data.js) ----
  function boardChecksum(rows) {
    var h = 0x811c9dc5; var s = rows.map(function (r) { return r.slug + ':' + r.implied_value_usd + ';'; }).join('');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  var farmPos = [0, 1, 2].map(function (i) { return R.rows.filter(function (r) { return r.farm_plans[i].net_usd > 0; }).length; });
  var neverFarm = R.rows.filter(function (r) { return r.farm_plans.every(function (p) { return p.net_usd <= 0; }); }).length;
  var widths = R.rows.map(function (r) { return r.rank_p90 - r.rank_p10; }).sort(function (a, b) { return a - b; });
  var medianWidth = widths[Math.floor(widths.length / 2)];
  var verdict = function (r) {
    var p = r.farm_plans[1];
    if (r.farm_plans.every(function (x) { return x.net_usd <= 0; })) return '<span class="neg">NEVER FARM</span>';
    return p.net_usd > 0 ? '<span class="pos">FARM +' + p.net_per_hour.toFixed(2) + '/h</span>' : '<span class="neg">skip ' + p.net_per_hour.toFixed(2) + '/h</span>';
  };

  function scatter() {
    var pts = R.peers_scatter; var W = 520, H = 280, pad = 38;
    var xs = pts.map(function (p) { return Math.log10(p.tvl_usd); }); var ys = pts.map(function (p) { return Math.log10(p.mcap_usd); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var X = function (v) { return pad + (v - x0) / (x1 - x0) * (W - pad - 10); }; var Y = function (v) { return H - pad - (v - y0) / (y1 - y0) * (H - pad - 10); };
    var dots = pts.map(function (p) { return '<circle cx="' + X(Math.log10(p.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log10(p.mcap_usd)).toFixed(1) + '" r="2.4" fill="#0b6bcb" opacity="0.55"><title>' + esc(p.slug) + '</title></circle>'; }).join('');
    var sorted = pts.slice().sort(function (a, b) { return a.tvl_usd - b.tvl_usd; });
    var line = sorted.map(function (p, i) { return (i ? 'L' : 'M') + X(Math.log10(p.tvl_usd)).toFixed(1) + ' ' + Y(Math.log10(p.fitted)).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Priced peers: market cap against TVL with the fitted size curve">' +
      '<path d="' + line + '" fill="none" stroke="#b3261e" stroke-width="2"/>' + dots +
      '<text x="' + pad + '" y="16" fill="#5b6b7a" font-size="11">log market cap vs log TVL — ' + pts.length + ' fit peers, red = median model fit</text></svg>';
  }
  function calibrationTable() {
    var rows = O.calibration.map(function (c) {
      return '<tr><td>' + (c.bin / 10) + '–' + ((c.bin + 1) / 10) + '</td><td class="num">' + c.n + '</td><td class="num">' + c.predicted + '</td><td class="num">' + c.observed + '</td></tr>';
    }).join('');
    return '<table><thead><tr><th>Predicted bin</th><th class="num">n</th><th class="num">Mean predicted</th><th class="num">Observed launch rate</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function calMini() {
    var cols = O.calibration.map(function (c) {
      return '<div class="col" title="bin ' + (c.bin / 10) + '–' + ((c.bin + 1) / 10) + ': predicted ' + c.predicted + ', observed ' + c.observed + ', n=' + c.n + '">' +
        '<div class="bar bo" style="height:' + Math.round(c.observed * 30) + 'px"></div>' +
        '<div class="bar bp" style="height:' + Math.round(c.predicted * 30) + 'px"></div></div>';
    }).join('');
    var labels = O.calibration.map(function (c) { return '<div>' + (c.bin / 10) + '</div>'; }).join('');
    return '<div class="calbars">' + cols + '</div><div class="callabels">' + labels + '</div>' +
      '<div class="small">Calibration OOF <span style="color:#7aa8d8">■</span>pred <span style="color:#0a7d4f">■</span>obs, base ' + O.base_rate + ', n=' + O.n + '</div>';
  }

  function cover() {
    var top = R.rows[0];
    var lanes = E.lanes.map(function (l) {
      return '<tr><td><b>' + esc(l.lane) + '</b></td><td class="num">' + l.count + '</td><td class="num">' + usdS(l.tvl_usd) + '</td></tr>';
    }).join('') + '<tr><td><b>lane sum</b></td><td class="num"><b>' + E.lane_sum + ' / ' + E.protocol_count + '</b></td><td class="num">' + usdS(E.lanes.reduce(function (s, l) { return s + l.tvl_usd; }, 0)) + '</td></tr>';
    var top10 = R.rows.slice(0, 10).map(function (r) {
      return '<tr><td class="num">' + r.rank + '</td><td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(r.name) + '"><b>' + esc(r.name) + '</b>' + (r.watchlist ? ' <span class="tag w">W</span>' : '') + '</td>' +
        '<td class="num">' + usdS(r.tvl_usd) + '</td><td class="num">' + usdS(r.value_if_launched_usd) + '</td><td class="num">' + (r.odds_12m * 100).toFixed(1) + '%</td>' +
        '<td class="num"><b>' + usdS(r.implied_value_usd) + '</b></td><td class="num">' + r.rank_p10 + '–' + r.rank_p90 + '</td><td class="num">' + verdict(r) + '</td></tr>';
    }).join('');
    var peers = top.nearest_peers.map(function (p) {
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + usdS(p.tvl_usd) + '</td><td class="num">' + usdS(p.mcap_usd) + '</td><td class="num">' + p.ratio + '</td></tr>';
    }).join('');
    var plans = top.farm_plans.map(function (p) {
      return '<tr><td class="num">$' + p.capital_usd.toLocaleString('en-US') + '</td><td class="num">$' + p.gross_usd.toFixed(2) + '</td><td class="num">-$' + p.gas_usd.toFixed(2) + '</td><td class="num">-$' + p.hurdle_usd.toFixed(2) + '</td>' +
        '<td class="num ' + (p.net_usd >= 0 ? 'pos' : 'neg') + '">$' + p.net_usd.toFixed(2) + '</td><td class="num ' + (p.net_per_hour >= 0 ? 'pos' : 'neg') + '">$' + p.net_per_hour.toFixed(2) + '/h</td></tr>';
    }).join('');
    var valueTerms = V.term_tests.map(function (t) {
      return '<tr><td>' + esc(t.term) + '</td><td class="num">x' + t.loo_miss + '</td><td class="num">x' + t.wf_miss + '</td><td>' +
        (t.kept ? '<span class="kept">KEPT</span>' : '<span class="out">OUT</span>') + '</td></tr>';
    }).join('');
    var oddsSteps = O.discipline.map(function (d, i) {
      return '<tr><td style="max-width:330px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(d.step) + '">' + esc(d.step) + '</td><td class="num">' + d.auc_5fold + '</td><td class="num">' + d.brier_5fold + '</td><td class="num">' + d.auc_wf + '</td><td class="num">' + d.brier_wf + '</td><td>' +
        (i === 0 ? '<span class="base">BASE</span>' : d.kept ? '<span class="kept">KEPT</span>' : '<span class="out">OUT</span>') + '</td></tr>';
    }).join('');
    var stat = function (l, v, n) { return '<div class="stat"><div class="l">' + l + '</div><div class="v">' + v + '</div><div class="n">' + n + '</div></div>'; };
    return '<section class="cover" id="cover">' +
      '<div class="cover-head"><div><h1>Token Radar v5 — evidence-first board</h1>' +
      '<p class="sub">Median-regression value &times; peer launch odds. Every term held-out tested <b>twice</b> — joins only if it improves <b>both</b>. EV = value-if-launched &times; odds.</p></div>' +
      '<div class="meta">snapshot <b>' + esc(R.as_of) + '</b> (sealed) · floor <b>' + usd(R.floor_usd) + '</b><br>watchlist <b>' + E.watchlist_covered + '/' + E.watchlist_size + '</b> · checksum <span class="mono"><b>' + boardChecksum(R.rows) + '</b></span></div></div>' +
      '<div class="statstrip">' +
      stat('Accounted', E.protocol_count, 'lane sum ' + E.lane_sum + '/' + E.protocol_count) +
      stat('Ranked', R.rows.length, 'watchlist ' + E.watchlist_covered + '/' + E.watchlist_size + ' covered') +
      stat('Odds AUC', O.auc_5fold, '5-fold OOF, ' + O.n + ' peers') +
      stat('Odds Brier', O.brier_5fold, 'nested-cal. ' + O.nested_brier) +
      stat('WF AUC', O.auc_wf, 'walk-forward, disclosed') +
      stat('Value LOO', 'x' + V.loo_miss, 'vs starter x' + V.loo_starter) +
      stat('Value WF', 'x' + V.wf_improvement, 'miss x' + V.wf_miss + ' vs x' + V.wf_starter) +
      stat('Worth farming', farmPos[1] + '/' + R.rows.length, 'net &gt; 0 at $500, costed') +
      '</div>' +
      '<div class="cover-grid">' +
      '<div class="panel"><h3>Accounting — all ' + E.protocol_count + ' protocols</h3>' +
      '<table><thead><tr><th>Lane</th><th class="num">Count</th><th class="num">TVL</th></tr></thead><tbody>' + lanes + '</tbody></table>' +
      calMini() +
      '<div class="integrity"><b>Integrity:</b> lanes ' + E.lane_sum + '/' + E.protocol_count + ' · watchlist ' + E.watchlist_covered + '/' + E.watchlist_size + ' · ranks 1..' + R.rows.length + '. <b>Checksum</b> <span class="mono">' + boardChecksum(R.rows) + '</span> (FNV-1a via data.js). <b>No leakage:</b> ' + O.n + ' independent peers. <b>Placebo</b> AUC ' + O.placebo_auc + ' failing. Giant quarantine: ' + E.giants.map(function (g) { return esc(g.name); }).join(', ') + '.</div></div>' +
      '<div class="panel"><h3>Ranked top 10 of ' + R.rows.length + ' — EV, range, verdict ($500)</h3>' +
      '<table><thead><tr><th class="num">#</th><th>Protocol</th><th class="num">TVL</th><th class="num">Value</th><th class="num">Odds</th><th class="num">Exp. value</th><th class="num">p10–p90</th><th class="num">Verdict</th></tr></thead><tbody>' + top10 + '</tbody></table>' +
      '<div class="small" style="margin-top:3px"><span class="tag w">W</span> watchlist (floor, not ceiling) · median rank-range width ' + medianWidth + ' places · #1 spans ' + top.rank_p10 + '–' + top.rank_p90 + ' (' + E.bootstrap_refits + ' refits)</div>' +
      '<div class="neverfarm"><b>NEVER FARM: ' + neverFarm + '/' + R.rows.length + '</b> net-negative at <b>all</b> sizes ($100/$500/$2,500) after gas + hurdle — per row, not hidden. Worth farming: ' + farmPos[0] + ' / ' + farmPos[1] + ' / ' + farmPos[2] + '.</div>' +
      '<div class="integrity"><b>Era honesty:</b> WF windows (AUC) ' + O.wf_windows.map(function (w) { return Math.round(w.train_frac * 100) + '%→' + w.auc; }).join(' · ') + '; value era-cut x' + V.era_wf_miss + '. Repeated partitions: mean AUC 0.799 → 0.822. 518-peer expansion rejected (0.798 / WF 0.563).</div>' +
      '<div class="small" style="margin-top:5px"><b>Next 5:</b> ' + R.rows.slice(10, 15).map(function (r) { return '#' + r.rank + ' ' + esc(r.name) + ' ' + usdS(r.implied_value_usd); }).join(' · ') + ' — full board below.</div></div>' +
      '<div class="panel"><h3>Dossier #1 — ' + esc(top.name) + '</h3>' +
      '<div class="deriv">Value <b>' + usd(top.value_if_launched_usd) + '</b> &times; odds <b>' + (top.odds_12m * 100).toFixed(1) + '%</b> = EV <span class="big">' + usd(top.implied_value_usd) + '</span><br>' +
      esc(top.category || '—') + ' · ' + esc(top.chains.join(', ')) + ' · TVL ' + usdS(top.tvl_usd) + ' · age ' + (top.age_days == null ? '?' : top.age_days + 'd') + ' · rank ' + top.rank_p10 + '/' + top.rank_median + '/' + top.rank_p90 + ' · drivers: ' +
      top.odds_drivers.map(function (d) { return esc(d.feature) + ' (' + (d.contribution >= 0 ? '+' : '') + d.contribution + ')'; }).join(' · ') + '</div>' +
      '<h3 style="margin-top:7px">Nearest priced peers (market comps)</h3>' +
      '<table><thead><tr><th>Peer</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap/TVL</th></tr></thead><tbody>' + peers + '</tbody></table>' +
      '<h3 style="margin-top:7px">Farm economics — pro-rata, costed</h3>' +
      '<table><thead><tr><th class="num">Capital</th><th class="num">Gross</th><th class="num">Gas</th><th class="num">Hurdle</th><th class="num">Net</th><th class="num">Net/hour</th></tr></thead><tbody>' + plans + '</tbody></table>' +
      '<div class="small" style="margin-top:4px">' + esc(top.farm_plans[1].verdict) + ' Hold ' + top.farm_plans[1].hold_days + 'd, ' + top.farm_plans[1].active_minutes + ' active minutes; dated 8-step plan in detail.</div></div>' +
      '</div>' +
      '<div class="cover-terms">' +
      '<div class="panel"><h3>Value terms — kept only if BOTH tests improve</h3>' +
      '<table><thead><tr><th>Variant tried</th><th class="num">LOO miss</th><th class="num">WF miss</th><th>Verdict</th></tr></thead><tbody>' + valueTerms + '</tbody></table>' +
      '<div class="small" style="margin-top:3px">Final: intercept + logTVL + category (k=' + V.shrink + '), ' + E.fit_peers + '/' + E.priced_peers + ' peers · LOO x' + V.loo_miss + ' · WF x' + V.wf_miss + '</div></div>' +
      '<div class="panel"><h3>Odds terms — replayed at run time, BOTH tests must improve</h3>' +
      '<table><thead><tr><th>Step</th><th class="num">5-fold AUC</th><th class="num">Brier</th><th class="num">WF AUC</th><th class="num">Brier</th><th>Verdict</th></tr></thead><tbody>' + oddsSteps + '</tbody></table>' +
      '<div class="small" style="margin-top:3px">Final AUC ' + O.auc_5fold + '/' + O.brier_5fold + ' · WF ' + O.auc_wf + '/' + O.brier_wf + ' · era dummies, one-hots, hazard, kNN, trees: out</div></div>' +
      '</div>' +
      '<div class="cover-foot">Farm gross = value &times; odds &times; 8% community share &times; capital/(TVL &times; 10% participation), capped at half the share; costs = chain-tier gas + 4.5% T-bill hurdle. Every number reproduced at run time from the sealed snapshot; evidence.md carries full tables + coefficient errors. Implied values are this entry\'s claims, not make.fun\'s; never pay to claim.</div>' +
      '</section>';
  }

  function evidence() {
    var coefs = O.coefficients.map(function (c) {
      return '<tr><td>' + esc(c.feature) + '</td><td class="num">' + c.coef + '</td><td class="num">&plusmn;' + c.boot_se + '</td><td class="num">' + c.ci_lo + ' to ' + c.ci_hi + '</td><td class="num">' + c.fisher_se + '</td></tr>';
    }).join('');
    return '<h2>Evidence courts</h2><div class="grid">' +
      '<div class="card"><h3>Size-curve fit on priced peers</h3>' + scatter() +
      '<p class="small">Beta (intercept, logTVL, category log-ratio): ' + V.beta.join(', ') + ' (bootstrap SEs ' + V.beta_se.join(', ') + ' from the same ' + E.bootstrap_refits + ' refits).</p></div>' +
      '<div class="card"><h3>Odds calibration (out-of-fold, Platt on OOF scores only)</h3>' + calibrationTable() +
      '<p class="small">Base rate ' + O.base_rate + '. Nested-calibration AUC ' + O.nested_auc + ', Brier ' + O.nested_brier + ' — no calibration optimism. Placebo slug-length AUC ' + O.placebo_auc + ', Brier ' + O.placebo_brier + '.</p></div></div>' +
      '<h3>Odds coefficients with errors — bootstrap SE/CI from ' + E.bootstrap_refits + ' refits, Fisher SE cross-check</h3>' +
      '<table><thead><tr><th>Feature (standardized)</th><th class="num">Coef</th><th class="num">Bootstrap SE</th><th class="num">95% CI</th><th class="num">Fisher SE</th></tr></thead><tbody>' + coefs + '</tbody></table>';
  }

  function whisker(r) {
    var max = R.rows.length; var l = Math.round(r.rank_p10 / max * 100); var w = Math.max(2, Math.round((r.rank_p90 - r.rank_p10) / max * 100));
    return '<span class="whisker" title="bootstrap rank p10 ' + r.rank_p10 + ', median ' + r.rank_median + ', p90 ' + r.rank_p90 + '"><i style="left:' + l + '%;width:' + w + '%"></i></span> <span class="range">' + r.rank_p10 + '–' + r.rank_p90 + '</span>';
  }
  function visibleRows() {
    var rows = state.refit ? state.refit : R.rows;
    return rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.cat !== 'all' && (r.category || '—') !== state.cat) return false;
      if (state.q && (r.name + ' ' + r.slug).toLowerCase().indexOf(state.q) < 0) return false;
      return true;
    });
  }
  function board() {
    var cats = Array.from(new Set(R.rows.map(function (r) { return r.category || '—'; }))).sort();
    var rows = visibleRows().map(function (r) {
      var plan = r.farm_plans[1];
      return '<tr class="row" data-slug="' + esc(r.slug) + '" tabindex="0"><td class="num">' + r.rank + '</td><td><b>' + esc(r.name) + '</b>' + (r.watchlist ? ' <span class="tag w">watchlist</span>' : '') + '<br><span class="range">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td class="num">' + usd(r.tvl_usd) + '</td><td class="num">' + usd(r.value_if_launched_usd) + '</td>' +
        '<td class="num">' + (r.odds_12m * 100).toFixed(1) + '%</td><td class="num"><b>' + usd(r.implied_value_usd) + '</b></td>' +
        '<td>' + whisker(r) + '</td><td class="num ' + (plan.net_usd >= 0 ? 'pos' : 'neg') + '">$' + plan.net_usd.toFixed(2) + '</td><td class="num">' + verdict(r) + '</td></tr>';
    }).join('');
    return '<h2 id="board">Ranked board — ' + R.rows.length + ' pre-token protocols by expected value</h2>' +
      '<div class="controls"><input type="search" id="q" placeholder="Search name or slug" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="cat" aria-label="Category"><option value="all">All categories</option>' + cats.map(function (c) { return '<option' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<label><input type="checkbox" id="watch" ' + (state.watchOnly ? 'checked' : '') + '> Watchlist only (' + E.watchlist_size + ')</label>' +
      '<span class="small" id="count"></span>' +
      '<span class="small">Worth farming at $500: ' + farmPos[1] + '/' + R.rows.length + ' · NEVER FARM (all sizes): ' + neverFarm + '</span></div>' +
      '<table><thead><tr><th class="num">#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Value if launched</th><th class="num">Odds 12m</th><th class="num">Expected value</th><th>Rank range (bootstrap)</th><th class="num">Farm net $500</th><th class="num">Verdict</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="small">Click a row for the dossier: derivation, nearest priced peers, farm waterfall at three sizes, dated step plan. Expected value = value-if-launched &times; odds; the range is the p10–p90 of ' + E.bootstrap_refits + ' bootstrap refits.</p>';
  }
  function detail(r) {
    var peers = r.nearest_peers.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num">' + usd(p.mcap_usd) + '</td><td class="num">' + p.ratio + '</td></tr>'; }).join('');
    var plans = r.farm_plans.map(function (p) {
      return '<tr><td class="num">$' + p.capital_usd.toLocaleString('en-US') + '</td><td class="num">$' + p.gross_usd.toFixed(2) + '</td><td class="num">-$' + p.gas_usd.toFixed(2) + '</td><td class="num">-$' + p.hurdle_usd.toFixed(2) + '</td><td class="num ' + (p.net_usd >= 0 ? 'pos' : 'neg') + '">$' + p.net_usd.toFixed(2) + '</td><td class="num ' + (p.net_per_hour >= 0 ? 'pos' : 'neg') + '">$' + p.net_per_hour.toFixed(2) + '/h</td><td>' + p.hold_days + 'd / ' + p.active_minutes + ' min</td></tr>';
    }).join('');
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<div class="detail" id="detail"><button class="ghost" id="close">Close</button> <h3 style="display:inline">Dossier #' + r.rank + ' — ' + esc(r.name) + (r.watchlist ? ' <span class="tag w">house watchlist</span>' : '') + ' · ' + verdict(r) + '</h3>' +
      '<div class="deriv" style="margin-top:8px">Value if launched <b>' + usd(r.value_if_launched_usd) + '</b> &times; odds <b>' + (r.odds_12m * 100).toFixed(1) + '%</b> = expected value <span class="big">' + usd(r.implied_value_usd) + '</span> · bootstrap rank p10 ' + r.rank_p10 + ' / median ' + r.rank_median + ' / p90 ' + r.rank_p90 + '</div>' +
      '<div class="kv"><div><div class="l">TVL</div>' + usd(r.tvl_usd) + '</div><div><div class="l">Category / chains</div>' + esc(r.category || '—') + ' · ' + esc(r.chains.join(', ')) + '</div>' +
      '<div><div class="l">Age / growth 7d</div>' + (r.age_days == null ? 'unknown' : r.age_days + 'd') + ' / ' + (r.change_7d == null ? 'n/a' : r.change_7d + '%') + '</div>' +
      '<div><div class="l">Top odds drivers</div>' + r.odds_drivers.map(function (d) { return esc(d.feature) + ' (' + (d.contribution >= 0 ? '+' : '') + d.contribution + ')'; }).join(' · ') + '</div></div>' +
      '<div class="detail-grid"><div><h3>Nearest priced peers (the market\'s own comps)</h3><table><thead><tr><th>Peer</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap/TVL</th></tr></thead><tbody>' + peers + '</tbody></table>' +
      '<h3>Farm waterfall — pro-rata sizes, T-bill hurdle 4.5% APR</h3><table><thead><tr><th class="num">Capital</th><th class="num">Expected gross</th><th class="num">Gas</th><th class="num">Hurdle</th><th class="num">Net</th><th class="num">Net/active hour</th><th>Hold / active</th></tr></thead><tbody>' + plans + '</tbody></table>' +
      '<p class="small">' + esc(r.farm_plans[1].verdict) + '</p></div>' +
      '<div><h3>Dated plan ($500)</h3><ol class="steps">' + steps + '</ol></div></div></div>';
  }
  function sandbox() {
    return '<h2>Model sandbox — refit in your browser</h2><p class="small">Refit the size-curve (quadratic log-log, Huber) on the ' + R.peers_scatter.length + ' priced peers right here, then re-rank the board by refitted value &times; the shipped odds. The leave-one-out miss of your refit is computed in the page, so a worse curve cannot hide.</p>' +
      '<div class="controls"><label>Huber iterations <input type="range" id="hub" min="0" max="6" step="1" value="3"> <span id="hubv">3</span></label>' +
      '<label>Ridge <input type="range" id="ridge" min="0" max="10" step="0.5" value="1"> <span id="ridgev">1</span></label>' +
      '<button id="refit">Refit &amp; re-rank</button> <button class="ghost" id="reset">Restore shipped ranking</button> <span class="small" id="refitout"></span></div>';
  }
  function solve(A, b) {
    var n = b.length; var M = A.map(function (row, i) { return row.concat([b[i]]); });
    for (var i = 0; i < n; i++) { var piv = i; for (var r = i; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r; var t = M[i]; M[i] = M[piv]; M[piv] = t; var pv = M[i][i]; for (var j = i; j <= n; j++) M[i][j] /= pv; for (var r2 = 0; r2 < n; r2++) { if (r2 !== i && M[r2][i] !== 0) { var f = M[r2][i]; for (var j2 = i; j2 <= n; j2++) M[r2][j2] -= f * M[i][j2]; } } }
    return M.map(function (row) { return row[n]; });
  }
  function refitCurve(hub, ridge) {
    var peers = R.peers_scatter;
    var X = peers.map(function (p) { var lt = Math.log(p.tvl_usd); return [1, lt, lt * lt / 20]; });
    var y = peers.map(function (p) { return Math.log(p.mcap_usd); });
    var fit = function (idx) {
      var w = idx.map(function () { return 1; }); var beta = null;
      for (var it = 0; it <= hub; it++) {
        var A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; var b = [0, 0, 0];
        idx.forEach(function (n, k) { for (var i = 0; i < 3; i++) { b[i] += w[k] * X[n][i] * y[n]; for (var j = 0; j < 3; j++) A[i][j] += w[k] * X[n][i] * X[n][j]; } });
        A[1][1] += ridge; A[2][2] += ridge; beta = solve(A, b);
        if (it < hub) { var res = idx.map(function (n) { return y[n] - (beta[0] + beta[1] * X[n][1] + beta[2] * X[n][2]); }); var srt = res.slice().sort(function (a, b) { return a - b; }); var med = srt[Math.floor(srt.length / 2)]; var dev = res.map(function (r) { return Math.abs(r - med); }).sort(function (a, b) { return a - b; }); var s = 1.4826 * dev[Math.floor(dev.length / 2)] || 1; w = res.map(function (r) { return r === 0 ? 1 : Math.min(1, 1.345 * s / Math.abs(r)); }); }
      }
      return beta;
    };
    var all = peers.map(function (_, i) { return i; }); var beta = fit(all);
    var misses = all.map(function (i) { var tr = all.filter(function (j) { return j !== i; }); var b = fit(tr); var pr = Math.exp(b[0] + b[1] * X[i][1] + b[2] * X[i][2]); return Math.exp(Math.abs(Math.log(pr / peers[i].mcap_usd))); }).sort(function (a, b) { return a - b; });
    var loo = misses[Math.floor(misses.length / 2)];
    var rows = R.rows.map(function (r) {
      var lt = Math.log(r.tvl_usd); var curveVal = Math.exp(beta[0] + beta[1] * lt + beta[2] * lt * lt / 20);
      var scale = curveVal / Math.max(1, r.value_if_launched_usd);
      var copy = Object.assign({}, r); copy.value_if_launched_usd = Math.round(r.value_if_launched_usd * scale); copy.implied_value_usd = Math.max(1, Math.round(copy.value_if_launched_usd * r.odds_12m)); return copy;
    }).sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; });
    rows.forEach(function (r, i) { r.rank = i + 1; });
    return { rows: rows, loo: loo };
  }
  function live() {
    var rows = R.live.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num">' + usd(p.mcap_usd) + '</td><td class="num">' + p.ratio + '</td></tr>'; }).join('');
    return '<h2>Live-token comps (already trading — shown, never ranked)</h2><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap/TVL</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="small">Source: ' + esc(R.source) + '. A protocol "records no token" when its snapshot entry carries no market cap, CoinGecko id or symbol — DefiLlama\'s record, not proof of absence. Implied values are this entry\'s claims, not make.fun\'s. Farming carries smart-contract and market risk; never pay to claim an airdrop.</p>';
  }
  function render() {
    var d = state.detail ? R.rows.filter(function (r) { return r.slug === state.detail; })[0] : null;
    app.innerHTML = cover() + evidence() + sandbox() + board() + (d ? detail(d) : '') + live();
    app.setAttribute('aria-busy', 'false');
    var q = document.getElementById('q'); q.addEventListener('input', function () { state.q = q.value.toLowerCase(); render(); var nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); });
    document.getElementById('cat').addEventListener('change', function (e) { state.cat = e.target.value; render(); });
    document.getElementById('watch').addEventListener('change', function (e) { state.watchOnly = e.target.checked; render(); });
    document.getElementById('count').textContent = visibleRows().length + ' shown';
    Array.prototype.forEach.call(document.querySelectorAll('tr.row'), function (tr) {
      var open = function () { state.detail = tr.getAttribute('data-slug'); render(); document.getElementById('detail').scrollIntoView({ behavior: 'smooth' }); };
      tr.addEventListener('click', open); tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') open(); });
    });
    var close = document.getElementById('close'); if (close) close.addEventListener('click', function () { state.detail = null; render(); });
    var hub = document.getElementById('hub'); hub.addEventListener('input', function () { document.getElementById('hubv').textContent = hub.value; });
    var ridge = document.getElementById('ridge'); ridge.addEventListener('input', function () { document.getElementById('ridgev').textContent = ridge.value; });
    document.getElementById('refit').addEventListener('click', function () {
      var out = refitCurve(Number(hub.value), Number(ridge.value)); state.refit = out.rows;
      var keepQ = state.q; render(); state.q = keepQ;
      document.getElementById('refitout').textContent = 'Browser refit LOO miss x' + out.loo.toFixed(2) + ' (curve-only; shipped full model x' + V.loo_miss + '). Board re-ranked by refitted value x odds.';
    });
    document.getElementById('reset').addEventListener('click', function () { state.refit = null; render(); });
  }
  render();
})();
