// 應用程式主體：登入切換、分頁路由、效能資訊列
// 瀏覽器中 Fmt 為全域物件；Node 測試時改用 require
var FmtRef = (typeof Fmt !== 'undefined') ? Fmt : require('./format.js');
var App = {
  pages: {},
  current: null,

  registerPage: function (name, page) { App.pages[name] = page; },

  // 效能資訊列文字
  perfText: function (meta, roundTripMs) {
    if (!meta) return (typeof roundTripMs === 'number') ? '往返 ' + FmtRef.int(roundTripMs) + ' ms' : '';
    var s = '方法：' + FmtRef.methodLabel(meta.method) +
      '｜伺服器 ' + FmtRef.int(meta.serverMs) + ' ms' +
      '｜往返 ' + FmtRef.int(roundTripMs) + ' ms' +
      '｜讀取 ' + FmtRef.int(meta.rowsRead) + ' 列';
    if (meta.cacheHit) s += '（命中快取）';
    return s;
  },
  showPerf: function (meta, roundTripMs) {
    var el = document.getElementById('perf-bar');
    if (!el) return;
    el.textContent = App.perfText(meta, roundTripMs);
  },

  // 通知各頁清除使用者資料，避免下一位登入者看到前一位的內容
  clearUserData: function () {
    Object.keys(App.pages).forEach(function (k) {
      if (App.pages[k].clearUser) App.pages[k].clearUser();
    });
  },

  showLogin: function (msg) {
    App.clearUserData();
    document.getElementById('app-view').hidden = true;
    document.getElementById('login-view').hidden = false;
    document.getElementById('login-error').textContent = msg || '';
  },
  showApp: function () {
    var u = Api.getUser();
    document.getElementById('login-view').hidden = true;
    document.getElementById('app-view').hidden = false;
    document.getElementById('nav-user').textContent = u ? u.username : '';
    App.showPerf(null);
    App.route();
    // 只在進入應用程式時驗證一次 token（登入後或重新載入頁面）
    Api.call('me').catch(App.showError);
  },

  // token 過期或無效：清除登入狀態並回登入頁
  onAuthExpired: function () {
    sessionStorage.removeItem('tsdb_token');
    sessionStorage.removeItem('tsdb_user');
    App.current = null;
    if (typeof document !== 'undefined') App.showLogin('登入已逾時，請重新登入');
  },

  // ---- 單一登入通行券 ----
  // 網址 ?ticket=… 的第一個值（去頭尾空白），沒有則 null
  ticketFromSearch: function (search) {
    var v = new URLSearchParams(search || '').get('ticket');
    v = v ? v.trim() : '';
    return v || null;
  },
  // 移除網址上的 ticket 參數，其餘參數與 hash 保留
  urlWithoutTicket: function (pathname, search, hash) {
    var params = new URLSearchParams(search || '');
    params.delete('ticket');
    var rest = params.toString();
    return pathname + (rest ? '?' + rest : '') + (hash || '');
  },
  sentimentLink: function (base, ticket) {
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'ticket=' + encodeURIComponent(ticket);
  },
  // 網址帶通行券時：先清掉網址再兌換（失敗也要清乾淨）；沒有券回 false
  loginFromTicket: function (search, clean) {
    var ticket = App.ticketFromSearch(search);
    if (!ticket) return Promise.resolve(false);
    clean();
    return Api.redeemTicket(ticket).then(function () { return true; });
  },
  // 點「新聞情緒」：先同步開空白分頁（避免被擋彈出視窗），發券後再導向 Streamlit
  openSentiment: function () {
    var w = window.open('', '_blank');
    if (!w) {
      App.showError({ message: '請允許此網站開啟彈出視窗' });
      return Promise.resolve();
    }
    // 先在新分頁顯示載入畫面（寫入失敗不影響後面的導向）
    try {
      if (typeof Loader !== 'undefined') {
        w.document.open();
        w.document.write(Loader.pageHtml('正在前往新聞情緒分析'));
        w.document.close();
      }
    } catch (e) { /* 忽略 */ }
    return Api.issueTicket().then(function (ticket) {
      w.location.href = App.sentimentLink(APP_CONFIG.SENTIMENT_URL, ticket);
    }).catch(function (e) {
      w.close();
      App.showError(e);
    });
  },

  // 依 location.hash 切換分頁（預設 #query）
  route: function () {
    var name = (location.hash || '').replace('#', '');
    if (!App.pages[name]) name = 'query';
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].hidden = (tabs[i].id !== 'tab-' + name);
    var links = document.querySelectorAll('#nav a[data-page]');
    for (var j = 0; j < links.length; j++) {
      links[j].classList.toggle('active', links[j].getAttribute('data-page') === name);
    }
    App.current = name;
    App.showPerf(null);
    // 直接顯示頁面；頁面自己的 API 呼叫遇到 AUTH_REQUIRED 會觸發 onAuthExpired
    if (App.pages[name].onShow) App.pages[name].onShow();
  },

  // 顯示錯誤訊息於資訊列（AUTH_REQUIRED 已由 onAuthExpired 處理，不重複顯示）
  showError: function (e) {
    if (e && e.code === 'AUTH_REQUIRED') return;
    var el = document.getElementById('perf-bar');
    if (el) el.textContent = (e && e.message) || '發生未知錯誤';
  },

  init: function () {
    var form = document.getElementById('login-form');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = document.getElementById('login-error');
      err.textContent = '';
      var btn = document.getElementById('login-btn');
      btn.disabled = true;
      Api.login(form.username.value.trim(), form.password.value).then(function () {
        form.password.value = '';
        App.showApp();
      }).catch(function (e) {
        err.textContent = e.message;
      }).then(function () { btn.disabled = false; });
    });
    document.getElementById('logout-btn').addEventListener('click', function () {
      Api.logout().then(function () { App.showLogin(''); });
    });
    window.addEventListener('hashchange', function () {
      if (Api.getUser()) App.route();
    });
    document.getElementById('nav-sentiment').addEventListener('click', function (ev) {
      ev.preventDefault();
      App.openSentiment();
    });
    App.loginFromTicket(location.search, function () {
      history.replaceState(null, '', App.urlWithoutTicket(location.pathname, location.search, location.hash));
    }).then(function (used) {
      if (used || (sessionStorage.getItem('tsdb_token') && Api.getUser())) App.showApp();
      else App.showLogin('');
    }).catch(function () {
      App.showLogin('連結已失效，請重新登入');
    });
  }
};
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', App.init);
}
if (typeof module !== 'undefined') module.exports = App;
