// 與 Apps Script Web App 溝通的封裝
var Api = {
  // 載入畫面：這些動作在背景進行，不蓋出載入畫面
  SILENT_ACTIONS: ['me', 'loginSnapshot', 'issueTicket'],
  // 載入畫面上的說明文字（沒列到的動作顯示 LOADING）
  LABELS: {
    login: '登入中', redeemTicket: '正在登入', stocks: '載入股票清單', prices: '查詢行情中',
    quote: '取得報價中', positions: '載入持股中', orders: '載入委託中', placeOrder: '送出委託中',
    practiceStart: '開始新的一局', practiceStep: '揭曉下一天', benchmark: '效能測試中', practiceAdvice: 'AI 分析中'
  },
  // 呼叫 API：成功回傳 {data, meta, roundTripMs}；失敗丟 {code, message}
  // opts.silent：不顯示載入畫面；opts.immediate：立刻顯示（不等 300 ms）；opts.label：說明文字
  call: function (action, params, opts) {
    var url = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.API_URL) || '';
    if (!url) {
      return Promise.reject({ code: 'NO_API_URL', message: '尚未設定 API 網址（web/js/config.js）' });
    }
    var body = { action: action, params: params || {} };
    var token = sessionStorage.getItem('tsdb_token');
    if (token) body.token = token;
    var t0 = Date.now();
    var tracked = !(opts && opts.silent) && Api.SILENT_ACTIONS.indexOf(action) < 0 && typeof Loader !== 'undefined';
    if (tracked) Loader.begin((opts && opts.label) || Api.LABELS[action], opts);
    var request;
    // text/plain 可避免 CORS preflight；不送 cookie
    try {
      request = fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      });
    } catch (e) {
      request = Promise.reject(e);
    }
    return request.then(function (res) {
      return res.json();
    }).catch(function () {
      throw { code: 'NETWORK', message: '無法連線到伺服器，請檢查網路' };
    }).then(function (json) {
      var roundTripMs = Date.now() - t0;
      if (json && json.ok) return { data: json.data, meta: json.meta, roundTripMs: roundTripMs };
      var err = (json && json.error) || { code: 'SERVER_ERROR', message: '伺服器發生錯誤' };
      if (err.code === 'AUTH_REQUIRED' && typeof App !== 'undefined' && App.onAuthExpired) App.onAuthExpired();
      throw { code: err.code, message: err.message };
    }).then(function (r) {
      if (tracked) Loader.end();
      return r;
    }, function (e) {
      if (tracked) Loader.end();
      throw e;
    });
  },
  login: function (username, password) {
    return Api.call('login', { username: username, password: password }).then(function (r) {
      sessionStorage.setItem('tsdb_token', r.data.token);
      sessionStorage.setItem('tsdb_user', JSON.stringify(r.data.user));
      return r.data;
    });
  },
  // 單一登入：發一張短效、單次的通行券（給 Streamlit 換登入用）
  issueTicket: function () {
    return Api.call('issueTicket').then(function (r) { return r.data.ticket; });
  },
  // 用通行券換全新的 token；成功時存入 sessionStorage，與 login 相同
  redeemTicket: function (ticket) {
    return Api.call('redeemTicket', { ticket: ticket }, { immediate: true }).then(function (r) {
      sessionStorage.setItem('tsdb_token', r.data.token);
      sessionStorage.setItem('tsdb_user', JSON.stringify(r.data.user));
      return r.data;
    });
  },
  logout: function () {
    return Api.call('logout').catch(function () {}).then(function () {
      sessionStorage.removeItem('tsdb_token');
      sessionStorage.removeItem('tsdb_user');
    });
  },
  getUser: function () {
    try { return JSON.parse(sessionStorage.getItem('tsdb_user')); } catch (e) { return null; }
  }
};
if (typeof module !== 'undefined') module.exports = Api;
