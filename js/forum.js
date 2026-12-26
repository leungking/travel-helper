(function () {
  function payload() { try { return JSON.parse(document.getElementById('flarum-json-payload').textContent) || {}; } catch (e) { return {}; } }
  function attr(n) { var p = payload(); var r = (p.resources || [])[0] || {}; return (r.attributes && r.attributes[n]) || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CHIPS = [
    { name: '机场', lng: 113.814, lat: 22.642 },
    { name: '前海', lng: 113.902, lat: 22.540 },
    { name: '福田', lng: 114.055, lat: 22.540 },
    { name: '深圳北', lng: 114.029, lat: 22.609 },
    { name: '罗湖', lng: 114.113, lat: 22.531 },
    { name: '深圳湾口岸', lng: 113.944, lat: 22.504 }
  ];
  function injectNav() {
    var existing = document.getElementById('travel-nav-link');
    if (existing && existing.dataset.placed) return;
    var anchor = document.querySelector('header a[href$="/complaint"], .Header-navigation a[href$="/complaint"]') ||
      document.querySelector('header a[href$="/p/rules"], .Header-navigation a[href$="/p/rules"]') ||
      document.querySelector('header a[href*="/p/"], .Header-navigation a[href*="/p/"]');
    if (existing && !anchor) return;
    if (existing) existing.closest('li,span').remove();
    if (anchor) {
      var item = anchor.closest('li') || anchor;
      var clone = item.cloneNode(true);
      var link = clone.tagName === 'A' ? clone : clone.querySelector('a');
      if (!link) return;
      link.id = 'travel-nav-link'; link.dataset.placed = '1'; link.href = '/travel';
      link.removeAttribute('aria-current');
      var icon = link.querySelector('i, svg');
      link.textContent = '';
      if (icon) { icon.className = 'icon fas fa-route Button-icon'; link.appendChild(icon); }
      link.appendChild(document.createTextNode('出行助手'));
      item.parentNode.insertBefore(clone, item);
      return;
    }
    var nav = document.querySelector('.Header-navigation ul') || document.querySelector('.Header-navigation');
    if (!nav) return;
    var li = document.createElement(nav.tagName === 'UL' ? 'li' : 'span');
    li.innerHTML = '<a id="travel-nav-link" href="/travel">出行助手</a>';
    nav.appendChild(li);
  }
  function toMin(t) { var p = String(t || '').split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); }
  function fmt(m) { m = Math.round(m); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function shanghaiNowMin() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
      var h = 0, mi = 0;
      parts.forEach(function (p) { if (p.type === 'hour') h = +p.value; if (p.type === 'minute') mi = +p.value; });
      return (h % 24) * 60 + mi + (new Date().getSeconds() / 60);
    } catch (e) { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  }
  function nextTrains() {
    var first = toMin(attr('travelFirstTrain') || '06:00');
    var last = toMin(attr('travelLastTrain') || '23:36');
    var peak = parseFloat(attr('travelHeadwayPeak')) || 4.5;
    var off = parseFloat(attr('travelHeadwayOffpeak')) || 6.5;
    var eve = parseFloat(attr('travelHeadwayEvening')) || 3;
    var wins = String(attr('travelPeakWindows') || '07:00-09:30,17:30-20:00').split(',').map(function (w) {
      var p = w.split('-'); return [toMin(p[0]), toMin(p[1])];
    });
    function headwayAt(m) {
      if (wins[0] && m >= wins[0][0] && m < wins[0][1]) return peak;
      if (wins[1] && m >= wins[1][0] && m < wins[1][1]) return eve;
      return off;
    }
    var deps = [], t = first, guard = 0;
    while (t <= last && guard++ < 600) { deps.push(t); t += headwayAt(t); }
    var now = shanghaiNowMin();
    var next = deps.filter(function (d) { return d >= now - 0.5; }).slice(0, 3);
    return { first: first, last: last, now: now, next: next, headway: headwayAt(now) };
  }
  function renderNext(el) {
    var station = attr('travelStationName') || '地铁站';
    var dir = attr('travelDirectionName') || '';
    var r = nextTrains();
    var body;
    if (r.now < r.first) {
      body = '<div class="th-next-empty">今日首班 ' + fmt(r.first) + '，之后约每 ' + r.headway + ' 分钟一班</div>';
    } else if (!r.next.length) {
      body = '<div class="th-next-empty">今日已收车，明日首班 ' + fmt(r.first) + '</div>';
    } else {
      body = '<div class="th-next-list">' + r.next.map(function (d, i) {
        var wait = Math.max(0, Math.round(d - r.now));
        return '<div class="th-next-item' + (i === 0 ? ' th-next-first' : '') + '"><span class="th-next-time">' + fmt(d) + '</span>' +
          '<span class="th-next-wait">' + (wait <= 0 ? '即将发车' : '约' + wait + '分钟后') + '</span></div>';
      }).join('') + '</div>';
    }
    el.innerHTML = '<div class="th-card-title">' + esc(station) + (dir ? ' · ' + esc(dir) : '') + '</div>' + body +
      '<div class="th-note">首班 ' + fmt(r.first) + ' · 末班 ' + fmt(r.last) + ' · 当前约每 ' + r.headway + ' 分钟一班</div>' +
      '<div class="th-note">计划时刻，非实时；延误与临时调整以深圳地铁官方为准。</div>';
  }
  function planHtml(p) {
    var segs = (p.segments || []).map(function (s) {
      if (s.type === 'walk') return '<li>步行 ' + esc(s.distance || '') + (s.to ? ' 至 ' + esc(s.to) : '') + '</li>';
      return '<li><strong>' + esc(s.line || '') + '</strong> ' + esc(s.from || '') + ' → ' + esc(s.to || '') +
        (s.stops ? '（' + esc(s.stops) + '站）' : '') + '</li>';
    }).join('');
    return '<div class="th-plan"><div class="th-plan-head"><span class="th-plan-dur">' + esc(p.duration) + ' 分钟</span>' +
      (p.fare ? '<span>¥' + esc(p.fare) + '</span>' : '') +
      '<span>换乘 ' + esc(p.transfers) + ' 次</span>' +
      (p.walking ? '<span>步行 ' + esc(p.walking) + '</span>' : '') + '</div>' +
      (segs ? '<ul class="th-segs">' + segs + '</ul>' : '') + '</div>';
  }
  function render(container) {
    injectNav();
    if (!container && location.pathname !== '/travel') return;
    if (document.getElementById('travel-helper')) return;
    var app = container || document.getElementById('app');
    if (!app) return;
    var origin = attr('travelOriginName') || '出发地';
    var routeOn = String(attr('travelRouteEnabled')) !== '0';
    var borderOn = String(attr('travelBorderEnabled')) !== '0';
    var mainlandOn = String(attr('travelMainlandEnabled')) !== '0';
    var mainlandQr = attr('travelMainlandQrUrl');
    if (!document.getElementById('th-style')) {
      var st = document.createElement('style'); st.id = 'th-style';
      st.textContent =
        '#travel-helper{max-width:760px;margin:24px auto;padding:16px;color:var(--text-color);box-sizing:border-box;}' +
        '#travel-helper *{box-sizing:border-box;}' +
        '.th-tabs{display:flex;gap:8px;margin:14px 0;}' +
        '.th-tab{flex:1;min-height:48px;border-radius:10px;border:1px solid rgba(127,127,127,.4);background:var(--control-bg);color:var(--text-color);font-size:16px;cursor:pointer;}' +
        '.th-tab.th-active{background:var(--primary-color,#0f766e);color:#fff;border-color:transparent;}' +
        '.th-card{background:var(--control-bg);border:1px solid rgba(127,127,127,.3);border-radius:12px;padding:16px;margin-bottom:14px;}' +
        '.th-card-title{font-size:17px;font-weight:600;margin-bottom:10px;}' +
        '.th-next-list{display:flex;gap:10px;flex-wrap:wrap;}' +
        '.th-next-item{flex:1;min-width:96px;text-align:center;border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:10px 6px;}' +
        '.th-next-first{border-color:var(--primary-color,#0f766e);}' +
        '.th-next-time{display:block;font-size:24px;font-weight:700;}' +
        '.th-next-wait{display:block;color:var(--muted-color);font-size:13px;margin-top:2px;}' +
        '.th-next-empty{font-size:17px;padding:6px 0;}' +
        '.th-note{color:var(--muted-color);font-size:13px;margin-top:10px;line-height:1.6;}' +
        '.th-chips{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;}' +
        '.th-chip{border:1px solid rgba(127,127,127,.45);background:var(--body-bg);color:var(--text-color);border-radius:999px;padding:8px 14px;cursor:pointer;font-size:15px;}' +
        '.th-row{display:flex;gap:10px;}' +
        '.th-row input{flex:1;min-width:0;min-height:48px;padding:12px;font-size:16px;color:var(--text-color);background:var(--body-bg);border:1px solid rgba(127,127,127,.45);border-radius:10px;}' +
        '.th-row button{flex:0 0 auto;min-height:48px;padding:0 20px;border-radius:10px;}' +
        '.th-plan{border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:12px;margin-top:12px;background:var(--body-bg);}' +
        '.th-plan-head{display:flex;gap:14px;flex-wrap:wrap;align-items:baseline;}' +
        '.th-plan-dur{font-size:20px;font-weight:700;}' +
        '.th-segs{margin:10px 0 0;padding-left:20px;line-height:1.9;}' +
        '.th-border-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;}' +
        '.th-border{border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:12px;background:var(--body-bg);}' +
        '.th-dot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:-1px;}' +
        '.th-links{display:flex;gap:10px;flex-wrap:wrap;}' +
        '@media (max-width:480px){#travel-helper{padding:12px;}.th-next-time{font-size:20px;}}';
      document.head.appendChild(st);
    }
    var wrap = document.createElement('div');
    wrap.id = 'travel-helper';
    wrap.innerHTML =
      '<h1 style="font-size:24px;margin:8px 0;">出行助手</h1>' +
      '<div class="th-tabs">' +
      (routeOn ? '<button class="th-tab th-active" id="th-tab-route">路线规划</button>' : '') +
      (borderOn ? '<button class="th-tab' + (routeOn ? '' : ' th-active') + '" id="th-tab-border">口岸通关</button>' : '') +
      '</div>' +
      '<div id="th-pane-route"' + (routeOn ? '' : ' style="display:none;"') + '>' +
      '<div class="th-card" id="th-next"></div>' +
      '<div class="th-card"><div class="th-card-title">地铁公交路线</div>' +
      '<div>出发：' + esc(origin) + '</div>' +
      '<div class="th-chips">' + CHIPS.map(function (c, i) { return '<button class="th-chip" data-chip="' + i + '">' + esc(c.name) + '</button>'; }).join('') + '</div>' +
      '<div class="th-row"><input id="th-dest" placeholder="输入目的地，如 深圳湾公园"><button id="th-go" class="Button Button--primary">查询</button></div>' +
      '<div id="th-result"></div>' +
      '<div class="th-note">结果仅供参考，以官方为准。</div></div>' +
      '<div class="th-card"><div class="th-card-title">铁路与航班</div><div class="th-links">' +
      '<a class="Button" href="https://www.12306.cn" target="_blank" rel="noopener">铁路 12306</a>' +
      '<a class="Button" href="https://www.szairport.com" target="_blank" rel="noopener">深圳机场</a>' +
      '</div></div></div>' +
      '<div id="th-pane-border" style="display:' + (routeOn ? 'none' : 'block') + ';">' +
      '<div class="th-card"><div class="th-card-title">口岸通关排队</div><div id="th-border-list">加载中…</div>' +
      '<div class="th-note">香港入境事务处开放数据，仅港方一侧排队等级，非精确分钟。</div></div>' +
      (mainlandOn
        ? '<div class="th-card"><h2 style="font-size:18px;margin-top:0;">大陆侧实况</h2>' +
          '<p style="line-height:1.9;margin:0 0 12px;">大陆侧排队与口岸实况在微信小程序「i口岸」，网页无法直达：微信里长按小程序码识别进入；微信外复制小程序名后打开微信，搜索粘贴即可进入。</p>' +
          (mainlandQr ? '<div style="text-align:center;margin:0 0 12px;"><img src="' + esc(mainlandQr) + '" alt="i口岸小程序码" style="width:180px;max-width:60vw;height:auto;border-radius:12px;background:#fff;padding:8px;"></div>' : '') +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">' +
          '<button id="th-copy-mini" class="Button Button--primary">复制小程序名「i口岸」</button>' +
          '<a class="Button" href="weixin://">打开微信</a>' +
          '<span id="th-copy-msg"></span></div></div>'
        : '') +
      '</div>';
    app.appendChild(wrap);
    var nextEl = document.getElementById('th-next');
    if (nextEl) { renderNext(nextEl); setInterval(function () { if (document.body.contains(nextEl)) renderNext(nextEl); }, 30000); }
    function showTab(which) {
      var r = document.getElementById('th-pane-route'), b = document.getElementById('th-pane-border');
      if (r) r.style.display = which === 'route' ? 'block' : 'none';
      if (b) b.style.display = which === 'border' ? 'block' : 'none';
      var tr = document.getElementById('th-tab-route'), tb = document.getElementById('th-tab-border');
      if (tr) tr.classList.toggle('th-active', which === 'route');
      if (tb) tb.classList.toggle('th-active', which === 'border');
      if (which === 'border') loadBorder();
    }
    var tr = document.getElementById('th-tab-route'), tb = document.getElementById('th-tab-border');
    if (tr) tr.onclick = function () { showTab('route'); };
    if (tb) tb.onclick = function () { showTab('border'); };
    function query(dest, lng, lat) {
      var box = document.getElementById('th-result');
      box.innerHTML = '<div class="th-note">查询中…</div>';
      var q = '/api/hooey/travel/route?dest=' + encodeURIComponent(dest);
      if (lng != null) q += '&lng=' + lng + '&lat=' + lat;
      fetch(q).then(function (r) { return r.json(); }).then(function (j) {
        if (j.error === 'no_key') { box.innerHTML = '<div class="th-note">路线查询待管理员填入地图 Key 后开通，下三班与口岸不受影响。</div>'; return; }
        if (j.error === 'rate_limited') { box.innerHTML = '<div class="th-note">查询太频繁，请稍后再试。</div>'; return; }
        if (!j.plans || !j.plans.length) { box.innerHTML = '<div class="th-note">没查到路线，换个目的地试试。</div>'; return; }
        box.innerHTML = j.plans.map(planHtml).join('') +
          '<div class="th-note">数据来源：' + esc(j.provider || '') + '</div>';
      }).catch(function () { box.innerHTML = '<div class="th-note">查询失败，请重试。</div>'; });
    }
    wrap.querySelectorAll('[data-chip]').forEach(function (btn) {
      btn.onclick = function () {
        var c = CHIPS[+btn.dataset.chip];
        document.getElementById('th-dest').value = c.name;
        query(c.name, c.lng, c.lat);
      };
    });
    var go = document.getElementById('th-go');
    if (go) go.onclick = function () {
      var v = document.getElementById('th-dest').value.trim();
      if (v) query(v);
    };
    var copyMini = document.getElementById('th-copy-mini');
    if (copyMini) copyMini.onclick = function () {
      function done() { document.getElementById('th-copy-msg').textContent = '小程序名已复制，打开微信搜索粘贴。'; }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText('i口岸').then(done, done);
      else {
        var ta = document.createElement('textarea');
        ta.value = 'i口岸'; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); } catch (e) { /* ignore */ }
        ta.remove(); done();
      }
    };
    var borderLoaded = false;
    function loadBorder() {
      if (borderLoaded) return; borderLoaded = true;
      var box = document.getElementById('th-border-list');
      fetch('/api/hooey/travel/border').then(function (r) { return r.json(); }).then(function (j) {
        if (!j.points || !j.points.length) { box.innerHTML = '<div class="th-note">口岸数据暂时取不到，请稍后再试。</div>'; return; }
        var colors = { green: '#16a34a', yellow: '#d97706', red: '#dc2626', grey: '#888' };
        box.innerHTML = '<div class="th-border-grid">' + j.points.map(function (p) {
          return '<div class="th-border"><div><span class="th-dot" style="background:' + (colors[p.level] || colors.grey) + ';"></span><strong>' + esc(p.name) + '</strong></div>' +
            '<div class="th-note">' + esc(p.label || '') + (p.detail ? '<br>' + esc(p.detail) : '') + (p.hours ? '<br>开放 ' + esc(p.hours) : '') + '</div></div>';
        }).join('') + '</div>' +
        (j.updated ? '<div class="th-note">更新时间：' + esc(j.updated) + '</div>' : '');
      }).catch(function () { box.innerHTML = '<div class="th-note">口岸数据暂时取不到，请稍后再试。</div>'; });
    }
    if (!routeOn && borderOn) loadBorder();
  }
  try {
    var reg = window.flarum && window.flarum.reg;
    var appMod = reg && reg.get('core', 'forum/app');
    var compMod = reg && reg.get('core', 'common/Component');
    var flarumApp = appMod && (appMod.default || appMod);
    var BaseComponent = compMod && (compMod.default || compMod);
    if (flarumApp && flarumApp.initializers && BaseComponent) {
      flarumApp.initializers.add('leungking-travel-helper', function () {
        class TravelPage extends BaseComponent {
          view() { return window.m('div', { oncreate: function (vnode) { render(vnode.dom); } }); }
        }
        flarumApp.routes['hooey.travel'] = { path: '/travel', component: TravelPage };
      });
    }
  } catch (e) { /* never break boot */ }
  function init() { render(); new MutationObserver(function () { render(); }).observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
module.exports = {};
