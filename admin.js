(function () {
'use strict';
// 後台：讀寫 GitHub 上的 data/items.json 與 data/img/，存檔後妹妹的 app 下次開啟或回到畫面時就會抓到
var CFG_KEY = 'daigou-admin';
var cfg = read(CFG_KEY) || guessRepo();
var data = null, sha = null, busy = 0, previews = {}, pending = [], stale = false;
var $app = document.getElementById('app');

function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
function num(n) { return Math.round(n).toLocaleString('en-US'); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function guessRepo() {
  var m = location.hostname.match(/^([^.]+)\.github\.io$/i), seg = location.pathname.split('/').filter(Boolean)[0];
  return {owner: m ? m[1] : '', repo: m && seg && !/\.html$/.test(seg) ? seg : '', branch: 'main', token: ''};
}
function appUrl() { return location.href.replace(/admin\.html.*$/, ''); }
function twdOf(it) { return (it.twd !== '' && it.twd != null) ? Number(it.twd) : Math.round(Number(it.jpy || 0) * Rate.current(data).rate); }
// 日文名稱有自己的欄位；之前自動填寫時是放在備註的「日文品名：」那一行，這裡一起支援
var JA_LINE = /^日文品名：(.*)(?:\n|$)/m;
function jaOf(it) { var m = !it.ja && JA_LINE.exec(it.note || ''); return it.ja || (m ? m[1].trim() : ''); }
function noteOf(it) { return String(it.note || '').replace(JA_LINE, '').trim(); }
function coupons() { return data.coupons || []; }
function findCoupon(id) { return coupons().filter(function (c) { return c.id === id; })[0]; }
function storeInfo(name) { return (data.stores && data.stores[name]) || {}; }
function imgSrc(it) {
  if (previews[it.img]) return previews[it.img];
  return it.img && it.img.indexOf('data/img/') === 0 && cfg.owner ? 'https://raw.githubusercontent.com/' + cfg.owner + '/' + cfg.repo + '/' + cfg.branch + '/' + it.img : it.img;
}
function stores() { var o = []; data.items.forEach(function (it) { if (it.store && o.indexOf(it.store) < 0) o.push(it.store); }); return o; }
function find(id) { for (var i = 0; i < data.items.length; i++) if (data.items[i].id === id) return data.items[i]; }

// ---- GitHub API ----
function api(path, opts) {
  opts = opts || {};
  return fetch('https://api.github.com/repos/' + cfg.owner + '/' + cfg.repo + '/contents/' + path + (opts.method ? '' : '?ref=' + cfg.branch + '&t=' + Date.now()), {
    method: opts.method || 'GET',
    headers: {'Authorization': 'Bearer ' + cfg.token, 'Accept': 'application/vnd.github+json'},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store'
  }).then(function (r) {
    if (r.status === 404 && !opts.method) return null;
    if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { var e = new Error(j.message || ('HTTP ' + r.status)); e.status = r.status; throw e; });
    return r.json();
  });
}
function b64(str) { return btoa(unescape(encodeURIComponent(str))); }
function unb64(s) { return decodeURIComponent(escape(atob(s.replace(/\s/g, '')))); }

function fetchData() {
  return api('data/items.json').then(function (f) {
    return f ? {sha: f.sha, data: JSON.parse(unb64(f.content))} : {sha: null, data: {title: '日本代購清單', rate: 0.21, updatedAt: '', items: []}};
  });
}
function load() { return fetchData().then(function (r) { sha = r.sha; data = r.data; }); }
// 每次修改都會成為一次「發布」：寫回 items.json。
// change 是「怎麼改」的函式：家人剛好同時存檔時，會抓最新的清單、把還沒存的修改重做一次再存，不會蓋掉對方的內容
var queue = Promise.resolve();
function publish(msg, change) {
  change(data);
  pending.push(change);
  setBusy(1);
  function put() {
    data.updatedAt = new Date().toISOString();
    return api('data/items.json', {method: 'PUT', body: {message: msg, content: b64(JSON.stringify(data, null, 2) + '\n'), sha: sha || undefined, branch: cfg.branch}});
  }
  function reload() { return load().then(function () { pending.forEach(function (c) { c(data); }); refreshView(); }); }
  function attempt(left) {
    return put().catch(function (e) {
      if (e.status !== 409 || !left) throw e;
      return reload().then(function () { return attempt(left - 1); });
    });
  }
  function done() { pending.splice(pending.indexOf(change), 1); setBusy(-1); }
  var job = queue.then(function () { return attempt(3); }).then(function (r) {
    sha = r.content.sha; done(); toast('已發布，妹妹打開 app 就會看到'); return true;
  }, function (e) {
    done(); fail(e);
    return reload().catch(function () {}).then(function () { return false; });
  });
  queue = job;
  return job;
}
function uploadImage(dataUrl, id) {
  var path = 'data/img/' + id + '-' + Date.now().toString(36) + '.jpg';
  setBusy(1);
  return api(path, {method: 'PUT', body: {message: '上傳圖片', content: dataUrl.split(',')[1], branch: cfg.branch}})
    .then(function () { setBusy(-1); previews[path] = dataUrl; return path; }, function (e) { setBusy(-1); throw e; });
}
function removeFile(path) {
  if (!path || path.indexOf('data/img/') !== 0) return;
  api(path).then(function (f) {
    if (f) return api(path, {method: 'DELETE', body: {message: '刪除圖片', sha: f.sha, branch: cfg.branch}});
  }).catch(function () {});
}
function fail(e) {
  var msg = e.status === 401 ? '編輯權限已失效，請重新登入' : e.status === 403 ? '金鑰沒有寫入權限，請確認有勾 Contents: Read and write' : e.status === 409 || e.status === 422 ? '別處同時有修改，已重新載入，請再試一次' : '儲存失敗：' + e.message;
  toast(msg);
}
function setBusy(d) {
  busy += d;
  var s = document.getElementById('saving'); if (s) s.classList.toggle('show', busy > 0);
}

// ---- 編輯連結 ----
// 金鑰用家人密碼加密後放在網址 # 後面：這段不會傳到任何伺服器，也不會存進公開的專案
var LINK_TAG = '#edit=';
function toUrl64(bytes) { return btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function fromUrl64(s) { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }); }
function linkKey(pass, salt) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(pass.trim().normalize('NFKC')), 'PBKDF2', false, ['deriveKey']).then(function (k) {
    return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: 600000}, k, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
  });
}
function makeLink(pass) {
  var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return linkKey(pass, salt).then(function (k) {
    return crypto.subtle.encrypt({name: 'AES-GCM', iv: iv}, k, new TextEncoder().encode(JSON.stringify({owner: cfg.owner, repo: cfg.repo, token: cfg.token})));
  }).then(function (ct) {
    var all = new Uint8Array(28 + ct.byteLength);
    all.set(salt); all.set(iv, 16); all.set(new Uint8Array(ct), 28);
    // openExternalBrowser 讓 LINE 用手機瀏覽器開啟；結尾補 x，避免聊天軟體把最後的符號切掉
    return appUrl() + 'admin.html?openExternalBrowser=1' + LINK_TAG + toUrl64(all) + 'x';
  });
}
function hasLink() { return location.hash.indexOf(LINK_TAG) === 0; }
function openLink(pass) {
  var all;
  try { all = fromUrl64(location.hash.slice(LINK_TAG.length, -1)); } catch (e) { all = []; }
  if (all.length < 45) return Promise.reject(new Error('連結不完整，請重新點一次家人傳來的連結'));
  return linkKey(pass, all.slice(0, 16)).then(function (k) {
    return crypto.subtle.decrypt({name: 'AES-GCM', iv: all.slice(16, 28)}, k, all.slice(28));
  }).then(function (b) { return JSON.parse(new TextDecoder().decode(b)); }, function () { throw new Error('密碼不對，請再試一次'); });
}

// ---- 自動搜尋的鑰匙：全家共用 ----
// 專案是公開的，所以先用 GitHub 金鑰（夠長、猜不到）加密再存；能編輯清單的人手上都有同一把金鑰，打開後台就會自動解開
var SEARCH_FILE = 'data/search.json';
function fileKey(salt) {
  var enc = new TextEncoder();
  return crypto.subtle.importKey('raw', enc.encode(cfg.token), 'HKDF', false, ['deriveKey']).then(function (k) {
    return crypto.subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: salt, info: enc.encode('daigou-search')}, k, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
  });
}
function readSearchFile() {
  return api(SEARCH_FILE).then(function (f) {
    if (!f) return {sha: null, key: ''};
    // 金鑰換過之後，舊檔會解不開，當成沒有
    return Promise.resolve().then(function () {
      var all = fromUrl64(JSON.parse(unb64(f.content)).key);
      return fileKey(all.slice(0, 16)).then(function (k) { return crypto.subtle.decrypt({name: 'AES-GCM', iv: all.slice(16, 28)}, k, all.slice(28)); });
    }).then(function (b) { return {sha: f.sha, key: new TextDecoder().decode(b)}; }, function () { return {sha: f.sha, key: ''}; });
  });
}
function writeSearchFile(sha) {
  var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return fileKey(salt).then(function (k) { return crypto.subtle.encrypt({name: 'AES-GCM', iv: iv}, k, new TextEncoder().encode(cfg.searchKey)); }).then(function (ct) {
    var all = new Uint8Array(28 + ct.byteLength);
    all.set(salt); all.set(iv, 16); all.set(new Uint8Array(ct), 28);
    return api(SEARCH_FILE, {method: 'PUT', body: {message: '更新自動搜尋設定（已加密）', content: b64(JSON.stringify({key: toUrl64(all)}) + '\n'), sha: sha || undefined, branch: cfg.branch}});
  });
}
function shareSearchKey() { return readSearchFile().then(function (f) { return f.key === cfg.searchKey ? null : writeSearchFile(f.sha); }); }
// 打開後台時：檔案裡有就拿來用；檔案沒有、但這台有設定，就補存給家人
function syncSearchKey() {
  return readSearchFile().then(function (f) {
    if (f.key) { if (f.key !== cfg.searchKey) { cfg.searchKey = f.key; write(CFG_KEY, cfg); } }
    else if (cfg.searchKey) return writeSearchFile(f.sha);
  }).catch(function () {});
}

// ---- 畫面 ----
function inviteView(err) {
  $app.innerHTML = '<header class="wrap"><div class="top"><div><p class="eyebrow">ADMIN</p><h1>代購清單後台</h1></div></div></header><div class="wrap"><div class="login">' +
    '<h3>輸入家人密碼</h3><p class="hint" style="margin:0 0 12px">這支手機只需要輸入一次。</p>' + (err ? '<p class="err">' + esc(err) + '</p>' : '') +
    '<form id="invite"><div class="field"><label>家人密碼</label><input name="pass" type="password" autocomplete="current-password" autocapitalize="off" required></div>' +
    '<button class="primary" type="submit">開始編輯</button></form></div></div><div class="toast" id="toast"></div>';
}
function shareFormHtml(err) {
  return '<h2>讓家人一起編輯<button data-act="close" aria-label="關閉">✕</button></h2><p class="hint">設定一組密碼，會產生一條編輯連結。家人點開連結、輸入密碼就能編輯。你自己換手機也用同一條連結。</p>' +
    (err ? '<p class="err">' + esc(err) + '</p>' : '') +
    '<form id="share"><div class="field"><label>家人密碼（至少 8 個字，要有英文或中文）</label><input name="pass" type="text" autocomplete="off" autocapitalize="off" required minlength="8"></div>' +
    '<button class="primary" type="submit">產生編輯連結</button></form>';
}
function shareDoneHtml(url) {
  return '<h2>編輯連結好了<button data-act="close" aria-label="關閉">✕</button></h2>' +
    '<div class="field"><label>編輯連結</label><input id="editlink" readonly value="' + esc(url) + '"></div>' +
    '<button class="primary" type="button" data-act="sendlink">分享連結</button>' +
    '<p class="hint" style="margin-top:12px">密碼請當面或打電話說，不要和連結傳在同一個聊天室。有連結又知道密碼的人，都可以修改清單。</p>';
}
function loginView(err) {
  $app.innerHTML = '<header class="wrap"><div class="top"><div><p class="eyebrow">ADMIN</p><h1>代購清單後台</h1></div></div></header><div class="wrap"><div class="login">' +
    '<h3>家人要編輯？</h3><p class="hint" style="margin:0 0 18px">請點開家人傳給你的「編輯連結」，輸入密碼就可以了，不用填下面的資料。</p>' +
    '<h3>管理者：設定 GitHub 金鑰</h3><p class="hint" style="margin:0">只有第一次，或金鑰過期時才需要。</p>' +
    '<ol><li>打開 <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">建立 GitHub 金鑰</a></li>' +
    '<li>Token name 隨便填，Expiration 選 90 天以上</li><li>Repository access 選「Only select repositories」，選 <b>' + esc(cfg.repo || 'daigou') + '</b></li>' +
    '<li>Permissions → Repository permissions → <b>Contents</b> 改成「Read and write」</li><li>按 Generate token，複製貼到下面</li></ol>' +
    (err ? '<p class="err">' + esc(err) + '</p>' : '') +
    '<form id="login"><div class="field"><label>GitHub 金鑰</label><input name="token" type="password" autocomplete="off" required placeholder="github_pat_..." value="' + esc(cfg.token) + '"></div>' +
    '<div class="row2"><div class="field"><label>GitHub 帳號</label><input name="owner" required value="' + esc(cfg.owner) + '"></div>' +
    '<div class="field"><label>專案名稱</label><input name="repo" required value="' + esc(cfg.repo || 'daigou') + '"></div></div>' +
    '<button class="primary" type="submit">登入後台</button></form></div></div><div class="toast" id="toast"></div>';
}

function render() {
  stale = false;
  var items = data.items, st = stores(), totJ = 0, totT = 0;
  items.forEach(function (i) { var q = Number(i.qty || 1); totJ += Number(i.jpy || 0) * q; totT += twdOf(i) * q; });
  var h = '<header class="wrap"><div class="top"><div><p class="eyebrow">ADMIN・後台管理</p><h1>' + esc(data.title) + '</h1></div><button class="iconbtn" data-act="settings" aria-label="設定">' + icon('gear') + '</button></div>';
  h += '<div class="summary"><div class="stats"><div><small>商品數</small><b>' + items.length + ' 項</b><em>' + stores().length + ' 個購買地點</em></div><div><small>總預算</small><b>¥' + num(totJ) + '</b><em>NT$' + num(totT) + '</em></div></div></div>';
  h += '<div class="adminbar"><a href="' + esc(appUrl()) + '" target="_blank" rel="noopener">' + icon('eye') + '前台畫面</a><button data-act="copylink">' + icon('link') + '分享 app 網址</button></div>';
  h += '<div class="adminbar"><button data-act="coupons">' + icon('ticket') + '優惠券' + (coupons().length ? '（' + coupons().length + ' 張）' : '') + '</button></div>';
  h += '<p class="updated">匯率 ' + Rate.label(data) + '<br>每次儲存會自動發布給妹妹</p></header><div class="wrap"><div class="list" style="margin-top:16px">';
  if (!items.length) h += '<div class="empty">還沒有商品，按下方「新增商品」開始</div>';
  items.forEach(function (it, idx) {
    h += '<div class="card" data-id="' + esc(it.id) + '" style="grid-template-columns:80px 1fr">';
    h += it.img ? '<button class="thumb" data-act="zoom" style="background-image:url(\'' + esc(imgSrc(it)) + '\')"></button>' : '<div class="noimg">' + icon('image', 1.6) + '</div>';
    h += '<div class="info">';
    if (it.store) { var si = storeInfo(it.store); h += '<div class="meta"><span class="store">' + icon('pin') + esc(it.store) + (si.map || si.address || si.hours ? '<span class="more">' + icon('map') + '</span>' : '') + '</span></div>'; }
    h += '<p class="name">' + esc(it.name) + '</p>';
    if (jaOf(it)) h += '<p class="ja" lang="ja">' + esc(jaOf(it)) + '</p>';
    h += '<div class="price"><b>¥' + num(it.jpy || 0) + '</b><span>NT$' + num(twdOf(it)) + '</span><span class="qty">× ' + esc(it.qty || 1) + '</span></div>';
    if (noteOf(it)) h += '<div class="note">' + esc(noteOf(it)) + '</div>';
    h += '</div><div class="edit-row"><button data-act="edit">' + icon('edit') + '修改</button><button data-act="up"' + (idx ? '' : ' disabled') + '>' + icon('up') + '上移</button><button class="del" data-act="del">' + icon('trash') + '刪除</button></div></div>';
  });
  h += '</div></div><button class="fab" data-act="add">' + icon('plus', 2.6) + '新增商品</button>';
  h += '<div class="mask" id="mask" data-act="close"></div><div class="sheet" id="sheet"><div class="inner" id="sheetIn"></div></div>';
  h += '<div class="lightbox" id="lb" data-act="close"><img id="lbimg" alt=""></div><div class="toast" id="toast"></div><div class="saving" id="saving">儲存中⋯⋯</div>';
  $app.innerHTML = h;
  setBusy(0);
}
function formHtml(it) {
  var isNew = !it;
  it = it || {name: '', jpy: '', twd: '', qty: 1, store: '', note: '', img: ''};
  return '<h2>' + (isNew ? '新增商品' : '修改商品') + '<button data-act="close" aria-label="關閉">✕</button></h2>' +
    '<form id="f" data-id="' + (isNew ? '' : esc(it.id)) + '"' + (isNew && cfg.searchKey ? ' class="easy"' : '') + '>' +
    (isNew && cfg.searchKey ? lookupHtml() : '') + '<div class="rest">' +
    '<div class="field"><label>商品圖片</label><div class="imgpick"><div class="prevbox" id="prev" style="background-image:url(\'' + esc(it.img ? imgSrc(it) : '') + '\')">' + (it.img ? '' : '尚無圖片') + '</div>' +
    '<div><label class="btn">' + icon('camera') + '拍照／選圖片<input type="file" accept="image/*" id="imgin" hidden></label> ' + (it.img ? '<button type="button" class="chip" data-act="rmimg">移除</button>' : '') + '<div class="hint" style="margin:6px 0 0">會自動壓縮</div></div></div>' +
    '<input type="hidden" name="newimg" value=""><input type="hidden" name="img" value="' + esc(it.img) + '"></div>' +
    (isNew && cfg.searchKey ? '' : '<div class="field"><label>商品名稱 *</label><input name="name" required value="' + esc(it.name) + '" placeholder="例：合利他命 EX Plus 270錠"></div>') +
    '<div class="field"><label>日文名稱（給店員看）</label><input name="ja" lang="ja" autocomplete="off" value="' + esc(jaOf(it)) + '" placeholder="例：アリナミンEXプラス 270錠"></div>' +
    '<div class="row2"><div class="field"><label>日幣價格 ¥</label><input name="jpy" type="number" inputmode="numeric" min="0" value="' + esc(it.jpy) + '"></div>' +
    '<div class="field"><label>台幣價格 NT$</label><input name="twd" type="number" inputmode="numeric" min="0" value="' + esc(it.twd) + '" placeholder="留空自動換算"></div></div>' +
    '<div class="row2"><div class="field"><label>購買數量</label><input name="qty" type="number" inputmode="numeric" min="1" value="' + esc(it.qty || 1) + '"></div>' +
    '<div class="field"><label>購買地點</label><input name="store" list="storelist" value="' + esc(it.store) + '" placeholder="例：唐吉訶德"><datalist id="storelist">' + stores().map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></div></div>' +
    '<button class="textbtn more" type="button" data-act="more">換一家店／看地址</button>' +
    '<div id="finder">' + finderHtml(it.name) + '</div>' +
    storeFields(it.store) +
    '<div class="field"><label>備註</label><textarea name="note" placeholder="例：要藍色款、找不到可以買替代品">' + esc(noteOf(it)) + '</textarea></div>' +
    '<button class="primary" type="submit">' + (isNew ? '加入並發布' : '儲存並發布') + '</button></div></form>';
}
// ---- 輸入名稱自動填 ----
// 新增商品時先只問名稱，選了圖片（或按「自己填寫」）才顯示其他欄位，長輩比較好操作
var found = [], lookupNo = 0;
function lookupHtml() {
  return '<div class="field big"><label>想買什麼？</label><input name="name" required autocomplete="off" enterkeyhint="search" placeholder="例：合利他命"></div>' +
    '<button class="primary lookup" type="button" data-act="lookup">' + icon('search', 2.4) + '幫我找圖片和價格</button>' +
    '<div id="found" aria-live="polite"></div><button class="textbtn manual" type="button" data-act="manual">自己填寫</button>';
}
function lookup(f) {
  var name = f.elements.name.value.trim(), box = document.getElementById('found'), b = f.querySelector('.lookup'), no = ++lookupNo;
  if (!name) { f.elements.name.focus(); toast('請先輸入商品名稱'); return; }
  f.elements.name.blur(); b.disabled = true; found = [];
  box.innerHTML = '<p class="foundmsg">正在查日本各家店的「' + esc(name) + '」⋯⋯</p>';
  ProductSearch.search(name, cfg.searchKey).then(function (r) {
    if (no !== lookupNo) return;
    found = r.items;
    box.innerHTML = found.length ? '<p class="foundmsg">各家店的價格，點一下你要的</p><div class="foundgrid">' + found.map(function (x, i) {
      return '<button type="button" class="fitem" data-act="pickitem" data-i="' + i + '"><img src="' + esc(x.img) + '" alt=""><b>¥' + num(x.jpy) + '</b>' + (x.pack ? '<i class="pack">' + x.pack + ' 件一起賣</i>' : '') + '<em>' + esc(x.shop) + '</em><span>' + esc(x.name) + '</span></button>';
    }).join('') + '</div><p class="hint credit">這是 Google 購物上的網路售價，店裡可能不同。</p>'
      : '<p class="foundmsg">找不到這個商品。可以只打品牌和品名，或照包裝上的日文、英文再試一次。</p>';
  }, function (e) { if (no === lookupNo) box.innerHTML = '<p class="foundmsg err">' + esc(ProductSearch.explain(e)) + '</p>'; })
    .then(function () { b.disabled = false; });
}
function pickItem(f, b) {
  var x = found[b.dataset.i]; if (!x) return;
  f.querySelectorAll('.fitem').forEach(function (n) { n.classList.toggle('on', n === b); });
  f.elements.jpy.value = x.jpy; f.elements.img.value = /^data:/.test(x.img) ? '' : x.img; f.elements.newimg.value = '';
  // 圖片內容直接給的（data:）和自己選的照片一樣，存檔時上傳
  if (/^data:/.test(x.img)) shrink(x.img, function (d) { if (b.classList.contains('on')) f.elements.newimg.value = d; });
  var pv = document.getElementById('prev'); pv.style.backgroundImage = "url('" + x.img + "')"; pv.textContent = '';
  f.elements.ja.value = x.name;
  // 價格來源寫進備註；改選別的商品時換掉，不動其他備註
  var rest = f.elements.note.value.split('\n').filter(function (l) { return !/^價格來源：/.test(l); }).join('\n').trim();
  f.elements.note.value = '價格來源：' + x.shop + (rest ? '\n' + rest : '');
  var name = f.elements.name.value, s = StoreFinder.suggest(name, data.stores, stores())[0] || StoreFinder.suggest(x.name, data.stores, stores())[0];
  var st = f.elements.store;
  // 自己填過地點就不動；之前自動帶入的可以換成新商品的店
  if (s && (!st.value || st.value === f.dataset.autostore)) { st.value = f.dataset.autostore = s.name; fillStore(f, s); }
  f.classList.add('quick'); showRest(f);
  toast('已幫你填好，確認後按「加入並發布」');
}
function showRest(f) {
  f.classList.remove('easy');
  document.getElementById('finder').innerHTML = finderHtml(f.elements.name.value);
  f.querySelector('.rest').scrollIntoView({behavior: 'smooth', block: 'start'});
}
function searchKeyHtml(err, typed) {
  return '<h2>自動搜尋商品<button data-act="close" aria-label="關閉">✕</button></h2><p class="hint">設定一次後，新增商品只要輸入名稱，就會列出日本各家店的圖片和日幣價格讓你選。</p>' +
    '<ol class="steps"><li>打開 <a href="https://serper.dev/signup" target="_blank" rel="noopener">Serper 註冊頁</a>，用電子信箱註冊（免費，不用信用卡）</li><li>登入後點左邊的「API Keys」，複製那串鑰匙</li><li>貼到下面，按「測試並儲存」</li></ol>' +
    (err ? '<p class="err">' + esc(err) + '</p>' : '') +
    '<form id="searchkey"><div class="field"><label>API Key</label><input name="key" type="password" required autocomplete="off" value="' + esc(typed || cfg.searchKey) + '"></div>' +
    '<button class="primary" type="submit">測試並儲存</button></form>' +
    '<p class="hint" style="margin-top:12px">存好後，家人的後台重新開啟就能自動搜尋，不用另外設定。</p>';
}
// 依商品名稱推薦名古屋可能有賣的店（店家表在 admin-stores.js）
function finderHtml(name) {
  name = String(name || '').trim();
  var list = StoreFinder.suggest(name, data.stores, stores());
  var h = '<div class="fieldset finder"><p>' + icon('pin') + ' 名古屋哪裡可能有賣</p>';
  if (!name) return h + '<p class="hint">先輸入商品名稱，這裡會列出可能有賣的店。</p></div>';
  list.forEach(function (s) {
    h += '<div class="fstore"><div><b>' + esc(s.name) + '</b><small>' + esc(s.why) + '</small>' + (s.address ? '<small>' + esc(s.address) + '</small>' : '') + (s.hours ? '<small>' + esc(s.hours) + '</small>' : '') + '</div>' +
      '<button type="button" class="chip" data-act="pickstore" data-v="' + esc(s.name) + '">用這間</button></div>';
  });
  if (!list.length) h += '<p class="hint">店家表裡沒有對應的店，請用下面的 Google 地圖找。</p>';
  h += '<a class="fmap" href="' + esc(StoreFinder.mapSearch(name + ' 名古屋')) + '" target="_blank" rel="noopener">' + icon('map') + '用 Google 地圖找「' + esc(name) + '」</a>';
  return h + '<p class="hint">這是通常有賣的店，不是即時庫存。店家資料 ' + StoreFinder.checked + ' 查證，出發前請再確認。</p></div>';
}
function fillStore(f, s) { f.smap.value = s.map || ''; f.shours.value = s.hours || ''; f.saddr.value = s.address || ''; }
function storeFields(name) {
  var s = storeInfo(name);
  return '<div class="fieldset" id="storebox"><p>' + icon('pin') + ' 地點資訊（選填，同一個地點的商品會共用）</p>' +
    '<div class="field"><label>Google 地圖連結</label><input name="smap" type="url" inputmode="url" value="' + esc(s.map) + '" placeholder="在 Google 地圖按「分享」→ 複製連結"></div>' +
    '<div class="field"><label>營業時間</label><input name="shours" value="' + esc(s.hours) + '" placeholder="例：10:00–21:00，週三公休"></div>' +
    '<div class="field"><label>地址</label><input name="saddr" value="' + esc(s.address) + '" placeholder="例：名古屋市中區榮3-…"></div></div>';
}
// ---- 優惠券 ----
function couponsHtml() {
  return '<h2>優惠券<button data-act="close" aria-label="關閉">✕</button></h2><p class="hint">放在這裡的圖，前台可以點開放大給店員看，沒網路也能開。</p>' +
    coupons().map(function (c) {
      return '<div class="crow" data-coupon="' + esc(c.id) + '"><img src="' + esc(imgSrc(c)) + '" alt=""><div><b>' + esc(c.name || '優惠券') + '</b>' + (c.store ? '<small>' + icon('pin') + ' ' + esc(c.store) + '</small>' : '') + (c.note ? '<small>' + esc(c.note) + '</small>' : '') + '</div>' +
        '<div class="edit-row"><button data-act="editcoupon">' + icon('edit') + '修改</button><button class="del" data-act="delcoupon">' + icon('trash') + '刪除</button></div></div>';
    }).join('') + '<button class="primary" type="button" data-act="addcoupon">新增優惠券</button>';
}
function couponFormHtml(c) {
  var isNew = !c;
  c = c || {name: '', store: '', note: '', img: ''};
  return '<h2>' + (isNew ? '新增優惠券' : '修改優惠券') + '<button data-act="close" aria-label="關閉">✕</button></h2><form id="cf" data-id="' + (isNew ? '' : esc(c.id)) + '">' +
    '<div class="field"><label>優惠券圖片 *</label><div class="imgpick"><div class="prevbox" id="prev" style="background-image:url(\'' + esc(c.img ? imgSrc(c) : '') + '\')">' + (c.img ? '' : '尚無圖片') + '</div>' +
    '<div><label class="btn">' + icon('camera') + '拍照／選圖片<input type="file" accept="image/*" id="imgin" hidden></label></div></div><input type="hidden" name="newimg" value=""></div>' +
    '<p class="hint">網站是公開的，請不要放有姓名、會員編號或只能用一次的個人優惠券。</p>' +
    '<div class="field"><label>名稱</label><input name="name" value="' + esc(c.name) + '" placeholder="例：免稅 10% + 95 折"></div>' +
    '<div class="field"><label>哪家店可以用</label><input name="store" list="couponstores" value="' + esc(c.store) + '" placeholder="例：松本清"><datalist id="couponstores">' + stores().map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></div>' +
    '<div class="field"><label>使用條件、期限</label><textarea name="note" placeholder="例：滿 10,000 日圓可用，到 2027/3/31">' + esc(c.note) + '</textarea></div>' +
    '<button class="primary" type="submit">儲存並發布</button></form>';
}
function settingsHtml() {
  var auto = Rate.auto(data);
  return '<h2>設定<button data-act="close" aria-label="關閉">✕</button></h2><form id="sf"><div class="field"><label>清單名稱</label><input name="title" value="' + esc(data.title) + '"></div>' +
    '<label class="toggle"><input type="checkbox" name="autoRate"' + (auto ? ' checked' : '') + '><div>每天自動更新匯率<small>目前 ' + esc(Rate.label(data)) + '</small></div></label>' +
    '<div class="field"><label>固定匯率（關閉自動時，或還沒連網時使用）</label><input name="rate" type="number" step="0.0001" inputmode="decimal" value="' + esc(data.rate) + '"></div>' +
    '<p class="hint">台幣價格留空的商品，會用匯率自動換算。</p><button class="primary" type="submit">儲存並發布</button></form>' +
    '<div class="menu" style="margin-top:14px"><button data-act="searchkey"><span>' + icon('search') + '</span><div>自動搜尋商品<small>' + (cfg.searchKey ? '已開啟，輸入名稱就會找圖片和價格' : '尚未設定') + '</small></div></button><button data-act="family"><span>' + icon('link') + '</span><div>讓家人一起編輯<small>產生編輯連結，換手機也能用</small></div></button><button data-act="logout"><span>' + icon('logout') + '</span><div>登出後台<small>從這支手機移除編輯權限</small></div></button></div>';
}

function openSheet(html) { document.getElementById('sheetIn').innerHTML = html; document.getElementById('mask').classList.add('show'); document.getElementById('sheet').classList.add('show'); }
function closeSheet() { ['mask', 'sheet', 'lb'].forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.remove('show'); }); if (stale) render(); }
// 有視窗開著時先不重畫，免得正在填的內容不見；關掉視窗再更新
function refreshView() {
  if (document.querySelector('#sheet.show, #lb.show')) stale = true; else render();
}
var tt;
function toast(msg) {
  var t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show'); clearTimeout(tt);
  tt = setTimeout(function () { t.classList.remove('show'); }, 2600);
}
// size、quality 可省略；優惠券要掃條碼，用大一點、清楚一點的圖
function shrink(src, cb, size, quality) {
  var img = new Image();
  img.onload = function () {
    var max = size || 800, s = Math.min(1, max / Math.max(img.width, img.height));
    var c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    cb(c.toDataURL('image/jpeg', quality || 0.78));
  };
  img.src = src;
}
function compress(file, cb, size, quality) {
  var r = new FileReader();
  r.onload = function () { shrink(r.result, cb, size, quality); };
  r.readAsDataURL(file);
}

$app.addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]'); if (!b) return;
  var card = b.closest('.card'), it = card && find(card.dataset.id);
  switch (b.dataset.act) {
    case 'close': closeSheet(); break;
    case 'coupons': openSheet(couponsHtml()); break;
    case 'addcoupon': openSheet(couponFormHtml(null)); break;
    case 'editcoupon': openSheet(couponFormHtml(findCoupon(b.closest('.crow').dataset.coupon))); break;
    case 'delcoupon':
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '再按一次刪除'; break; }
      var gone = findCoupon(b.closest('.crow').dataset.coupon);
      publish('刪除優惠券：' + (gone.name || '未命名'), function (d) { d.coupons = (d.coupons || []).filter(function (x) { return x.id !== gone.id; }); }).then(function (ok) { if (ok) removeFile(gone.img); });
      render(); openSheet(couponsHtml());
      break;
    case 'add': openSheet(formHtml(null)); break;
    case 'edit': openSheet(formHtml(it)); break;
    case 'settings': openSheet(settingsHtml()); break;
    case 'zoom': document.getElementById('lbimg').src = imgSrc(it); document.getElementById('lb').classList.add('show'); break;
    case 'up':
      publish('調整順序', function (d) {
        var i = d.items.findIndex(function (x) { return x.id === it.id; });
        if (i > 0) d.items.splice(i - 1, 0, d.items.splice(i, 1)[0]);
      });
      render();
      break;
    case 'del':
      if (b.dataset.sure) {
        publish('刪除：' + it.name, function (d) { d.items = d.items.filter(function (x) { return x.id !== it.id; }); }).then(function (ok) { if (ok) removeFile(it.img); });
        render();
      }
      else { b.dataset.sure = '1'; b.textContent = '再按一次刪除'; }
      break;
    case 'pickstore':
      var pf = b.form, pick = StoreFinder.suggest(pf.elements.name.value, data.stores, stores()).filter(function (s) { return s.name === b.dataset.v; })[0];
      if (pick) { pf.store.value = pick.name; fillStore(pf, pick); toast('已填入「' + pick.name + '」'); }
      break;
    case 'rmimg':
      document.querySelector('#f [name=img]').value = ''; document.querySelector('#f [name=newimg]').value = '';
      var pv = document.getElementById('prev'); pv.style.backgroundImage = 'none'; pv.textContent = '尚無圖片';
      break;
    case 'copylink':
      var u = appUrl();
      if (navigator.share) navigator.share({title: data.title, url: u}).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { toast('已複製 app 網址，傳給妹妹吧'); });
      else prompt('app 網址', u);
      break;
    case 'lookup': lookup(b.form); break;
    case 'pickitem': pickItem(b.form, b); break;
    case 'manual': showRest(b.form); break;
    case 'more': b.form.classList.remove('quick'); break;
    case 'searchkey': openSheet(searchKeyHtml()); break;
    case 'family': openSheet(shareFormHtml()); break;
    case 'sendlink':
      var link = document.getElementById('editlink');
      if (navigator.share) navigator.share({title: '代購清單編輯連結', url: link.value}).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(link.value).then(function () { toast('已複製編輯連結'); });
      else link.select();
      break;
    case 'logout': cfg.token = ''; delete cfg.searchKey; write(CFG_KEY, cfg); location.reload(); break;
  }
});
// 換地點時，帶出這個地點已存的地址、營業時間
$app.addEventListener('input', function (e) {
  if (e.target.name === 'name' && e.target.form.id === 'f') { document.getElementById('finder').innerHTML = finderHtml(e.target.value); return; }
  if (e.target.name !== 'store' || e.target.form.id !== 'f') return;
  var s = storeInfo(e.target.value.trim()), f = e.target.form;
  if (!s.map && !s.hours && !s.address) return;
  fillStore(f, s);
});
$app.addEventListener('change', function (e) {
  if (e.target.id === 'imgin' && e.target.files[0]) {
    var form = e.target.form, big = form.id === 'cf';
    compress(e.target.files[0], function (d) {
      form.elements.newimg.value = d;
      var pv = document.getElementById('prev'); pv.style.backgroundImage = "url('" + d + "')"; pv.textContent = '';
    }, big ? 2000 : 0, big ? 0.9 : 0);
  }
});
$app.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = e.target, fd = new FormData(f);
  if (f.id === 'login') {
    cfg = {owner: fd.get('owner').trim(), repo: fd.get('repo').trim(), branch: 'main', token: fd.get('token').trim(), searchKey: cfg.searchKey};
    start(); return;
  }
  if (f.id === 'invite') {
    var go = f.querySelector('[type=submit]'); go.disabled = true; go.textContent = '確認中⋯⋯';
    openLink(fd.get('pass')).then(function (c) {
      cfg = {owner: c.owner, repo: c.repo, branch: 'main', token: c.token}; start();
    }).catch(function (err) { inviteView(err.message); });
    return;
  }
  if (f.id === 'share') {
    var pass = fd.get('pass').trim();
    if (pass.length < 8 || /^[\d\s-]+$/.test(pass)) { openSheet(shareFormHtml('密碼太容易猜，請至少 8 個字，而且不要全部是數字')); return; }
    var mk = f.querySelector('[type=submit]'); mk.disabled = true; mk.textContent = '產生中⋯⋯';
    makeLink(pass).then(function (url) { openSheet(shareDoneHtml(url)); }, function () { openSheet(shareFormHtml('產生失敗，請再試一次')); });
    return;
  }
  if (f.id === 'searchkey') {
    var key = fd.get('key').trim(), sv = f.querySelector('[type=submit]');
    sv.disabled = true; sv.textContent = '測試中⋯⋯';
    ProductSearch.search('抹茶', key).then(function () {
      cfg.searchKey = key; write(CFG_KEY, cfg);
      return shareSearchKey().then(function () { closeSheet(); toast('設定好了，新增商品試試看'); }, function () { closeSheet(); toast('這台可以用了，但還沒同步給家人，請再存一次'); });
    }, function (err) { openSheet(searchKeyHtml(ProductSearch.explain(err), key)); });
    return;
  }
  if (f.id === 'sf') {
    publish('更新設定', function (d) { d.title = fd.get('title').trim() || '日本代購清單'; d.rate = Number(fd.get('rate')) || d.rate; d.autoRate = !!fd.get('autoRate'); });
    closeSheet(); render(); return;
  }
  if (f.id === 'cf') {
    var old = f.dataset.id ? findCoupon(f.dataset.id) : null, pic = fd.get('newimg');
    if (!pic && !old) { toast('請先選優惠券圖片'); return; }
    var cb = f.querySelector('[type=submit]'); cb.disabled = true; cb.textContent = '儲存中⋯⋯';
    var c = {id: old ? old.id : uid(), name: fd.get('name').trim(), store: fd.get('store').trim(), note: fd.get('note').trim()}, before = old ? old.img : '';
    (pic ? uploadImage(pic, c.id) : Promise.resolve(before)).then(function (img) {
      c.img = img;
      var ok = publish((old ? '修改優惠券：' : '新增優惠券：') + (c.name || '未命名'), function (d) {
        d.coupons = d.coupons || [];
        var cur = d.coupons.find(function (x) { return x.id === c.id; });
        if (cur) Object.assign(cur, c); else d.coupons.push(Object.assign({}, c));
      });
      render(); openSheet(couponsHtml());
      return ok.then(function (yes) { if (yes && before && before !== img) removeFile(before); });
    }).catch(function (err) { fail(err); cb.disabled = false; cb.textContent = '再試一次'; });
    return;
  }
  if (f.id === 'f') {
    if (f.classList.contains('easy')) { lookup(f); return; }
    var btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = '儲存中⋯⋯';
    var id = f.dataset.id || uid(), oldImg = f.dataset.id ? find(id).img : '';
    var fields = {name: fd.get('name').trim(), ja: fd.get('ja').trim(), jpy: fd.get('jpy') === '' ? '' : Number(fd.get('jpy')), twd: fd.get('twd') === '' ? '' : Number(fd.get('twd')), qty: Number(fd.get('qty')) || 1, store: fd.get('store').trim(), note: fd.get('note').trim(), img: fd.get('img')};
    var newimg = fd.get('newimg');
    (newimg ? uploadImage(newimg, id) : Promise.resolve(fields.img)).then(function (img) {
      fields.img = img;
      var sinfo = {map: fd.get('smap').trim(), hours: fd.get('shours').trim(), address: fd.get('saddr').trim()};
      fields.id = id;
      var saved = publish((f.dataset.id ? '修改：' : '新增：') + fields.name, function (d) {
        if (fields.store) {
          d.stores = d.stores || {};
          if (sinfo.map || sinfo.hours || sinfo.address) d.stores[fields.store] = sinfo; else delete d.stores[fields.store];
        }
        var cur = d.items.find(function (x) { return x.id === id; });
        if (cur) Object.assign(cur, fields); else d.items.push(Object.assign({}, fields));
      });
      closeSheet(); render();
      return saved.then(function (ok) { if (ok && oldImg && oldImg !== img) removeFile(oldImg); });
    }).catch(function (err) { fail(err); btn.disabled = false; btn.textContent = '再試一次'; });
  }
});

function start() {
  if (!cfg.token || !cfg.owner || !cfg.repo) { if (hasLink()) inviteView(); else loginView(); return; }
  $app.innerHTML = '<div class="wrap"><div class="empty">載入中⋯⋯</div></div>';
  load().then(function () {
    // 還沒有鑰匙的手機先等它拿到，免得第一次按「新增商品」看到舊的表單
    var s = syncSearchKey(); return cfg.searchKey ? null : s;
  }).then(function () { write(CFG_KEY, cfg); render(); Rate.refresh(data).then(function (c) { if (c) refreshView(); }); }).catch(function (e) {
    var denied = e.status === 401 || e.status === 403 || e.status === 404;
    if (hasLink()) inviteView(denied ? '這條編輯連結已失效，請跟分享的人要新的連結' : '連線失敗，請確認網路後再試一次');
    else loginView(e.status === 401 ? '編輯權限已失效。管理者請貼上新的金鑰，家人請跟管理者要新的編輯連結' : denied ? '找不到專案或金鑰沒有權限，請確認帳號、專案名稱和金鑰權限' : '連線失敗：' + e.message);
  });
}
// 頁面已經開著時點了編輯連結，網址只有 # 後面會變，不會重新載入
window.addEventListener('hashchange', function () { if (!data && hasLink()) start(); });
// 回到畫面時抓最新清單，看到其他家人剛改的內容
document.addEventListener('visibilitychange', function () {
  if (document.hidden || !data || busy) return;
  fetchData().then(function (r) {
    if (busy || pending.length || r.sha === sha) return;
    sha = r.sha; data = r.data; refreshView();
  }).catch(function () {});
});
start();
})();
