// 後台用：輸入商品名稱，到日本樂天市場找圖片和日幣價格（檔名要有 admin，才不會被離線快取）
// 中文先換成日文再搜尋；要加詞就在 WORDS 多加一組 [中文, 日文]
var ProductSearch = (function () {
'use strict';
var API = 'https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701';
var WORDS = [
  ['合利他命', 'アリナミン'], ['百保能', 'パブロン'], ['俏正美', 'チョコラBB'], ['撒隆巴斯', 'サロンパス'], ['休足時間', '休足時間'], ['蒸氣眼罩', 'めぐりズム アイマスク'],
  ['曼秀雷敦', 'メンソレータム'], ['安耐曬', 'アネッサ'], ['安熱沙', 'アネッサ'], ['蜜妮', 'ビオレ'], ['珂潤', 'キュレル'], ['肌研', '肌ラボ'], ['黛珂', 'コスメデコルテ'], ['肌膚之鑰', 'クレ・ド・ポー ボーテ'],
  ['香奈兒', 'シャネル'], ['愛馬仕', 'エルメス'], ['迪奧', 'ディオール'], ['無印良品', '無印良品'], ['小林製藥', '小林製薬'], ['參天', '参天'], ['獅王', 'ライオン'], ['樂敦', 'ロート'],
  ['眼藥水', '目薬'], ['感冒藥', '風邪薬'], ['止痛藥', '鎮痛剤'], ['胃腸藥', '胃腸薬'], ['胃藥', '胃薬'], ['痠痛貼布', '湿布'], ['酸痛貼布', '湿布'], ['貼布', '湿布'], ['維他命', 'ビタミン'], ['葉黃素', 'ルテイン'], ['益生菌', '乳酸菌'], ['膠原蛋白', 'コラーゲン'], ['魚油', 'フィッシュオイル'], ['膠囊', 'カプセル'],
  ['防曬乳', '日焼け止め'], ['防曬', '日焼け止め'], ['化妝水', '化粧水'], ['洗面乳', '洗顔'], ['洗顏', '洗顔'], ['卸妝油', 'クレンジングオイル'], ['卸妝', 'クレンジング'], ['面膜', 'フェイスマスク'], ['精華液', '美容液'], ['護手霜', 'ハンドクリーム'], ['護唇膏', 'リップクリーム'], ['乳霜', 'クリーム'], ['眼霜', 'アイクリーム'],
  ['口紅', '口紅'], ['唇膏', 'リップ'], ['粉底液', 'ファンデーション'], ['粉底', 'ファンデーション'], ['睫毛膏', 'マスカラ'], ['眉筆', 'アイブロウ'], ['眼線筆', 'アイライナー'], ['眼影', 'アイシャドウ'], ['腮紅', 'チーク'], ['香水', '香水'], ['洗髮精', 'シャンプー'], ['潤髮乳', 'コンディショナー'], ['護髮', 'ヘアトリートメント'], ['牙膏', '歯磨き粉'], ['牙刷', '歯ブラシ'], ['入浴劑', '入浴剤'], ['泡澡', '入浴剤'],
  ['吹風機', 'ドライヤー'], ['電子鍋', '炊飯器'], ['保溫瓶', '水筒'], ['保溫杯', 'タンブラー'], ['膳魔師', 'サーモス'], ['象印', '象印'], ['虎牌', 'タイガー'], ['國際牌', 'パナソニック'], ['刮鬍刀', 'シェーバー'], ['耳機', 'イヤホン'], ['手錶', '腕時計'], ['相機', 'カメラ'], ['拍立得', 'チェキ'], ['底片', 'フィルム'], ['任天堂', '任天堂'],
  ['寶可夢', 'ポケモン'], ['皮卡丘', 'ピカチュウ'], ['伊布', 'イーブイ'], ['鋼彈', 'ガンダム'], ['三麗鷗', 'サンリオ'], ['角落生物', 'すみっコぐらし'], ['吉伊卡哇', 'ちいかわ'], ['哆啦A夢', 'ドラえもん'], ['庫洛米', 'クロミ'], ['大耳狗', 'シナモロール'], ['美樂蒂', 'マイメロディ'], ['布丁狗', 'ポムポムプリン'], ['凱蒂貓', 'ハローキティ'], ['吉卜力', 'ジブリ'], ['龍貓', 'トトロ'], ['公仔', 'フィギュア'], ['玩偶', 'ぬいぐるみ'], ['娃娃', 'ぬいぐるみ'], ['吊飾', 'キーホルダー'], ['扭蛋', 'ガチャ'],
  ['原子筆', 'ボールペン'], ['自動筆', 'シャープペンシル'], ['鋼筆', '万年筆'], ['螢光筆', '蛍光ペン'], ['紙膠帶', 'マスキングテープ'], ['貼紙', 'シール'], ['筆記本', 'ノート'], ['手帳', '手帳'], ['菜刀', '包丁'], ['雨傘', '傘'], ['折傘', '折りたたみ傘'], ['行李箱', 'スーツケース'], ['便當盒', '弁当箱'], ['馬克杯', 'マグカップ'],
  ['愛迪達', 'アディダス'], ['亞瑟士', 'アシックス'], ['美津濃', 'ミズノ'], ['鬼塚虎', 'オニツカタイガー'], ['鬼塚', 'オニツカタイガー'], ['慢跑鞋', 'ランニングシューズ'], ['球鞋', 'スニーカー'], ['拖鞋', 'サンダル'], ['皮夾', '財布'], ['錢包', '財布'], ['包包', 'バッグ'], ['後背包', 'リュック'], ['外套', 'ジャケット'], ['襪子', '靴下'], ['帽子', '帽子'],
  ['堀西', 'ほりにし'], ['萬能', '万能'], ['調味粉', 'スパイス'], ['調味料', '調味料'], ['白松露', '白トリュフ'], ['松露', 'トリュフ'], ['醬油', '醤油'], ['咖哩', 'カレー'], ['泡麵', 'カップ麺'], ['抹茶', '抹茶'], ['咖啡', 'コーヒー'], ['巧克力', 'チョコレート'], ['餅乾', 'クッキー'], ['軟糖', 'グミ'], ['糖果', 'キャンディ'], ['洋芋片', 'ポテトチップス'], ['威士忌', 'ウイスキー'], ['梅酒', '梅酒'], ['白色戀人', '白い恋人'], ['東京香蕉', '東京ばな奈'], ['薯條三兄弟', 'じゃがポックル'], ['奶粉', '粉ミルク'], ['尿布', 'おむつ'],
  ['黑色', 'ブラック'], ['白色', 'ホワイト'], ['藍色', 'ブルー'], ['紅色', 'レッド'], ['粉紅色', 'ピンク'], ['粉色', 'ピンク'], ['綠色', 'グリーン'], ['灰色', 'グレー'], ['黃色', 'イエロー'], ['紫色', 'パープル'],
  ['藥', '薬'], ['錠', '錠'], ['顆', '粒'], ['入', ' ']
].sort(function (a, b) { return b[0].length - a[0].length; });

function toJapanese(name) {
  var s = String(name || '').normalize('NFKC').replace(/[_()（）\[\]【】,，、\/|~～!！*"']/g, ' ');
  // 已換好的日文先收起來，避免被後面較短的詞再換一次
  var kept = [];
  WORDS.forEach(function (w) {
    if (s.indexOf(w[0]) < 0) return;
    // 「入」只有接在數字後面才是數量
    if (w[0] === '入' || w[0] === '顆') { s = s.replace(new RegExp('(\\d)' + w[0], 'g'), '$1' + w[1]); return; }
    kept.push(w[1]);
    // 「藥」「錠」是單字，直接換，不拆開前後文
    var gap = w[0].length > 1 ? ' ' : '';
    s = s.split(w[0]).join(gap + String.fromCharCode(0xE000 + kept.length - 1) + gap);
  });
  s = s.replace(/[\uE000-\uF8FF]/g, function (c) { return kept[c.charCodeAt(0) - 0xE000]; });
  // 樂天規定每個詞至少兩個半形字，單一英數字會整個搜尋失敗
  return s.split(/\s+/).filter(function (t) { return t.length > 1 || /[\u3400-\u9fff]/.test(t); }).join(' ');
}
// 找不到時逐步放寬：先拿掉尺寸容量，再只留前兩個詞
function queries(name) {
  var full = toJapanese(name), t = full.split(' ').filter(Boolean);
  var core = t.filter(function (w) { return !/^(us|uk|eu)?\d+(\.\d+)?(ml|g|kg|mg|cm|mm|l|錠|粒|枚|個|個入|包|本)?$/i.test(w); });
  var out = [];
  [full, core.join(' '), core.slice(0, 2).join(' ')].forEach(function (q) { if (q && out.indexOf(q) < 0) out.push(q); });
  return out;
}

// 只接受樂天的 https 圖片網址，並改要大一點的圖
function image(it) {
  var list = it.mediumImageUrls || it.smallImageUrls || [], u = list[0];
  u = String((u && u.imageUrl) || u || '').replace(/^http:/, 'https:').replace(/\?.*$/, '');
  return /^https:\/\/([\w-]+\.)+rakuten\.co\.jp\/[^\s'"()\\<>]+$/.test(u) ? u + '?_ex=500x500' : '';
}
function cleanName(s) {
  var t = String(s || '').replace(/【[^】]*】|\[[^\]]*\]|［[^］]*］|≪[^≫]*≫|《[^》]*》|＼[^／]*／|[★☆◆◇■□●○♪]/g, ' ').replace(/\s+/g, ' ').trim();
  t = t || String(s || '').trim();
  return t.length > 60 ? t.slice(0, 60) + '…' : t;
}
function parse(j) {
  var err = j.errors || (j.error && {errorCode: 0, errorMessage: j.error});
  if (err) { var e = new Error(err.errorMessage || '搜尋失敗'); e.status = Number(err.errorCode) || (err.errorMessage === 'not_found' ? 404 : 0); throw e; }
  return (j.Items || j.items || []).map(function (x) { return x.Item || x.item || x; }).map(function (it) {
    return {name: cleanName(it.itemName), jpy: Number(it.itemPrice) || 0, img: image(it), shop: String(it.shopName || '')};
  }).filter(function (it) { return it.name && it.jpy && it.img; });
}
function url(q, key) {
  return API + '?format=json&formatVersion=2&imageFlag=1&hits=12&applicationId=' + encodeURIComponent(key.app) + '&accessKey=' + encodeURIComponent(key.access) + '&keyword=' + encodeURIComponent(q);
}
function call(q, key) {
  return fetch(url(q, key), {cache: 'no-store', referrerPolicy: 'strict-origin-when-cross-origin'}).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (r.status === 404) return [];
      if (!r.ok) { var m = (j.errors && j.errors.errorMessage) || j.error || ''; var e = new Error(m || 'HTTP ' + r.status); e.status = r.status; throw e; }
      return parse(j);
    });
  });
}
function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
// 回傳 {query, items}；items 最多 6 個
function search(name, key) {
  var qs = queries(name);
  function next(i) {
    if (i >= qs.length) return Promise.resolve({query: qs[0] || '', items: []});
    // 樂天限制每秒約一次
    return (i ? wait(1200) : Promise.resolve()).then(function () { return call(qs[i], key); }).then(function (list) {
      return list.length ? {query: qs[i], items: list.slice(0, 6)} : next(i + 1);
    });
  }
  return next(0);
}
function explain(e) {
  if (e.status === 429) return '查太快了，請等幾秒再按一次';
  if (/REFERRER/i.test(e.message)) return '樂天不認得這個網站，請管理者確認「許可されたWebサイト」有填 ' + location.hostname;
  if (e.status === 400 || e.status === 401 || e.status === 403) return '自動搜尋的鑰匙不正確，請管理者到設定重新填寫';
  return '現在連不上樂天，請等一下再試，或自己填寫';
}
return {search: search, explain: explain, queries: queries, parse: parse};
})();
