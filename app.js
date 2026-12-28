(function () {
'use strict';
// 妹妹用的清單 app：資料來自 data/items.json（後台更新），勾選記錄只存在這支手機
var DATA_KEY = 'daigou-data', MARK_KEY = 'daigou-marks';
var data = read(DATA_KEY) || null;
var marks = read(MARK_KEY) || {};
var ui = {filter: 'all', store: '', offline: false, loading: !data};

function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
function num(n) { return Math.round(n).toLocaleString('en-US'); }
function twdOf(it) { return (it.twd !== '' && it.twd != null) ? Number(it.twd) : Math.round(Number(it.jpy || 0) * Rate.current(data).rate); }
// 日文名稱有自己的欄位；之前自動填寫時是放在備註的「日文品名：」那一行，這裡一起支援
var JA_LINE = /^日文品名：(.*)(?:\n|$)/m;
function jaOf(it) { var m = !it.ja && JA_LINE.exec(it.note || ''); return it.ja || (m ? m[1].trim() : ''); }
function noteOf(it) { return String(it.note || '').replace(JA_LINE, '').trim(); }
function coupons() { return data.coupons || []; }
// 「松本清」的優惠券，也適用「松本清 中日大樓店」
function couponsFor(name) { return coupons().filter(function (c) { return c.store && name && (name.indexOf(c.store) >= 0 || c.store.indexOf(name) >= 0); }); }
function storeInfo(name) { return (data.stores && data.stores[name]) || {}; }
function mapLink(name) { var s = storeInfo(name); return s.map || (s.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.address) : ''); }
function mark(id) { return marks[id] || {}; }
function status(id) { return mark(id).status || ''; }
function setMark(id, patch) { marks[id] = Object.assign({}, mark(id), patch); write(MARK_KEY, marks); render(); }
function fmtTime(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
}
// 在 GitHub Pages 上時，直接向 GitHub 讀最新清單與圖片，不用等網站重新部署（約 1～5 分鐘）
var REPO = (function () {
  var m = location.hostname.match(/^([^.]+)\.github\.io$/i), seg = location.pathname.split('/').filter(Boolean)[0];
  return m && seg && !/\./.test(seg) ? m[1] + '/' + seg : null;
})();
function imgUrl(p) { return REPO && p && p.indexOf('data/img/') === 0 ? 'https://raw.githubusercontent.com/' + REPO + '/main/' + p : p; }
function fetchData() {
  var pages = function () {
    return fetch('data/items.json?t=' + Date.now(), {cache: 'no-store'}).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  };
  if (!REPO) return pages();
  return fetch('https://api.github.com/repos/' + REPO + '/contents/data/items.json?ref=main', {cache: 'no-store', headers: {'Accept': 'application/vnd.github.raw+json'}})
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .catch(pages);
}
function stores() { var o = []; data.items.forEach(function (it) { if (it.store && o.indexOf(it.store) < 0) o.push(it.store); }); return o; }

var $app = document.getElementById('app');

function render() {
  if (!data) {
    $app.innerHTML = '<div class="wrap"><div class="empty">' + (ui.loading ? '正在下載清單⋯⋯' : '第一次開啟需要網路，請連上網路後重新開啟。') + '</div></div>' + overlays();
    return;
  }
  document.title = data.title || '代購清單';
  var items = data.items;
  var done = items.filter(function (i) { return status(i.id) === 'done'; });
  var pct = items.length ? Math.round(done.length / items.length * 100) : 0;
  var totJ = 0, totT = 0, doneJ = 0, doneT = 0;
  items.forEach(function (i) {
    var q = Number(i.qty || 1), j = Number(i.jpy || 0) * q, t = twdOf(i) * q;
    totJ += j; totT += t;
    if (status(i.id) === 'done') { doneJ += j; doneT += t; }
  });
  var st = stores();
  if (ui.store && st.indexOf(ui.store) < 0) ui.store = '';
  var shown = items.filter(function (i) {
    var s = status(i.id);
    if (ui.filter === 'todo' && s) return false;
    if (ui.filter === 'done' && s !== 'done') return false;
    if (ui.filter === 'oos' && s !== 'oos') return false;
    if (ui.store && i.store !== ui.store) return false;
    return true;
  });
  var oosN = items.filter(function (i) { return status(i.id) === 'oos'; }).length;

  var C = 2 * Math.PI * 36, off = C * (1 - pct / 100);
  var h = '<header class="wrap">';
  h += '<div class="top"><div><p class="eyebrow">JAPAN SHOPPING LIST</p><h1>' + esc(data.title) + '</h1></div><button class="iconbtn" data-act="menu" aria-label="選單">' + icon('menu') + '</button></div>';
  h += '<div class="summary"><div class="ring"><svg viewBox="0 0 84 84"><circle class="track" cx="42" cy="42" r="36"/><circle class="val" cx="42" cy="42" r="36" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg><div><b>' + done.length + '</b><small>/ ' + items.length + ' 項</small></div></div>';
  h += '<div class="sumtext"><small>已經花了</small><span class="big">¥' + num(doneJ) + '</span><span class="sub">約 NT$' + num(doneT) + '<br>總預算 ¥' + num(totJ) + '・NT$' + num(totT) + '</span></div></div>';
  h += '<p class="updated">' + Rate.label(data) + (data.updatedAt ? '<br>清單更新於 ' + fmtTime(data.updatedAt) : '') + '</p>';
  if (coupons().length) h += '<button class="couponbar" data-act="coupons">' + icon('ticket') + '<div>優惠券<small>結帳時點開給店員看</small></div><b>' + coupons().length + ' 張</b></button>';
  h += '</header><div class="wrap">';
  if (ui.offline) h += '<div class="offline">目前離線，顯示上次下載的清單，勾選照常記錄</div>';
  h += '<div class="filters"><div class="seg">';
  [['all', '全部'], ['todo', '待買'], ['done', '買到了'], ['oos', '沒買到' + (oosN ? '<i>' + oosN + '</i>' : '')]].forEach(function (f) {
    h += '<button data-act="filter" data-v="' + f[0] + '" class="' + (ui.filter === f[0] ? 'on' : '') + '">' + f[1] + '</button>';
  });
  h += '</div>';
  if (st.length > 1) {
    h += '<div class="chips"><button class="chip ' + (!ui.store ? 'on' : '') + '" data-act="store" data-v="">全部地點</button>';
    st.forEach(function (s) { h += '<button class="chip ' + (ui.store === s ? 'on' : '') + '" data-act="store" data-v="' + esc(s) + '">' + esc(s) + '</button>'; });
    h += '</div>';
  }
  h += '</div><div class="list">';
  if (!shown.length) h += '<div class="empty">' + (items.length ? '這個分類沒有商品' : '清單還是空的') + '</div>';
  shown.forEach(function (it) {
    var s = status(it.id), m = mark(it.id);
    h += '<div class="card' + (s === 'done' ? ' done' : s === 'oos' ? ' oos' : '') + '" data-id="' + esc(it.id) + '">';
    h += it.img ? '<button class="thumb" data-act="zoom" style="background-image:url(\'' + esc(imgUrl(it.img)) + '\')" aria-label="放大圖片"></button>' : '<div class="noimg">' + icon('image', 1.6) + '</div>';
    h += '<div class="info"><div class="meta">';
    if (s === 'done') h += '<span class="badge">' + icon('check', 3) + '買到了</span>';
    if (s === 'oos') h += '<span class="badge oos">沒買到</span>';
    if (it.store) { var si = storeInfo(it.store), has = si.map || si.address || si.hours; h += '<button class="store" data-act="storeinfo" data-v="' + esc(it.store) + '">' + icon('pin') + esc(it.store) + (has ? '<span class="more">' + icon('map') + '</span>' : '') + '</button>'; }
    h += '</div><p class="name">' + esc(it.name) + '</p>';
    if (jaOf(it)) h += '<p class="ja" lang="ja">' + esc(jaOf(it)) + '</p>';
    h += '<div class="price"><b>¥' + num(it.jpy || 0) + '</b><span>NT$' + num(twdOf(it)) + '</span><span class="qty">× ' + esc(it.qty || 1) + '</span></div>';
    if (noteOf(it)) h += '<div class="note">' + esc(noteOf(it)) + '</div>';
    if (m.report) h += '<div class="report">' + esc(m.report) + '</div>';
    h += '<div class="actions"><button class="pill' + (s === 'oos' ? ' on' : '') + '" data-act="oos">' + (s === 'oos' ? icon('undo') + '取消缺貨' : icon('slash') + '缺貨') + '</button>';
    h += '<button class="pill" data-act="report">' + icon('chat') + (m.report ? '改回報' : '回報') + '</button></div>';
    h += '</div><button class="check" data-act="toggle" aria-label="買到了"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>';
    h += '</div>';
  });
  h += '</div></div>' + overlays();
  $app.innerHTML = h;
}
function overlays() {
  return '<div class="mask" id="mask" data-act="close"></div><div class="sheet" id="sheet"><div class="inner" id="sheetIn"></div></div>' +
    '<div class="lightbox" id="lb" data-act="close"><img id="lbimg" alt=""></div><div class="toast" id="toast"></div>';
}
function openSheet(html) {
  document.getElementById('sheetIn').innerHTML = html;
  document.getElementById('mask').classList.add('show');
  document.getElementById('sheet').classList.add('show');
}
// 圖片是從面板裡點開的，關掉圖片時要留在原本的面板
function closeTop() { var lb = document.getElementById('lb'); if (lb.classList.contains('show')) lb.classList.remove('show'); else closeSheet(); }
function showImage(src) { document.getElementById('lbimg').src = src; document.getElementById('lb').classList.add('show'); }
function closeSheet() { ['mask', 'sheet', 'lb'].forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.remove('show'); }); }
var tt;
function toast(msg) {
  var t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show'); clearTimeout(tt);
  tt = setTimeout(function () { t.classList.remove('show'); }, 2200);
}
function find(id) { for (var i = 0; i < data.items.length; i++) if (data.items[i].id === id) return data.items[i]; }

function shareText() {
  var L = ['【' + data.title + '】購買結果'], g = {done: [], oos: [], todo: []};
  data.items.forEach(function (i) { g[status(i.id) || 'todo'].push(i); });
  var line = function (i) { var r = mark(i.id).report; return '・' + i.name + ' ×' + (i.qty || 1) + (r ? '（' + r + '）' : ''); };
  if (g.done.length) { L.push('', '✅ 買到了 ' + g.done.length + ' 項'); g.done.forEach(function (i) { L.push(line(i)); }); }
  if (g.oos.length) { L.push('', '⚠️ 沒買到 ' + g.oos.length + ' 項'); g.oos.forEach(function (i) { L.push(line(i)); }); }
  if (g.todo.length) { L.push('', '⬜ 還沒買 ' + g.todo.length + ' 項'); g.todo.forEach(function (i) { L.push(line(i)); }); }
  return L.join('\n');
}
function shareResult() {
  var text = shareText();
  if (navigator.share) { navigator.share({text: text}).catch(function () {}); return; }
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(function () { toast('已複製，可以貼到 LINE'); }, fallback);
  } else fallback();
  function fallback() {
    openSheet('<h2>購買結果<button data-act="close" aria-label="關閉">✕</button></h2><p class="hint">長按下方文字全選後複製</p><div class="field"><textarea style="min-height:260px" readonly>' + esc(text) + '</textarea></div>');
  }
}
function couponGrid(list) {
  return '<div class="coupons">' + list.map(function (c) {
    return '<button class="coupon" data-act="coupon" data-v="' + esc(c.id) + '"><img src="' + esc(imgUrl(c.img)) + '" alt=""><b>' + esc(c.name || '優惠券') + '</b>' +
      (c.store ? '<em>' + icon('pin') + esc(c.store) + '</em>' : '') + (c.note ? '<small>' + esc(c.note) + '</small>' : '') + '</button>';
  }).join('') + '</div>';
}
function couponsHtml() {
  return '<h2>' + icon('ticket') + '優惠券<button data-act="close" aria-label="關閉">✕</button></h2><p class="hint">點一下放大，給店員看或掃條碼。沒網路也能開。</p>' + couponGrid(coupons());
}
function storeHtml(name) {
  var s = storeInfo(name), link = mapLink(name), list = data.items.filter(function (i) { return i.store === name; });
  var h = '<h2>' + icon('pin') + esc(name) + '<button data-act="close" aria-label="關閉">✕</button></h2><div class="storecard">';
  if (s.hours) h += '<div class="srow">' + icon('clock') + '<div><small>營業時間</small>' + esc(s.hours) + '</div></div>';
  if (s.address) h += '<div class="srow">' + icon('map') + '<div><small>地址</small>' + esc(s.address) + '</div></div>';
  if (!s.hours && !s.address) h += '<p class="hint" style="margin:0">姊姊還沒填這個地點的地址和營業時間。</p>';
  h += '</div>';
  if (link) h += '<a class="primary maplink" href="' + esc(link) + '" target="_blank" rel="noopener">' + icon('nav') + '在 Google 地圖開啟</a>';
  var cs = couponsFor(name);
  if (cs.length) h += '<p class="hint" style="margin:18px 0 8px">這裡可以用的優惠券</p>' + couponGrid(cs);
  h += '<p class="hint" style="margin:18px 0 8px">在這裡要買的東西（' + list.filter(function (i) { return status(i.id) === 'done'; }).length + ' / ' + list.length + '）</p><div class="menu">';
  list.forEach(function (i) { var st = status(i.id); h += '<div class="sitem' + (st ? ' ' + st : '') + '"><span>' + (st === 'done' ? icon('check', 3) : st === 'oos' ? icon('slash') : '') + '</span>' + esc(i.name) + '<em>× ' + esc(i.qty || 1) + '</em></div>'; });
  return h + '</div>';
}
function menuHtml() {
  var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return '<h2>選單<button data-act="close" aria-label="關閉">✕</button></h2><div class="menu">' +
    '<button data-act="share"><span>' + icon('share') + '</span><div>回報購買結果<small>整理成文字，傳到 LINE 給姊姊</small></div></button>' +
    '<button data-act="refresh"><span>' + icon('refresh') + '</span><div>重新抓取清單<small>有網路時取得最新內容</small></div></button>' +
    (standalone ? '' : '<button data-act="install"><span>' + icon('phone') + '</span><div>加到主畫面<small>變成 app，沒網路也能開</small></div></button>') +
    '<button data-act="resetchecks"><span>' + icon('reset') + '</span><div>清除所有勾選<small>商品保留，勾選與回報歸零</small></div></button>' +
    '</div>';
}
var installEvt = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
function installHelp() {
  if (installEvt) { installEvt.prompt(); installEvt = null; closeSheet(); return; }
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  openSheet('<h2>加到主畫面<button data-act="close" aria-label="關閉">✕</button></h2>' + (ios
    ? '<ol class="steps"><li>用 <b>Safari</b> 開這個網址（LINE 裡請點右下「⋯」→「用 Safari 開啟」）</li><li>按下方的分享按鈕 <b>⬆︎</b></li><li>往下找「<b>加入主畫面</b>」→ 新增</li><li>之後從主畫面的「代購清單」圖示打開</li></ol>'
    : '<ol class="steps"><li>用 <b>Chrome</b> 開這個網址</li><li>按右上角 <b>⋮</b></li><li>選「<b>加到主畫面</b>」或「安裝應用程式」</li><li>之後從主畫面的「代購清單」圖示打開</li></ol>') +
    '<p class="hint">加好後先開一次讓它下載清單，之後在日本沒網路也能看、能勾選。</p>');
}

$app.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]'); if (!b) return;
  var act = b.dataset.act, card = b.closest('.card'), id = card && card.dataset.id;
  switch (act) {
    case 'toggle': setMark(id, {status: status(id) === 'done' ? '' : 'done'}); break;
    case 'oos': setMark(id, {status: status(id) === 'oos' ? '' : 'oos'}); break;
    case 'report':
      openSheet('<h2>回報：' + esc(find(id).name) + '<button data-act="close" aria-label="關閉">✕</button></h2><p class="hint">例如實際價格、買了幾個、換成別款⋯⋯</p><form id="rf" data-id="' + esc(id) + '"><div class="field"><textarea name="report" placeholder="寫點什麼給姊姊">' + esc(mark(id).report || '') + '</textarea></div><button class="primary" type="submit">儲存回報</button></form>');
      break;
    case 'filter': ui.filter = b.dataset.v; render(); break;
    case 'store': ui.store = b.dataset.v; render(); break;
    case 'storeinfo': openSheet(storeHtml(b.dataset.v)); break;
    case 'zoom': showImage(imgUrl(find(id).img)); break;
    case 'coupons': openSheet(couponsHtml()); break;
    case 'coupon': showImage(imgUrl(coupons().filter(function (c) { return c.id === b.dataset.v; })[0].img)); break;
    case 'close': closeTop(); break;
    case 'menu': openSheet(menuHtml()); break;
    case 'share': closeSheet(); shareResult(); break;
    case 'refresh': closeSheet(); sync(true); break;
    case 'install': installHelp(); break;
    case 'resetchecks':
      if (b.dataset.sure) { marks = {}; write(MARK_KEY, marks); closeSheet(); render(); toast('已清除勾選'); }
      else { b.dataset.sure = '1'; b.querySelector('small').textContent = '確定嗎？再按一次清除'; }
      break;
  }
});
$app.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = e.target;
  if (f.id === 'rf') { closeSheet(); setMark(f.dataset.id, {report: new FormData(f).get('report').trim()}); }
});

// 下載最新清單；失敗就用上次存的
var lastSync = 0;
function sync(manual) {
  lastSync = Date.now();
  return fetchData().then(function (d) {
    // 備援來源可能比較舊，不要用舊清單蓋掉新的
    if (data && d.updatedAt && data.updatedAt && d.updatedAt < data.updatedAt) d = data;
    var changed = !data || d.updatedAt !== data.updatedAt;
    data = d; ui.offline = false; ui.loading = false;
    write(DATA_KEY, data);
    render();
    if (changed && manual !== 'first') toast('清單已更新');
    else if (manual === true) toast('已經是最新的清單');
    precacheImages();
  }).catch(function () {
    ui.offline = true; ui.loading = false; render();
    if (manual === true) toast('目前沒有網路，先用上次的清單');
  });
}
// 自動搜尋選到的圖片在別的網站，只能用 no-cors 抓（內容讀不到，但可以存起來顯示）
function save(c, u) {
  if (/\/data\/img\//.test(u)) return c.add(u).catch(function () {});
  return fetch(u, {mode: 'no-cors'}).then(function (r) { return c.put(u, r); }).catch(function () {});
}
// 有網路時把所有商品圖片和優惠券先存起來，離線才看得到
function precacheImages() {
  if (!('caches' in window) || !data) return;
  caches.open('daigou-img').then(function (c) {
    data.items.concat(coupons()).forEach(function (it) {
      if (!it.img) return;
      var u = imgUrl(it.img);
      c.match(u).then(function (hit) { if (!hit) save(c, u); });
    });
  });
}

function updateRate() { if (data) Rate.refresh(data).then(function (changed) { if (changed) render(); }); }
render();
sync(data ? false : 'first').then(updateRate);
// 回到 app 時更新（30 秒內不重複抓，避免太頻繁）
document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastSync > 30000) sync(false).then(updateRate); });
window.addEventListener('online', function () { sync(false).then(updateRate); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
