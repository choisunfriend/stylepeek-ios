// native-auth.js — 앱(iOS·안드로이드) 안에서만 동작.
// (2026-12-03) 10분 동안 앱을 안 쓰면 쇼핑몰·미용실 지도 로그인 해제(아래 IDLE_MS)
// (2026-11-30) 안드로이드: 네이티브 애플 로그인이 없음 → 애플도 구글·카카오처럼 브라우저 창(서버 경유)으로 쇼핑몰·미용실 지도(iframe)의 로그인을 앱이 대신 처리
// (2026-11-28) 쇼핑몰은 iframe 이라 애플 로그인 창을 직접 띄울 수 없음 → 앱이 네이티브 애플 로그인
//   쇼핑몰 → 앱  { type: "gyeol-auth-get" }              지금 토큰 주세요
//   쇼핑몰 → 앱  { type: "gyeol-login", provider: "apple"|"google"|"kakao" } 로그인 버튼
//   구글·카카오: 사파리 창(Browser)으로 서버 로그인 → com.ylcompany.stylepeek://oauth?ticket= 로 돌아옴 → 티켓+verifier 로 토큰 받음
//   쇼핑몰 → 앱  { type: "gyeol-logout" }                로그아웃·탈퇴 → 토큰 버림
//   앱 → 쇼핑몰  { type: "gyeol-auth", token | null }  ·  { type: "gyeol-login-error", error }
// 토큰은 앱 저장소(Preferences = UserDefaults)에 보관. 서버: 쇼핑몰의 /api/customer/login
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins || {};
  var MK = 'https://tryon-marketplace-web.choisunfriend.workers.dev';
  var KEY = 'gyeol_customer_token';
  var TOKEN_RE = /^gy_[0-9a-f]{64}$/;
  var PLATFORM = (C.getPlatform && C.getPlatform()) || 'ios';   // 'ios' | 'android'

  function getToken() {
    if (P.Preferences) return P.Preferences.get({ key: KEY }).then(function (r) { return r && TOKEN_RE.test(r.value || '') ? r.value : null; });
    try { var v = localStorage.getItem(KEY); return Promise.resolve(TOKEN_RE.test(v || '') ? v : null); } catch (e) { return Promise.resolve(null); }
  }
  function setToken(t) {
    if (P.Preferences) return t ? P.Preferences.set({ key: KEY, value: t }) : P.Preferences.remove({ key: KEY });
    try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch (e) {}
    return Promise.resolve();
  }
  function reply(src, msg) { try { src.postMessage(msg, MK); } catch (e) {} }

  // (2026-12-03) 10분 동안 앱을 안 쓰면 쇼핑몰·미용실 지도(iframe) 로그인 해제
  //   앱을 켜 둔 채 10분(30초마다 확인) · 백그라운드/앱 종료 뒤 10분 지나 다시 열 때 모두 해당
  //   토큰을 지우고 iframe 에 「토큰 없음」을 알린 뒤 다시 불러옴 → 다시 열리면 gyeol-auth-get 에 null
  //   쇼핑몰 안 터치는 앱에서 보이지 않음 → iframe 으로 포커스가 들어갈 때·쇼핑몰이 보내는 메시지(gyeol-activity 포함)를 사용으로 셈
  var IDLE_MS = 10 * 60 * 1000, KEY_SEEN = 'gyeol_last_active', lastActive = Date.now(), savedAt = 0;
  function pget(k) { return P.Preferences ? P.Preferences.get({ key: k }).then(function (r) { return (r && r.value) || null; }) : Promise.resolve(null); }
  function pset(k, v) { return P.Preferences ? (v ? P.Preferences.set({ key: k, value: v }) : P.Preferences.remove({ key: k })) : Promise.resolve(); }
  function touch(force) {
    var n = Date.now(); lastActive = n;
    if (force || n - savedAt > 60000) { savedAt = n; pset(KEY_SEEN, String(n)); }
  }
  function logoutFrames() {
    var fs = document.getElementsByTagName('iframe');
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (String(f.src).indexOf(MK) !== 0) continue;
      try { f.contentWindow.postMessage({ type: 'gyeol-auth', token: null }, MK); } catch (e) {}
      try { f.src = f.src; } catch (e) {}
    }
  }
  function idleLogout() {
    return getToken().then(function (t) {
      if (!t) return;
      return setToken(null).then(function () {
        logoutFrames();
        var ko = lang() === 'ko', el = document.createElement('div');
        el.textContent = ko ? '10분 동안 사용하지 않아 쇼핑몰 로그인이 해제되었어요.' : 'Signed out of the shop after 10 minutes of inactivity.';
        el.style.cssText = 'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 80px);transform:translateX(-50%);z-index:2147483000;max-width:86%;padding:10px 14px;border-radius:10px;background:rgba(30,25,21,.92);color:#fff;font:13px/1.4 system-ui,sans-serif';
        (document.body || document.documentElement).appendChild(el);
        setTimeout(function () { el.remove(); }, 4000);
      });
    });
  }
  function checkIdle() {
    return pget(KEY_SEEN).then(function (seen) {
      var t = Math.max(Number(seen || 0), lastActive);
      if (Date.now() - t > IDLE_MS) return idleLogout();
    });
  }
  // 시작할 때: 마지막 사용이 10분 넘었으면 쇼핑몰이 토큰을 묻기 전에 먼저 지움
  var ready = pget(KEY_SEEN).then(function (seen) {
    var t = Number(seen || 0);
    if (t && Date.now() - t > IDLE_MS) return setToken(null);
  }).catch(function () {}).then(function () { touch(true); });
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) { document.addEventListener(ev, function () { touch(); }, { capture: true, passive: true }); });
  window.addEventListener('blur', function () { if (document.activeElement && document.activeElement.tagName === 'IFRAME') touch(); });
  setInterval(checkIdle, 30000);
  if (P.App) P.App.addListener('appStateChange', function (st) {
    if (!st.isActive) { touch(true); return; }
    checkIdle().then(function () { touch(true); });
  });

  function randomHex(n) {
    var a = new Uint8Array(n); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function sha256Hex(s) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  function lang() { return (document.documentElement.lang || navigator.language || 'en').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en'; }

  // (2026-11-30) mode: 'login'(가입 안 됐으면 서버가 not_registered) | 'signup' — 쇼핑몰 로그인 창이 보냄
  function loginApple(src, mode) {
    if (!P.SignInWithApple) return reply(src, { type: 'gyeol-login-error', error: 'unsupported' });
    var raw = randomHex(16);
    sha256Hex(raw).then(function (hashed) {
      // 애플에는 해시를, 서버에는 원래 값을 보냄(서버가 둘 다 받아 줌)
      return P.SignInWithApple.authorize({ clientId: 'com.ylcompany.stylepeek', redirectURI: MK, scopes: 'email name', nonce: hashed });
    }).then(function (res) {
      var r = (res && res.response) || {};
      if (!r.identityToken) throw new Error('no token');
      var name = [r.givenName, r.familyName].filter(Boolean).join(' ');
      return getToken().then(function (old) {
        var h = { 'Content-Type': 'application/json', 'X-Gyeol-Lang': lang() };
        if (old) h.Authorization = 'Bearer ' + old;
        return fetch(MK + '/api/customer/login', {
          method: 'POST', headers: h,
          body: JSON.stringify({ provider: 'apple', idToken: r.identityToken, nonce: raw, name: name || undefined, platform: PLATFORM, mode: mode })
        });
      });
    }).then(function (resp) {
      return resp.json().then(function (d) {
        if (!resp.ok || !d.success || !TOKEN_RE.test(d.token || '')) throw new Error(d.error || ('HTTP ' + resp.status));
        return setToken(d.token).then(function () { reply(src, { type: 'gyeol-auth', token: d.token }); });
      });
    }).catch(function (e) {
      var m = String(e && (e.message || e) || 'error');
      // 사용자가 창을 닫으면 애플이 1001(canceled) 오류를 줌
      reply(src, { type: 'gyeol-login-error', error: /1001|cancel/i.test(m) ? 'cancelled' : m.slice(0, 200) });
    });
  }

  // (2026-11-28) 구글·카카오 — 서버 경유(설명: 쇼핑몰 src/lib/oauth-web.ts)
  var pending = null; // { src, verifier, timer }
  function b64u(buf) {
    return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function failWeb(err) {
    if (!pending) return;
    var p = pending; pending = null; clearTimeout(p.timer);
    reply(p.src, { type: 'gyeol-login-error', error: err });
  }
  function loginWeb(src, provider, mode) {
    if (!P.Browser || !P.App) return reply(src, { type: 'gyeol-login-error', error: 'unsupported' });
    if (pending) failWeb('cancelled');
    var a = new Uint8Array(32); crypto.getRandomValues(a);
    var verifier = b64u(a);
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (h) {
      // 10분 안에 안 돌아오면 포기
      pending = { src: src, verifier: verifier, mode: mode, timer: setTimeout(function () { failWeb('cancelled'); }, 600000) };
      return P.Browser.open({ url: MK + '/api/customer/oauth/' + provider + '/start?chal=' + b64u(h) + '&lang=' + lang(), presentationStyle: 'popover' });
    }).catch(function () { failWeb('unsupported'); });
  }
  function onAppUrl(ev) {
    var url = (ev && ev.url) || '';
    if (url.indexOf('com.ylcompany.stylepeek://oauth') !== 0 || !pending) return;
    // (2026-12-01) 돌아온 뒤 우리가 사파리 창을 닫으면 browserFinished 가 와서 0.8초 뒤 'cancelled' 로 끝내 버렸음
    //   → 서버 마무리(/oauth/finish)가 0.8초보다 오래 걸리면 "로그인 실패"가 뜨고, 그 뒤 성공해도 창이 안 닫히던 원인
    //   마무리 중(finishing)에는 browserFinished 를 무시
    pending.finishing = true;
    try { P.Browser.close(); } catch (e) {}
    var q = new URL(url.replace('com.ylcompany.stylepeek://', 'https://x/')).searchParams;
    if (!q.get('ticket')) return failWeb(q.get('error') || 'failed');
    var p = pending;
    getToken().then(function (old) {
      var h = { 'Content-Type': 'application/json', 'X-Gyeol-Lang': lang() };
      if (old) h.Authorization = 'Bearer ' + old;
      return fetch(MK + '/api/customer/oauth/finish', { method: 'POST', headers: h, body: JSON.stringify({ ticket: q.get('ticket'), verifier: p.verifier, platform: PLATFORM, mode: p.mode }) });
    }).then(function (resp) {
      return resp.json().then(function (d) {
        if (!resp.ok || !d.success || !TOKEN_RE.test(d.token || '')) throw new Error(d.error || ('HTTP ' + resp.status));
        return setToken(d.token).then(function () {
          // 성공이면 무조건 알림(예전엔 중간에 pending 이 지워졌으면 알리지 않아 로그인 창이 그대로 남았음)
          if (pending === p) { pending = null; clearTimeout(p.timer); }
          reply(p.src, { type: 'gyeol-auth', token: d.token });
        });
      });
    }).catch(function (e) {
      var m = String(e && (e.message || e)).slice(0, 200);
      if (pending === p) failWeb(m); else reply(p.src, { type: 'gyeol-login-error', error: m });
    });
  }
  if (P.App) P.App.addListener('appUrlOpen', onAppUrl);
  // 사용자가 사파리 창을 그냥 닫으면
  if (P.Browser) P.Browser.addListener('browserFinished', function () {
    setTimeout(function () { if (pending && !pending.finishing) failWeb('cancelled'); }, 800);
  });

  window.addEventListener('message', function (e) {
    if (e.origin !== MK || !e.source) return;
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    touch();   // 쇼핑몰에서 온 메시지 = 사용 중
    if (d.type === 'gyeol-activity') return;
    if (d.type === 'gyeol-auth-get') {
      ready.then(getToken).then(function (t) { reply(e.source, { type: 'gyeol-auth', token: t }); });
    } else if (d.type === 'gyeol-login') {
      var mode = d.mode === 'login' || d.mode === 'signup' ? d.mode : undefined;
      if (d.provider === 'apple' && PLATFORM === 'ios' && P.SignInWithApple) loginApple(e.source, mode);
      else if (d.provider === 'apple' || d.provider === 'google' || d.provider === 'kakao') loginWeb(e.source, d.provider, mode);
      else reply(e.source, { type: 'gyeol-login-error', error: 'unsupported' });
    } else if (d.type === 'gyeol-logout') {
      setToken(null);
    }
  });
})();
