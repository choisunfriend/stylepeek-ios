// native-geo.js (2026-12-01) — 앱(iOS·안드로이드) 안에서만 동작.
// 쇼핑몰 미용실 지도(iframe)가 navigator.geolocation 을 쓰면 iOS 가 앱을 켤 때마다
// "localhost이(가) 위치를 사용하려고 함" 창을 다시 띄움 → 지도가 앱에게 물어보고, 앱은 아이폰 기본 위치 기능(@capacitor/geolocation)으로 답함.
// 아이폰 위치 허락은 처음 한 번만 묻고 기억함(설정 > Today's Stylepeek > 위치).
//   쇼핑몰 → 앱  { type: "gyeol-geo-get", id }
//   앱 → 쇼핑몰  { type: "gyeol-geo-ack", id }  → { type: "gyeol-geo", id, lat, lng } | { type: "gyeol-geo", id, error: "denied"|"unavailable" }
// 쇼핑몰 쪽: src/lib/app-bridge.ts requestAppLocation()
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var G = (C.Plugins || {}).Geolocation;
  if (!G) return;
  var MK = 'https://tryon-marketplace-web.choisunfriend.workers.dev';

  function reply(src, msg) { try { src.postMessage(msg, MK); } catch (e) {} }

  window.addEventListener('message', function (e) {
    if (e.origin !== MK || !e.source) return;
    var d = e.data;
    if (!d || typeof d !== 'object' || d.type !== 'gyeol-geo-get' || typeof d.id !== 'string') return;
    var src = e.source, id = d.id.slice(0, 40);
    reply(src, { type: 'gyeol-geo-ack', id: id });
    G.checkPermissions().then(function (p) {
      var st = p && (p.location || p.coarseLocation);
      if (st === 'granted') return st;
      if (st === 'denied') return st;
      return G.requestPermissions({ permissions: ['location'] }).then(function (q) { return q && (q.location || q.coarseLocation); });
    }).then(function (st) {
      if (st !== 'granted') return reply(src, { type: 'gyeol-geo', id: id, error: 'denied' });
      return G.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }).then(function (pos) {
        reply(src, { type: 'gyeol-geo', id: id, lat: pos.coords.latitude, lng: pos.coords.longitude });
      });
    }).catch(function (err) {
      var m = String(err && (err.message || err) || '');
      reply(src, { type: 'gyeol-geo', id: id, error: /denied|permission/i.test(m) ? 'denied' : 'unavailable' });
    });
  });
})();
