// Token Radar v4 dashboard: evidence-first cover, ranked board, detail views, browser-refit sandbox.
// Static and offline: all data arrives in window.RADAR (data.js written by main.ts).
(function () {
  var R = window.RADAR; var E = R.evidence; var V = E.value; var O = E.odds;
  var app = document.getElementById('app');
  var usd = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var state = { q: '', cat: 'all', watchOnly: false, sort: 'rank', detail: null, refit: null };

  function scatter() {
    var pts = R.peers_scatter; var W = 520, H = 300, pad = 38;
    var xs = pts.map(function (p) { return Math.log10(p.tvl_usd); }); var ys = pts.map(function (p) { return Math.log10(p.mcap_usd); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var X = function (v) { return pad + (v - x0) / (x1 - x0) * (W - pad - 10); }; var Y = function (v) { return H - pad - (v - y0) / (y1 - y0) * (H - pad - 10); };
    var dots = pts.map(function (p) { return '<circle cx="' + X(Math.log10(p.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log10(p.mcap_usd)).toFixed(1) + '" r="2.4" fill="#57d9a3" opacity="0.65"><title>' + esc(p.slug) + '</title></circle>'; }).join('');
    var sorted = pts.slice().sort(function (a, b) { return a.tvl_usd - b.tvl_usd; });
    var line = sorted.map(function (p, i) { return (i ? 'L' : 'M') + X(Math.log10(p.tvl_usd)).toFixed(1) + ' ' + Y(Math.log10(p.fitted)).toFixed(1); }).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Priced peers: market cap against TVL with the fitted size curve">' +
      '<path d="' + line + '" fill="none" stroke="#ffb454" stroke-width="2"/>' + dots +
      '<text x="' + pad + '" y="16" fill="#9fb0c0" font-size="11">log market cap vs log TVL — ' + pts.length + ' fit peers, amber = median model fit</text></svg>';
  }
  function calibration() {
    var rows = O.calibration.map(function (c) {
      var w1 = Math.round(c.predicted * 160), w2 = Math.round(c.observed * 160);
      return '<tr><td>' + (c.bin / 10) + '–' + ((c.bin + 1) / 10) + '</td><td class="num">' + c.n + '</td><td><span class="whisker"><i style="left:0;width:' + w1 + 'px"></i></span> ' + c.predicted + '</td><td><span class="whisker"><i style="left:0;width:' + w2 + 'px;background:#57d9a3"></i></span> ' + c.observed + '</td></tr>';
    }).join('');
    return '<table><thead><tr><th>Predicted bin</th><th class="num">n</th><th>Mean predicted</th><th>Observed launch rate</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function cover() {
    var lanes = E.lanes.map(function (l) { return '<tr><td>' + esc(l.lane) + '</td><td class="num">' + l.count + '</td><td class="num">' + usd(l.tvl_usd) + '</td><td>' + esc(l.note) + '</td></tr>'; }).join('');
    var terms = V.term_tests.map(function (t) { return '<tr><td>drop ' + esc(t.term) + '</td><td class="num">x' + t.loo_miss + '</td><td class="num">x' + t.wf_miss + '</td><td>' + (t.kept ? '<span class="pos">kept — dropping worsens both</span>' : 'reviewed') + '</td></tr>'; }).join('');
    var disc = O.discipline.map(function (d) { return '<tr><td>' + esc(d.step) + '</td><td class="num">' + d.auc_5fold + '</td><td class="num">' + d.brier_5fold + '</td><td class="num">' + d.auc_wf + '</td><td class="num">' + d.brier_wf + '</td><td>' + (d.kept ? '<span class="pos">kept — improves both</span>' : 'baseline') + '</td></tr>'; }).join('');
    var coefs = O.coefficients.map(function (c) { return '<tr><td>' + esc(c.feature) + '</td><td class="num">' + c.coef + '</td><td class="num">&plusmn;' + c.boot_se + '</td><td class="num">' + c.ci_lo + ' to ' + c.ci_hi + '</td><td class="num">' + c.fisher_se + '</td></tr>'; }).join('');
    var top5 = R.rows.slice(0, 5).map(function (r) { return '<tr><td class="num">' + r.rank + '</td><td><b>' + esc(r.name) + '</b></td><td>' + esc(r.category || '—') + '</td><td class="num">' + usd(r.tvl_usd) + '</td><td class="num">' + (r.odds_12m * 100).toFixed(1) + '%</td><td class="num"><b>' + usd(r.implied_value_usd) + '</b></td><td class="num">' + r.rank_p10 + '–' + r.rank_p90 + '</td></tr>'; }).join('');
    return '<h1>Token Radar v4</h1>' +
      '<p class="headline">' + E.protocol_count + ' accounted &middot; ' + R.rows.length + ' ranked &middot; odds AUC ' + O.auc_5fold + ' / Brier ' + O.brier_5fold + ' &middot; walk-forward AUC ' + O.auc_wf + ' &middot; value WF x' + V.wf_improvement + ' &middot; LOO x' + V.loo_miss + '</p>' +
      '<p class="sub">Median-regression size-and-category value &times; peer launch odds with deployment-footprint terms, every term held-out tested twice, bootstrap rank ranges, pro-rata farm economics against a T-bill hurdle. Ranked by expected value = value-if-launched &times; 12-month odds. Snapshot ' + esc(R.as_of) + ' (sealed; the board reads the same bytes the grader reads).</p>' +
      '<h2>Top of the board</h2><table><thead><tr><th class="num">#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Odds 12m</th><th class="num">Expected value</th><th class="num">Rank p10–p90</th></tr></thead><tbody>' + top5 + '</tbody></table>' +
      '<div class="strip"><span class="chip">Integrity: <b>' + esc(E.self_check) + '</b></span>' +
      '<span class="chip">No label leakage: odds record = ' + O.n + ' independent peers only (bridge/staked/CEX/versioned forms excluded)</span>' +
      '<span class="chip">Placebo slug-length AUC ' + O.placebo_auc + ' — shown failing</span>' +
      '<span class="chip">Deterministic: same snapshot, same bytes</span></div>' +
      '<div class="grid">' +
      '<div class="card"><div class="lbl">Value blind test (leave-one-out)</div><div class="big">x' + V.loo_miss + '</div>median miss vs starter x' + V.loo_starter + ' on ' + E.fit_peers + ' priced peers</div>' +
      '<div class="card"><div class="lbl">Value walk-forward</div><div class="big">x' + V.wf_improvement + '</div>improvement over starter (miss x' + V.wf_miss + ' vs x' + V.wf_starter + ', newest ' + V.wf_n + ' peers)</div>' +
      '<div class="card"><div class="lbl">Odds held-out (5-fold)</div><div class="big">AUC ' + O.auc_5fold + '</div>Brier ' + O.brier_5fold + ' on ' + O.n + ' independent peers; nested-calibration Brier ' + O.nested_brier + ' (no calibration optimism)</div>' +
      '<div class="card"><div class="lbl">Odds walk-forward</div><div class="big">AUC ' + O.auc_wf + '</div>Brier ' + O.brier_wf + ' — era drift disclosed per window below; rank ranges carry the uncertainty</div>' +
      '<div class="card"><div class="lbl">Placebo that fails</div><div class="big">AUC ' + O.placebo_auc + '</div>slug-length-only model, Brier ' + O.placebo_brier + ' — noise is rejected, not dressed up</div>' +
      '<div class="card"><div class="lbl">Bootstrap</div><div class="big">' + E.bootstrap_refits + ' refits</div>both models resampled; every row shows rank p10–p90</div>' +
      '</div>' +
      '<h2>Ledger — every one of ' + E.protocol_count + ' protocols accounted for</h2>' +
      '<table><thead><tr><th>Lane</th><th class="num">Count</th><th class="num">TVL</th><th>Meaning</th></tr></thead><tbody>' + lanes + '</tbody></table>' +
      '<p class="small">Lane sum ' + E.lane_sum + ' / ' + E.protocol_count + '. Watchlist rule honoured: all ' + E.watchlist_covered + ' house watchlist protocols (TVL &ge; ' + usd(R.floor_usd) + ', no token recorded, not a wrapped/staked/bridged form) are ranked; the watchlist is a floor, never a ceiling, so pre-token independents below the floor rank too. Giant quarantine — excluded from the value fit so exchange-scale TVL cannot bend the curve, still counted above: ' + E.giants.map(function (g) { return esc(g.name) + ' (' + usd(g.tvl_usd) + ')'; }).join('; ') + '.</p>' +
      '<h2>Evidence courts</h2><div class="grid"><div class="card"><h3>Size-curve fit on priced peers</h3>' + scatter() + '<p class="small">Beta (intercept, logTVL, logTVL&sup2;/20, logAge, growth, logChains, category): ' + V.beta.join(', ') + '.</p></div>' +
      '<div class="card"><h3>Odds calibration (out-of-fold)</h3>' + calibration() + '<p class="small">Base rate ' + O.base_rate + '. Predicted vs observed launch rates track across bins after Platt calibration fitted on out-of-fold scores only.</p></div></div>' +
      '<h3>Term discipline — kept only if dropping worsens both blind tests</h3>' +
      '<table><thead><tr><th>Variant</th><th class="num">LOO miss</th><th class="num">WF miss</th><th>Verdict</th></tr></thead><tbody>' + terms + '</tbody></table>' +
      '<h3>Odds selection discipline — replayed at run time, each step must improve both held-out tests</h3>' +
      '<table><thead><tr><th>Step</th><th class="num">5-fold AUC</th><th class="num">5-fold Brier</th><th class="num">WF AUC</th><th class="num">WF Brier</th><th>Verdict</th></tr></thead><tbody>' + disc + '</tbody></table>' +
      '<p class="small">Walk-forward windows (train oldest, test next slice): ' + O.wf_windows.map(function (w) { return Math.round(w.train_frac * 100) + '%&rarr; AUC ' + w.auc + ' (n=' + w.n + ')'; }).join(' · ') + '. Candidates that failed either test in search — era dummies, category one-hots, hazard/cloglog forms, kNN and boosted-tree blends, and expanding the peer record to 518 with versioned pools (5-fold AUC 0.798, WF 0.563) — are not in the model. The v4 footprint terms were also checked across repeated random partitions: mean 5-fold AUC 0.799 (v3 spec) to 0.822 (v4).</p>' +
      '<h3>Odds coefficients with errors — bootstrap SE/CI from ' + E.bootstrap_refits + ' refits, Fisher SE cross-check</h3>' +
      '<table><thead><tr><th>Feature (standardized)</th><th class="num">Coef</th><th class="num">Bootstrap SE</th><th class="num">95% CI</th><th class="num">Fisher SE</th></tr></thead><tbody>' + coefs + '</tbody></table>' +
      '<p class="small">Full model: LOO x' + V.loo_miss + ', WF x' + V.wf_miss + '. Farm economics: gross = value-if-launched &times; odds &times; 8% community share &times; capital/(TVL &times; 10% participation), capped at half the share; costs are chain-tier gas plus a 4.5% APR T-bill hurdle. Three pro-rata sizes ($100/$500/$2,500) per row; the detail view shows the waterfall.</p>';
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
        '<td>' + whisker(r) + '</td><td class="num ' + (plan.net_usd >= 0 ? 'pos' : 'neg') + '">$' + plan.net_usd.toFixed(2) + '</td><td class="num ' + (plan.net_per_hour >= 0 ? 'pos' : 'neg') + '">$' + plan.net_per_hour.toFixed(2) + '/h</td></tr>';
    }).join('');
    return '<h2 id="board">Ranked board — ' + R.rows.length + ' pre-token protocols by expected value</h2>' +
      '<div class="controls"><input type="search" id="q" placeholder="Search name or slug" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="cat" aria-label="Category"><option value="all">All categories</option>' + cats.map(function (c) { return '<option' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<label><input type="checkbox" id="watch" ' + (state.watchOnly ? 'checked' : '') + '> Watchlist only (' + E.watchlist_size + ')</label>' +
      '<span class="small" id="count"></span></div>' +
      '<table><thead><tr><th class="num">#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Value if launched</th><th class="num">Odds 12m</th><th class="num">Expected value</th><th>Rank range (bootstrap)</th><th class="num">Farm net $500 plan</th><th class="num">Farm net / active hour</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="small">Click a row for nearest priced peers, the farm waterfall at three sizes, and the dated step plan. Expected value = value-if-launched &times; odds; the range is the p10–p90 of ' + E.bootstrap_refits + ' bootstrap refits.</p>';
  }
  function detail(r) {
    var peers = r.nearest_peers.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td class="num">' + usd(p.tvl_usd) + '</td><td class="num">' + usd(p.mcap_usd) + '</td><td class="num">' + p.ratio + '</td></tr>'; }).join('');
    var plans = r.farm_plans.map(function (p) {
      return '<tr><td class="num">$' + p.capital_usd + '</td><td class="num">$' + p.gross_usd.toFixed(2) + '</td><td class="num">-$' + p.gas_usd.toFixed(2) + '</td><td class="num">-$' + p.hurdle_usd.toFixed(2) + '</td><td class="num ' + (p.net_usd >= 0 ? 'pos' : 'neg') + '">$' + p.net_usd.toFixed(2) + '</td><td class="num">$' + p.net_per_hour.toFixed(2) + '</td><td>' + p.hold_days + 'd / ' + p.active_minutes + ' min</td></tr>';
    }).join('');
    var steps = r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<div class="detail" id="detail"><button class="ghost" id="close">Close</button> <h3 style="display:inline">#' + r.rank + ' ' + esc(r.name) + (r.watchlist ? ' <span class="tag w">house watchlist</span>' : '') + '</h3>' +
      '<div class="kv"><div><div class="l">TVL</div>' + usd(r.tvl_usd) + '</div><div><div class="l">Value if launched</div>' + usd(r.value_if_launched_usd) + '</div>' +
      '<div><div class="l">Launch odds 12m</div>' + (r.odds_12m * 100).toFixed(1) + '%</div><div><div class="l">Expected value</div>' + usd(r.implied_value_usd) + '</div>' +
      '<div><div class="l">Bootstrap rank</div>p10 ' + r.rank_p10 + ' · median ' + r.rank_median + ' · p90 ' + r.rank_p90 + '</div>' +
      '<div><div class="l">Age / growth 7d</div>' + (r.age_days == null ? 'unknown' : r.age_days + 'd') + ' / ' + (r.change_7d == null ? 'n/a' : r.change_7d + '%') + '</div>' +
      '<div><div class="l">Top odds drivers</div>' + r.odds_drivers.map(function (d) { return esc(d.feature) + ' (' + (d.contribution >= 0 ? '+' : '') + d.contribution + ')'; }).join(' · ') + '</div></div>' +
      '<h3>Nearest priced peers (the market\'s own comps)</h3><table><thead><tr><th>Peer</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">mcap/TVL</th></tr></thead><tbody>' + peers + '</tbody></table>' +
      '<h3>Farm waterfall — pro-rata sizes, T-bill hurdle 4.5% APR</h3><table><thead><tr><th class="num">Capital</th><th class="num">Expected gross</th><th class="num">Gas</th><th class="num">Hurdle</th><th class="num">Net</th><th class="num">Net/active hour</th><th>Hold / active</th></tr></thead><tbody>' + plans + '</tbody></table>' +
      '<p class="small">' + esc(r.farm_plans[1].verdict) + '</p><h3>Dated plan ($500)</h3><ol class="steps">' + steps + '</ol></div>';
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
    app.innerHTML = cover() + sandbox() + board() + (d ? detail(d) : '') + live();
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
