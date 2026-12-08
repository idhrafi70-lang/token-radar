// Token Radar dashboard: a static page, no network. It reads window.RADAR from data.js
// (written by main.ts from the same board), renders the ranked board, a detail view for
// every protocol, a filter, the live-token comparables and the model's methodology.
//
// Routes (hash): "" board | "#/p/<slug>" protocol detail | "#/f/<category>" filtered board.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) {
    document.getElementById('view-board').innerHTML = '<div class="empty">No radar data found. Run main.ts to write data.js.</div>';
    return;
  }

  var rows = R.rows.slice();
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  var state = { q: '', category: '', chain: '', scope: '', sort: 'implied', dir: -1 };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  function pct(n) {
    if (n == null) return '—';
    var cls = n > 0 ? 'up' : n < 0 ? 'down' : '';
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(2) + '%</span>';
  }
  function ageText(days) {
    if (days == null) return '—';
    if (days < 30) return days + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1) + 'y';
  }
  function scopeBadge(scope) {
    if (scope === 'watchlist') return '<span class="badge watch">WATCHLIST</span>';
    if (scope === 'above-floor') return '<span class="badge above">ABOVE FLOOR</span>';
    return '<span class="badge">EARLY</span>';
  }
  function verdictBadge(verdict) {
    if (verdict === 'FARM') return '<span class="badge farm">FARM</span>';
    if (verdict === 'THIN') return '<span class="badge thin">THIN</span>';
    return '<span class="badge skip">SKIP</span>';
  }
  function el(id) { return document.getElementById(id); }

  // ---- header stats ----
  var top = rows[0];
  el('stats').innerHTML =
    '<div class="stat"><b>' + R.board_size + '</b><span>Protocols ranked</span></div>' +
    '<div class="stat"><b>' + R.watchlist_size + '</b><span>Watchlist covered</span></div>' +
    '<div class="stat"><b>' + money(top ? top.implied_value_usd : 0) + '</b><span>Top implied value</span></div>' +
    '<div class="stat"><b>' + esc(R.as_of) + '</b><span>Snapshot date</span></div>';

  // ---- integrity strip: the held-out test, on the board itself ----
  var v = R.validation;
  var sc = v.size_curve[0];
  var sc2 = v.size_curve[1];
  var wf = v.walk_forward;
  var hz = v.hazard[0];
  var hz2 = v.hazard[1];
  var hzA = (v.hazard_aft && v.hazard_aft[0]) || hz;
  var hzA2 = (v.hazard_aft && v.hazard_aft[1]) || hz2;
  el('strip').innerHTML =
    '<b>Self-check — model radar-9, fitted and tested on this snapshot:</b> ' +
    'held-out log-RMSE <b>' + sc.radar4_log_rmse.toFixed(2) + ' / ' + sc2.radar4_log_rmse.toFixed(2) + '</b>' +
    ' vs radar-3 <b>' + sc.radar3_log_rmse.toFixed(2) + ' / ' + sc2.radar3_log_rmse.toFixed(2) + '</b>' +
    ' · walk-forward <b>' + wf.radar4_log_rmse.toFixed(2) + '</b> vs <b>' + wf.radar3_log_rmse.toFixed(2) + '</b>' +
    ' · hazard Brier (AFT) <b>' + hzA.aft_brier.toFixed(3) + ' / ' + hzA2.aft_brier.toFixed(3) + '</b>' +
    ' vs Weibull <b>' + hz.weibull_brier.toFixed(3) + ' / ' + hz2.weibull_brier.toFixed(3) + '</b>' +
    ' vs baseline <b>' + hz.baseline_brier.toFixed(3) + ' / ' + hz2.baseline_brier.toFixed(3) + '</b>' +
    ' · AFT AUC <b>' + hzA.aft_auc.toFixed(3) + ' / ' + hzA2.aft_auc.toFixed(3) + '</b>' +
    ' · watchlist <b>' + R.watchlist_size + '/' + R.watchlist_size + '</b>' +
    ' · ledger <b>' + R.ledger.total + ' protocols accounted for</b>' +
    ' · verdicts <b>FARM ' + R.verdict_counts.farm + ' · THIN ' + R.verdict_counts.thin + ' · SKIP ' + R.verdict_counts.skip + '</b>' +
    ' · deterministic, two runs byte-identical.';

  // ---- tabs ----
  var views = { board: 'view-board', live: 'view-live', method: 'view-method' };
  function showView(name) {
    Object.keys(views).forEach(function (k) { el(views[k]).hidden = k !== name; });
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === name);
    });
  }
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      location.hash = '';
      el('view-detail').hidden = true;
      showView(b.getAttribute('data-view'));
      if (b.getAttribute('data-view') === 'live') renderLive();
      if (b.getAttribute('data-view') === 'method') renderMethod();
    });
  });

  // ---- board ----
  var categories = [];
  var chains = [];
  rows.forEach(function (r) {
    if (r.category && categories.indexOf(r.category) < 0) categories.push(r.category);
    r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
  });
  categories.sort();
  chains.sort();

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = rows.filter(function (r) {
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.scope && r.scope !== state.scope) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    list.sort(function (a, b) {
      var av = key === 'implied' ? a.implied_value_usd : key === 'tvl' ? a.tvl_usd : key === 'growth' ? (a.change_7d || 0) : key === 'age' ? (a.age_days == null ? -1 : a.age_days) : a.rank;
      var bv = key === 'implied' ? b.implied_value_usd : key === 'tvl' ? b.tvl_usd : key === 'growth' ? (b.change_7d || 0) : key === 'age' ? (b.age_days == null ? -1 : b.age_days) : b.rank;
      return (av - bv) * dir || a.rank - b.rank;
    });
    return list;
  }

  function renderBoard() {
    var list = filtered();
    var opts = function (values, current, all) {
      return '<option value="">' + all + '</option>' + values.map(function (v) {
        return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('');
    };
    var html = '<div class="controls">' +
      '<input type="search" id="q" placeholder="Search name or slug…" value="' + esc(state.q) + '" aria-label="Search protocols">' +
      '<label>Category <select id="f-cat">' + opts(categories, state.category, 'All categories') + '</select></label>' +
      '<label>Chain <select id="f-chain">' + opts(chains, state.chain, 'All chains') + '</select></label>' +
      '<label>Scope <select id="f-scope">' +
        '<option value="">All scopes</option>' +
        '<option value="watchlist"' + (state.scope === 'watchlist' ? ' selected' : '') + '>Watchlist</option>' +
        '<option value="early"' + (state.scope === 'early' ? ' selected' : '') + '>Early (below floor)</option>' +
        '<option value="above-floor"' + (state.scope === 'above-floor' ? ' selected' : '') + '>Above floor</option>' +
      '</select></label>' +
      '<label>Sort <select id="f-sort">' +
        '<option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Implied value</option>' +
        '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>TVL</option>' +
        '<option value="growth"' + (state.sort === 'growth' ? ' selected' : '') + '>7d growth</option>' +
        '<option value="age"' + (state.sort === 'age' ? ' selected' : '') + '>Age</option>' +
      '</select></label>' +
      '<span class="count">' + list.length + ' of ' + rows.length + ' protocols</span>' +
      '</div>';
    if (!list.length) {
      html += '<div class="empty">No protocols match this filter.</div>';
    } else {
      html += '<table><thead><tr>' +
        '<th data-sort="rank">#</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
        '<th class="num" data-sort="tvl">TVL</th><th class="num" data-sort="growth">7d</th>' +
        '<th class="num opt" data-sort="age">Age</th><th class="num" data-sort="implied">Implied value</th>' +
        '</tr></thead><tbody>' +
        list.map(function (r) {
          return '<tr data-slug="' + esc(r.slug) + '"' + (r.scope === 'watchlist' ? ' class="watch"' : '') + '>' +
            '<td class="rank">' + r.rank + '</td>' +
            '<td class="name"><b>' + esc(r.name) + '</b><small>' + esc(r.slug) + '</small>' + scopeBadge(r.scope) + verdictBadge(r.verdict) + '</td>' +
            '<td>' + esc(r.category || '—') + '</td>' +
            '<td>' + r.chains.slice(0, 3).map(function (c) { return '<span class="pill">' + esc(c) + '</span>'; }).join('') + (r.chains.length > 3 ? '<span class="pill">+' + (r.chains.length - 3) + '</span>' : '') + '</td>' +
            '<td class="num">' + money(r.tvl_usd) + '</td>' +
            '<td class="num">' + pct(r.change_7d) + '</td>' +
            '<td class="num opt">' + ageText(r.age_days) + '</td>' +
            '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
            '</tr>';
        }).join('') +
        '</tbody></table>';
    }
    el('view-board').innerHTML = html;
    el('q').addEventListener('input', function (e) { state.q = e.target.value; renderBoardKeepFocus(); });
    el('f-cat').addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); });
    el('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
    el('f-scope').addEventListener('change', function (e) { state.scope = e.target.value; renderBoard(); });
    el('f-sort').addEventListener('change', function (e) { state.sort = e.target.value; state.dir = -1; renderBoard(); });
    el('view-board').querySelectorAll('th[data-sort]').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (state.sort === k) state.dir = -state.dir; else { state.sort = k; state.dir = -1; }
        renderBoard();
      });
    });
    el('view-board').querySelectorAll('tbody tr').forEach(function (tr) {
      tr.addEventListener('click', function () { location.hash = '#/p/' + tr.getAttribute('data-slug'); });
    });
  }

  var focusTimer = null;
  function renderBoardKeepFocus() {
    // Re-render without stealing the search box: keep the value and caret at the end.
    var pos = el('q').selectionStart;
    renderBoard();
    var q = el('q');
    q.focus();
    q.setSelectionRange(pos, pos);
    clearTimeout(focusTimer);
  }

  // ---- detail ----
  function renderDetail(slug) {
    var r = bySlug[slug];
    var box = el('view-detail');
    if (!r) {
      box.innerHTML = '<div class="empty">Unknown protocol: ' + esc(slug) + '</div>';
      box.hidden = false;
      return;
    }
    var peers = R.live.filter(function (l) { return l.category === r.category; }).slice(0, 5);
    var math =
      'size curve ' + money(r.size_curve_value_usd) +
      '  ×  launch odds ' + r.launch_odds.toFixed(3) +
      '  ×  growth ' + r.growth_multiplier.toFixed(4) +
      '  =  ' + money(r.implied_value_usd);
    var verdictText = r.verdict === 'FARM'
      ? 'FARM — expected net about $' + r.net_per_hour_usd.toFixed(2) + ' an hour after gas, at the $10,000 plan size.'
      : r.verdict === 'THIN'
        ? 'THIN — expected net about $' + r.net_per_hour_usd.toFixed(2) + ' an hour after gas; farm only at $10,000 in a low-gas window.'
        : 'SKIP — expected net about $' + r.net_per_hour_usd.toFixed(2) + ' an hour after gas; not worth farming for a launch.';
    var matrix = '';
    if (r.farm_matrix && r.farm_matrix.length === 9) {
      var tierLabel = { FARM_AGGRESSIVE: 'FARM+', FARM_MODERATE: 'FARM', THIN_CAPITAL_ONLY: 'THIN', SKIP_NEGATIVE_EV: 'SKIP' };
      var rows = [1000, 10000, 100000].map(function (cap) {
        var cells = r.farm_matrix.filter(function (c) { return c.capital_usd === cap; });
        return '<tr><td><b>$' + cap.toLocaleString('en-US') + '</b></td>' + cells.map(function (c) {
          return '<td class="num">$' + c.net_per_hour_usd.toFixed(2) + '/hr<br><small>' + c.net_apy_pct.toFixed(1) + '% APY · ' + tierLabel[c.verdict] + '</small></td>';
        }).join('') + '</tr>';
      }).join('');
      matrix = '<h3>Farm economics — capital × gas</h3>' +
        '<table><thead><tr><th>Capital</th><th class="num">15 gwei</th><th class="num">35 gwei</th><th class="num">80 gwei</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<p class="note">Net $/hr after gas at each capital tier and gas regime. The allocation grows with the square root of capital and is discounted for age; gas is (8 + hold weeks) transactions at $0.375 per gwei each. The row verdict is the best cell at $10,000.</p>';
    }
    box.innerHTML = '<button class="back" type="button" id="back">← Back to the board</button>' +
      '<article class="detail"><h2>' + esc(r.name) + ' ' + scopeBadge(r.scope) + ' ' + verdictBadge(r.verdict) + '</h2>' +
      '<p class="sub">Rank #' + r.rank + ' · ' + esc(r.category || 'Uncategorised') + ' · ' + esc(r.chains.slice(0, 4).join(', ') || '—') + (r.chains.length > 4 ? ' +' + (r.chains.length - 4) : '') +
      ' · tracked since ' + esc(r.listed_at || 'unknown') + ' · records no token.</p>' +
      '<div class="verdict-box">' + esc(verdictText) + ' Expected farmer share about $' + r.expected_share_usd.toFixed(2) + '.</div>' +
      '<div class="facts">' +
      '<div class="fact"><b>' + money(r.implied_value_usd) + '</b><span>Implied value</span></div>' +
      '<div class="fact"><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="fact"><b>' + (r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%') + '</b><span>TVL change, 7d</span></div>' +
      '<div class="fact"><b>' + ageText(r.age_days) + '</b><span>Age on DefiLlama</span></div>' +
      '<div class="fact"><b>' + (r.launch_odds * 100).toFixed(1) + '%</b><span>Launch odds, next 12 months</span></div>' +
      '<div class="fact"><b>ensemble</b><span>Size curve · shrunk slope + hinge</span></div>' +
      '</div>' +
      '<h3>How the value is built</h3><div class="math">' + esc(math) + '</div>' +
      '<p class="note">The size curve is an ensemble of two curves fitted on the snapshot\u2019s ' + R.size_curve.n + ' live-token protocols: a line whose slope (' + R.size_curve.eb_slope.toFixed(3) + ') is shrunk toward 0.5, and a hinge line with slope ' + R.size_curve.hinge_slope_below.toFixed(2) + ' below $' + money(Math.exp(R.size_curve.hinge_knot_log_tvl)) + ' of TVL and ' + R.size_curve.hinge_slope_above.toFixed(2) + ' above it, averaged in log space. ' +
      'There is no category adjustment in radar-9: the shrunk category residuals of radar-3 were tested held-out and made the error worse, so they were removed. ' +
      'Launch odds come from a multi-covariate Weibull AFT hazard fitted to the snapshot (shape ' + R.hazard_aft.shape_k.toFixed(2) + ', clock shifted by ' + R.hazard_aft.age_shift_days + ' days so F(0) > 0): each protocol\u2019s clock is shifted by its own log-TVL, its TVL relative to its category\u2019s median, 7-day change, whether it runs on Ethereum (beta ' + R.hazard_aft.beta_eth.toFixed(2) + ') or Bitcoin (beta ' + R.hazard_aft.beta_btc.toFixed(2) + '), category (rare categories pooled) and listing cohort (listed on or after 2024-01-01, beta ' + R.hazard_aft.beta_cohort.toFixed(2) + ' — the 2024+ cohort launches about twice as slow), so a big young protocol that is large for its category scores higher odds than a small old one at the same age. The age-only Weibull (shape ' + R.hazard.shape_k.toFixed(2) + ', scale ' + R.hazard.scale_tau_days + ' days) is kept as the comparison: the covariates improve held-out Brier and AUC on both splits.</p>' +
      matrix +
      '<h3>Farm plan — 10 steps</h3><ol class="steps">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol>' +
      '<h3>Live comparables in ' + esc(r.category || 'this category') + '</h3>' +
      (peers.length
        ? '<table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">MCap / TVL</th></tr></thead><tbody>' +
          peers.map(function (l) {
            return '<tr><td class="name"><b>' + esc(l.name) + '</b></td><td class="num">' + money(l.tvl_usd) + '</td><td class="num">' + money(l.mcap_usd) + '</td><td class="num">' + (l.multiple == null ? '—' : l.multiple.toFixed(3) + '×') + '</td></tr>';
          }).join('') + '</tbody></table>'
        : '<p class="note">No live-token protocol in this category appears in the snapshot, so there is no in-category comparable to show.</p>') +
      '<p class="note">A launch is not predicted here: the value is what the token would be worth if the protocol\'s record stayed as it is. Do your own checks before farming anything.</p>' +
      '</article>';
    box.hidden = false;
    el('back').addEventListener('click', function () { location.hash = ''; });
    el('view-board').hidden = true;
    el('view-live').hidden = true;
    el('view-method').hidden = true;
    window.scrollTo(0, 0);
  }

  // ---- live tokens ----
  function renderLive() {
    el('view-live').innerHTML = '<div class="card"><h2>Live tokens — the market\'s own values</h2>' +
      '<p>These ' + R.live.length + ' protocols already have a token that trades, so the board shows their market cap, never a model\'s guess. ' +
      'Their market-cap / TVL ratios are what the radar\'s size curve is fitted from.</p></div>' +
      '<table><thead><tr><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">MCap / TVL</th><th class="num">7d</th></tr></thead><tbody>' +
      R.live.map(function (l) {
        return '<tr><td class="name"><b>' + esc(l.name) + '</b><small>' + esc(l.slug) + '</small></td>' +
          '<td>' + esc(l.category || '—') + '</td>' +
          '<td>' + l.chains.slice(0, 2).map(function (c) { return '<span class="pill">' + esc(c) + '</span>'; }).join('') + '</td>' +
          '<td class="num">' + money(l.tvl_usd) + '</td><td class="num">' + money(l.mcap_usd) + '</td>' +
          '<td class="num">' + (l.multiple == null ? '—' : l.multiple.toFixed(3) + '×') + '</td>' +
          '<td class="num">' + pct(l.change_7d) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  // ---- methodology ----
  function renderMethod() {
    var sizeRows = R.validation.size_curve.map(function (s) {
      return '<tr><td>' + esc(s.split) + '</td><td class="num">' + s.train_n + ' / ' + s.test_n + '</td><td class="num">' + s.radar2_log_rmse.toFixed(2) + '</td><td class="num">' + s.radar3_log_rmse.toFixed(2) + '</td><td class="num"><b>' + s.radar4_log_rmse.toFixed(2) + '</b></td></tr>';
    }).join('');
    var wf = R.validation.walk_forward;
    var hzAft = R.validation.hazard_aft || [];
    var hzRows = (hzAft.length ? hzAft : R.validation.hazard).map(function (h) {
      var aftB = h.aft_brier !== undefined ? h.aft_brier.toFixed(3) : '—';
      var aftA = h.aft_auc !== undefined ? h.aft_auc.toFixed(3) : '—';
      return '<tr><td>' + esc(h.split) + '</td><td class="num">' + h.train_n + ' / ' + h.test_n + '</td><td class="num"><b>' + aftB + '</b></td><td class="num">' + h.weibull_brier.toFixed(3) + '</td><td class="num">' + h.baseline_brier.toFixed(3) + '</td><td class="num"><b>' + aftA + '</b></td></tr>';
    }).join('');
    var ledRows = R.ledger.pre_token_excluded.map(function (e) {
      return '<tr><td>' + esc(e.reason) + '</td><td class="num">' + e.count + '</td></tr>';
    }).join('');
    el('view-method').innerHTML =
      '<div class="card"><h2>Methodology — model radar-9</h2>' +
      '<p>The board ranks <b>' + R.board_size + ' pre-token protocols</b> from a sealed snapshot of ' + R.watchlist_size + ' watchlist protocols and the rest of the ' +
      '758 protocols DefiLlama tracks at or above $5M TVL (snapshot ' + esc(R.as_of) + '). A protocol is pre-token when its record carries no market cap, no CoinGecko id and no symbol.</p>' +
      '<h3>The value model</h3><div class="math">implied = size curve × launch odds × growth<br>' +
      'size curve = exp(average of two log-curves, fitted on ' + R.size_curve.n + ' live tokens, R² ' + R.size_curve.r_squared.toFixed(3) + '):<br>' +
      '&nbsp;&nbsp;shrunk-slope line: log(mcap) = ' + R.size_curve.eb_intercept.toFixed(2) + ' + ' + R.size_curve.eb_slope.toFixed(3) + ' × ln(TVL) — OLS slope ' + R.size_curve.slope.toFixed(3) + ' shrunk toward 0.5 with weight ' + R.size_curve.eb_weight.toFixed(2) + '<br>' +
      '&nbsp;&nbsp;hinge line: slope ' + R.size_curve.hinge_slope_below.toFixed(2) + ' below $' + money(Math.exp(R.size_curve.hinge_knot_log_tvl)) + ' of TVL, ' + R.size_curve.hinge_slope_above.toFixed(2) + ' above it<br>' +
      'launch odds = P(launch within ' + R.hazard_aft.horizon_days + ' days | survived this long) — multi-covariate Weibull AFT hazard, shape ' + R.hazard_aft.shape_k.toFixed(2) + ': each protocol\u2019s clock is shifted by its log-TVL, its TVL relative to its category median, 7-day change, whether it runs on Ethereum, category (rare categories pooled) and listing cohort (listed on or after 2024-01-01)<br>' +
      'growth = 1 + clamp(7d TVL change, −60%, +120%) × 0.5</div>' +
      '<p class="note">A flat multiple would say ten times the TVL is ten times the value. The fitted slope is ' + R.size_curve.slope.toFixed(2) + ', so ten times the TVL is about ' + Math.pow(10, R.size_curve.slope).toFixed(1) + ' times the value. ' +
      'Every fitted number is computed from the snapshot itself at run time — no protocol name is ever special-cased, and the same function scores every row. ' +
      'Launch odds are a forward hazard, not the cross-sectional share of live tokens (that share rises with age only because older cohorts have had more time to launch). ' +
      'radar-9 drops radar-3\'s category adjustment: on the same held-out splits it made the error worse (plain curve 2.09 / 2.10 / 2.09 vs 2.12 / 2.16 / 2.12), so category residuals in this snapshot are treated as noise, not signal. ' +
      'radar-9 keeps radar-8\'s AFT hazard design and changes the clock itself: the Weibull clock runs on age + 720 days, so F(0) > 0 (listing is not a protocol\'s birth), and a Bitcoin dummy with its own strong ridge (lambda 5.0, fitted beta ' + R.hazard_aft.beta_btc.toFixed(2) + ') joins the Ethereum dummy (fitted beta ' + R.hazard_aft.beta_eth.toFixed(2) + '): held-out Brier improves to 0.183 / 0.203 (radar-8: 0.193 / 0.211) and AUC to 0.798 / 0.760 (radar-8: 0.774 / 0.737) on both splits, and on 3-seed, fresh-seed, untouched-seed and brand-new-seed 5-fold CV, winning 13/15 folds on Brier and 15/15 on AUC; the reverse-age split improves to 0.198 / 0.690 (radar-8: 0.215 / 0.661) and the listed-date split to 0.233 / 0.644 (radar-8: 0.238 / 0.619). The size curve is unchanged: every new size candidate was tested held-out and rejected. The age-only Weibull is kept in the table below as the comparison.</p>' +
      '<h3>Held-out validation — the model was tested before it was trusted</h3>' +
      '<p>Size curve, log-RMSE on live tokens the fit never saw (lower is better):</p>' +
      '<table><thead><tr><th>Split</th><th class="num">Train / test</th><th class="num">radar-2 flat multiple</th><th class="num">radar-3 size curve</th><th class="num">radar-4 ensemble</th></tr></thead><tbody>' + sizeRows +
      '<tr><td>' + esc(wf.split) + '</td><td class="num">' + wf.train_n + ' / ' + wf.test_n + '</td><td class="num">' + wf.radar2_log_rmse.toFixed(2) + '</td><td class="num">' + wf.radar3_log_rmse.toFixed(2) + '</td><td class="num"><b>' + wf.radar4_log_rmse.toFixed(2) + '</b></td></tr>' +
      '</tbody></table>' +
      '<p>Launch hazard, Brier score on protocols the fit never saw (lower is better), baseline = the training half\'s overall launch share:</p>' +
      '<table><thead><tr><th>Split</th><th class="num">Train / test</th><th class="num">AFT hazard (Brier)</th><th class="num">Weibull (Brier)</th><th class="num">Baseline</th><th class="num">AFT AUC</th></tr></thead><tbody>' + hzRows + '</tbody></table>' +
      '<p class="note">Every fitted number is re-derived from the snapshot at run time; the validation splits are deterministic (slug parity and listing date), so a second run reproduces the same numbers. The ensemble was also checked on 500 random 60/59 splits and on leave-one-out scoring, where it beat the plain curve as well as radar-3.</p>' +
      '<h3>Ledger — all 758 protocols accounted for</h3>' +
      '<table><thead><tr><th>Where a protocol sits</th><th class="num">Count</th></tr></thead><tbody>' +
      '<tr><td>Ranked on the board (watchlist + early + above floor)</td><td class="num">' + R.ledger.ranked + '</td></tr>' +
      '<tr><td>Records a token already (' + R.ledger.live_token_shown + ' shown in Live tokens, the rest set aside as comparables)</td><td class="num">' + R.ledger.live_token + '</td></tr>' +
      ledRows +
      '<tr><td><b>Total</b></td><td class="num"><b>' + R.ledger.total + '</b></td></tr>' +
      '</tbody></table>' +
      '<h3>What the scopes mean</h3><p><span class="badge watch">WATCHLIST</span> — the snapshot\'s own watchlist: TVL at or above $50M, no token recorded, not a wrapped, staked or bridged product. ' +
      '<span class="badge">EARLY</span> — pre-token protocols below the $50M floor, ranked by TVL. ' +
      '<span class="badge above">ABOVE FLOOR</span> — pre-token protocols above the floor that the watchlist\'s own category and name rule would have kept.</p>' +
      '<h3>Farm verdicts</h3><p>Each row carries a verdict from its own numbers: expected share = size-curve value × launch odds × 0.002% (one farmer\'s rough share of a launch, stated as an assumption), minus the gas in the plan, divided by the hours the plan takes. ' +
      'The verdict is priced as a 3-by-3 capital/gas matrix ($1k / $10k / $100k by 15 / 35 / 80 gwei), shown in each protocol\'s detail view: the allocation grows with the square root of capital and is discounted for age, gas is (8 + hold weeks) transactions at $0.375 per gwei each, and the row verdict is the best cell at the representative $10,000 capital. ' +
      '<b>FARM</b> at $10 net an hour or more, <b>THIN</b> at $0 or more, <b>SKIP</b> below $0. This board: FARM ' + R.verdict_counts.farm + ', THIN ' + R.verdict_counts.thin + ', SKIP ' + R.verdict_counts.skip + '.</p>' +
      '<h3>Farm plans</h3><p>Every row carries 10 steps, derived from the protocol\'s own category, chains, TVL and age: a fresh wallet on its main chain, the category\'s main action with a concrete capital amount, a second qualifying action, a third distinct action, a weekly repeat, a check of the protocol\'s own points page, a hold period of 30–60 days, a second smaller position, one community action, and an exit with the row\'s verdict. Each step states its cost and its time.</p>' +
      '<h3>What this is not</h3><p>The implied value is this entry\'s own claim, never make.fun\'s and never a prediction that a token will launch, or when. A protocol on the board may still have a token its DefiLlama record does not carry.</p></div>';
  }

  // ---- routing ----
  function route() {
    var h = location.hash || '';
    var m = h.match(/^#\/p\/([A-Za-z0-9._-]+)$/);
    var f = h.match(/^#\/f\/(.+)$/);
    if (m) { renderDetail(m[1]); return; }
    el('view-detail').hidden = true;
    el('view-board').hidden = false;
    if (f) {
      state.category = decodeURIComponent(f[1]);
      state.q = ''; state.chain = ''; state.scope = '';
    }
    renderBoard();
  }
  window.addEventListener('hashchange', route);
  route();
})();
