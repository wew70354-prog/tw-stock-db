// 載入畫面：像素風 Q 版臘腸沿著 K 線柱狀圖階梯往上跳
// - Loader.begin / Loader.end 由 Api.call 呼叫；等超過 300 ms 才顯示，顯示後至少停留 400 ms，避免閃爍
// - Loader.pageHtml 產生完全自含的頁面，給「新聞情緒」新分頁在等待時顯示
var Loader = (function () {
  var DELAY_MS = 300;
  var MIN_MS = 400;

  // ---- 像素圖樣（臘腸朝左畫，顯示時水平翻轉成朝右）----
  // K 輪廓　B 身體　D 深棕（耳朵、頭頂）　T 橘黃（嘴、胸口、腳掌）　E 眼睛　N 鼻子
  var COLORS = { K: '#2a1306', B: '#a5561f', D: '#6a3412', T: '#e2952f', E: '#120a06', N: '#120a06' };
  var ROWS = [
    '..................................',
    '..................................',
    '......KKKKKK......................',
    '.....KDDDDDDK.....................',
    '....KBBBKDDDDK....................',
    '...KBBTTKDDDDK....................',
    '..KBBBEBKDDDDK....................',
    '.KBBBBEBKDDDDK....................',
    'NTTTTBBBKDDDDKKKKKKKKKKKKKKKKKKK..',
    'NTTTTTTBKDDDDKBBBBBBBBBBBBBBBBBBK.',
    'KKTTTTTBKDDDDKBBBBBBBBBBBBBBBBBBK.',
    '..KKKKKKKDDDDKBBBBBBBBBBBBBBBBBBK.',
    '.........DDDDKBBBBBBBBBBBBBBBBBBK.',
    '.........KKKKKTTTBBBBBBBBBBBBBBBK.',
    '..............TTTTBBBBBBBBBBBBBBK.',
    '..............TTTBBBBBBBBBBBBBBBK.',
    '..............KKKKKKKKKKKKKKKKKKK.'
  ];
  var STAND = [ // 站姿的腳（第 17 列起）
    '..............KBBK.KDK.KDK.KBBK...',
    '..............KBBK.KDK.KDK.KBBK...',
    '..............KTTK.KTK.KTK.KTTK...',
    '..............KTTK.KTK.KTK.KTTK...',
    '..............KKKK.KKK.KKK.KKKK...'
  ];
  var AIR = [ // 跳在空中時，前腳往前伸、後腳往後伸
    '...........KBBBBBK.........KBBBBBK',
    '.......KTTTTK...............KTTTTK',
    '.......KKKKKK...............KKKKKK'
  ];
  var TAIL = ['....KK', '...KBK', '...KBK', '..KBK.', '..KBK.', '.KBK..', '.KBK..', '.KBBK.'];
  var EYE = { x: 6, y: 6 }; // 眨眼時蓋住眼睛的位置

  // 每根 K 線柱：中心 x、頂端 y、顏色（綠、紅、綠、紅、紅）
  var BARS = [
    { x: 52, top: 160, c: '#2fbf71', dk: '#1c8a52', lt: '#6fe3a3' },
    { x: 118, top: 140, c: '#e5484d', dk: '#a82b30', lt: '#ff8a8d' },
    { x: 184, top: 120, c: '#2fbf71', dk: '#1c8a52', lt: '#6fe3a3' },
    { x: 250, top: 98, c: '#e5484d', dk: '#a82b30', lt: '#ff8a8d' },
    { x: 316, top: 76, c: '#e5484d', dk: '#a82b30', lt: '#ff8a8d' }
  ];

  var CSS =
    '.ld-overlay{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(11,20,32,.82)}' +
    '.ld-overlay[hidden]{display:none}' +
    '.ld-card{width:min(88vw,440px)}' +
    '.ld-svg{display:block;width:100%;height:auto}' +
    '.ld-gx{animation:ldgx 6s steps(4,end) infinite}' +
    '.ld-gy{animation:ldgy 6s steps(4,end) infinite}' +
    '.ld-stand{animation:ldst 6s steps(1,end) infinite}' +
    '.ld-air{opacity:0;animation:ldai 6s steps(1,end) infinite}' +
    '.ld-tw{animation:ldtw .5s steps(1,end) infinite}' +
    '.ld-lid{opacity:0;animation:ldlid 3s steps(1,end) infinite}' +
    '.ld-sp{opacity:0;animation:ldsp 6s steps(1,end) infinite}' +
    '.ld-trend{animation:lddash 1.2s steps(6,end) infinite}' +
    '.ld-d1,.ld-d2,.ld-d3{animation:lddot 1.2s steps(1,end) infinite}.ld-d2{animation-delay:.3s}.ld-d3{animation-delay:.6s}' +
    '@keyframes ldgx{0%,5%{transform:translateX(0);opacity:1}15%,20%{transform:translateX(66px)}30%,35%{transform:translateX(132px)}45%,50%{transform:translateX(198px)}60%,77%{transform:translateX(264px);opacity:1}87%{transform:translateX(264px);opacity:0}87.1%,93%{transform:translateX(0);opacity:0}98%,100%{transform:translateX(0);opacity:1}}' +
    '@keyframes ldgy{0%,5%{transform:translateY(0)}9%{transform:translateY(-44px)}15%,20%{transform:translateY(-20px)}24%{transform:translateY(-64px)}30%,35%{transform:translateY(-40px)}39%{transform:translateY(-86px)}45%,50%{transform:translateY(-62px)}54%{transform:translateY(-110px)}60%,64%{transform:translateY(-84px)}67%{transform:translateY(-106px)}70%,72%{transform:translateY(-84px)}75%{transform:translateY(-100px)}77%,87%{transform:translateY(-84px)}87.1%,100%{transform:translateY(0)}}' +
    '@keyframes ldst{0%{opacity:1}5%{opacity:0}15%{opacity:1}20%{opacity:0}30%{opacity:1}35%{opacity:0}45%{opacity:1}50%{opacity:0}60%{opacity:1}64%{opacity:0}70%{opacity:1}72%{opacity:0}77%,100%{opacity:1}}' +
    '@keyframes ldai{0%{opacity:0}5%{opacity:1}15%{opacity:0}20%{opacity:1}30%{opacity:0}35%{opacity:1}45%{opacity:0}50%{opacity:1}60%{opacity:0}64%{opacity:1}70%{opacity:0}72%{opacity:1}77%,100%{opacity:0}}' +
    '@keyframes ldtw{0%{transform:translate(0,0)}50%{transform:translate(1px,0)}}' +
    '@keyframes ldlid{0%{opacity:0}92%{opacity:1}96%,100%{opacity:0}}' +
    '@keyframes ldsp{0%,62%{opacity:0}64%,70%{opacity:1}72%,76%{opacity:0}78%,84%{opacity:1}86%,100%{opacity:0}}' +
    '@keyframes lddash{to{stroke-dashoffset:-18}}' +
    '@keyframes lddot{0%,100%{opacity:.2}50%{opacity:1}}' +
    '@media (prefers-reduced-motion:reduce){.ld-gx,.ld-gy,.ld-stand,.ld-air,.ld-tw,.ld-lid,.ld-sp,.ld-trend,.ld-d1,.ld-d2,.ld-d3{animation:none}}';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // 把文字圖樣轉成 <rect>，同色連續格併成一個
  function rects(rows, ox, oy) {
    var out = '';
    rows.forEach(function (s, j) {
      var i = 0;
      while (i < s.length) {
        var c = s.charAt(i);
        if (c === '.') { i++; continue; }
        var k = i;
        while (k < s.length && s.charAt(k) === c) k++;
        out += '<rect x="' + (ox + i) + '" y="' + (oy + j) + '" width="' + (k - i) + '" height="1.04" fill="' + COLORS[c] + '"/>';
        i = k;
      }
    });
    return out;
  }

  function dogMarkup() {
    return '<g transform="translate(34,0) scale(-1,1)">' +
      '<g class="ld-tw">' + rects(TAIL, 28, 0) + '</g>' +
      rects(ROWS, 0, 0) +
      '<g class="ld-lid"><rect x="' + EYE.x + '" y="' + EYE.y + '" width="1" height="1.04" fill="' + COLORS.B + '"/>' +
      '<rect x="' + EYE.x + '" y="' + (EYE.y + 1) + '" width="1" height="1.04" fill="' + COLORS.K + '"/></g>' +
      '<g class="ld-stand">' + rects(STAND, 0, 17) + '</g>' +
      '<g class="ld-air">' + rects(AIR, 0, 17) + '</g>' +
      '</g>';
  }

  function barsMarkup() {
    var o = '';
    BARS.forEach(function (b) {
      var x = b.x - 21, h = 206 - b.top;
      o += '<rect x="' + (b.x - 2) + '" y="' + (b.top - 14) + '" width="4" height="14" fill="' + b.c + '"/>' +
        '<rect x="' + x + '" y="' + b.top + '" width="42" height="' + h + '" fill="' + b.c + '"/>' +
        '<rect x="' + (x + 34) + '" y="' + b.top + '" width="8" height="' + h + '" fill="' + b.dk + '"/>' +
        '<rect x="' + x + '" y="' + b.top + '" width="42" height="4" fill="' + b.lt + '"/>';
    });
    return o;
  }

  function starsMarkup() {
    var pts = [[286, 34], [350, 42], [318, 14]], o = '';
    pts.forEach(function (p, n) {
      o += '<g class="ld-sp" style="animation-delay:' + (n * 0.15) + 's">' +
        '<rect x="' + (p[0] - 1.5) + '" y="' + (p[1] - 4.5) + '" width="3" height="9"/>' +
        '<rect x="' + (p[0] - 4.5) + '" y="' + (p[1] - 1.5) + '" width="9" height="3"/></g>';
    });
    return o;
  }

  // 整個載入畫面（SVG 字串）。label 預設 LOADING
  function markup(label) {
    var text = esc(label || 'LOADING');
    var grid = '';
    for (var y = 60; y <= 180; y += 40) grid += '<line x1="0" y1="' + y + '" x2="380" y2="' + y + '"/>';
    return '<svg class="ld-svg" viewBox="0 0 380 240" role="img" aria-label="' + text + '" shape-rendering="crispEdges">' +
      '<rect width="380" height="240" rx="12" fill="#0f2236"/>' +
      '<g stroke="#fff" stroke-opacity=".06">' + grid + '</g>' +
      '<polyline class="ld-trend" points="52,160 118,140 184,120 250,98 316,76" fill="none" stroke="#4fc3f7" stroke-opacity=".5" stroke-width="3" stroke-dasharray="6 6"/>' +
      barsMarkup() +
      '<rect x="14" y="206" width="352" height="3" fill="#4fc3f7" fill-opacity=".4"/>' +
      '<g fill="#ffd54f">' + starsMarkup() + '</g>' +
      '<g transform="translate(52,160)"><g class="ld-gx"><g class="ld-gy"><g class="ld-dog" transform="translate(-19.8,-39.6) scale(1.8)">' + dogMarkup() + '</g></g></g></g>' +
      '<text x="190" y="230" text-anchor="middle" font-size="13" letter-spacing="3" fill="#b9d9ea" font-family="ui-monospace,Consolas,Menlo,monospace" font-weight="500">' +
      '<tspan class="ld-label">' + text + '</tspan><tspan class="ld-d1">.</tspan><tspan class="ld-d2">.</tspan><tspan class="ld-d3">.</tspan></text>' +
      '</svg>';
  }

  // 完全自含的頁面（沒有 script、沒有外部資源），寫進新分頁用
  function pageHtml(label) {
    return '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>' + esc(label || '載入中') + '</title>' +
      '<meta name="viewport" content="width=device-width, initial-scale=1"><style>' +
      'html,body{margin:0;height:100%;background:#0b1420}body{display:flex;align-items:center;justify-content:center}' + CSS +
      '</style></head><body><div class="ld-card">' + markup(label) + '</div></body></html>';
  }

  // ---- 預設的時鐘與顯示層（測試時用 use() 換掉）----
  var realClock = {
    now: function () { return Date.now(); },
    setTimeout: function (f, ms) { return setTimeout(f, ms); },
    clearTimeout: function (id) { clearTimeout(id); }
  };

  var overlay = null, styleAdded = false;
  var domView = {
    show: function (label) {
      if (typeof document === 'undefined') return;
      if (!styleAdded) {
        var st = document.createElement('style');
        st.id = 'ld-style';
        st.textContent = CSS;
        document.head.appendChild(st);
        styleAdded = true;
      }
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.className = 'ld-overlay';
        overlay.setAttribute('role', 'status');
        overlay.setAttribute('aria-live', 'polite');
        document.body.appendChild(overlay);
      }
      overlay.innerHTML = '<div class="ld-card">' + markup(label) + '</div>';
      overlay.hidden = false;
    },
    hide: function () { if (overlay) overlay.hidden = true; },
    setLabel: function (label) {
      if (!overlay) return;
      var n = overlay.querySelector('.ld-label');
      if (n) n.textContent = label;
    }
  };

  var clock = realClock, view = domView;
  var s = { n: 0, shown: false, since: 0, label: '', showTimer: null, hideTimer: null };

  function clearTimer(key) {
    if (s[key] !== null) { clock.clearTimeout(s[key]); s[key] = null; }
  }
  function doShow() {
    s.showTimer = null;
    s.shown = true;
    s.since = clock.now();
    view.show(s.label);
  }
  function doHide() {
    s.hideTimer = null;
    s.shown = false;
    view.hide();
  }

  var api = {
    DELAY_MS: DELAY_MS,
    MIN_MS: MIN_MS,
    CSS: CSS,
    markup: markup,
    pageHtml: pageHtml,

    // 開始一次等待。label：說明文字；opts.immediate：不等 300 ms，立刻顯示
    begin: function (label, opts) {
      s.n++;
      if (label) s.label = label;
      clearTimer('hideTimer');
      if (s.shown) {
        if (label) view.setLabel(s.label);
        return;
      }
      if (opts && opts.immediate) {
        clearTimer('showTimer');
        doShow();
      } else if (s.showTimer === null) {
        s.showTimer = clock.setTimeout(doShow, DELAY_MS);
      }
    },

    // 結束一次等待；全部結束後才關（顯示未滿 400 ms 則補滿）
    end: function () {
      if (s.n > 0) s.n--;
      if (s.n > 0) return;
      clearTimer('showTimer');
      if (!s.shown) return;
      var elapsed = clock.now() - s.since;
      if (elapsed >= MIN_MS) doHide();
      else s.hideTimer = clock.setTimeout(doHide, MIN_MS - elapsed);
    },

    // 測試用：換掉時鐘與顯示層並重設狀態；use(null) 還原預設
    use: function (cfg) {
      clearTimer('showTimer');
      clearTimer('hideTimer');
      clock = (cfg && cfg.clock) || realClock;
      view = (cfg && cfg.view) || domView;
      s = { n: 0, shown: false, since: 0, label: '', showTimer: null, hideTimer: null };
    }
  };
  return api;
})();
if (typeof module !== 'undefined') module.exports = Loader;
