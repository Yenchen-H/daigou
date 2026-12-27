// 後台用：依商品名稱推薦名古屋「通常有賣」的店。這是整理好的店家表，不是即時庫存查詢。
// 地址、營業時間取自各店官網（CHECKED 為查證月份）；要加店家就在 LIST 多加一筆。
var StoreFinder = (function () {
'use strict';
var CHECKED = '2026/12';
// 每一類商品的關鍵字（中、日、英）
var KINDS = {
  drug: ['藥妝', /藥|药|薬|錠|膠囊|眼藥|貼布|痠痛|撒隆巴斯|合利他命|アリナミン|alinamin|\beve\b|百保能|パブロン|太田胃散|龍角散|休足|蒸氣眼罩|めぐりズム|維他命|ビタミン|chocola|俏正美|\bdhc\b|fancl|防曬|日焼け|anessa|安耐曬|allie|biore|蜜妮|面膜|フェイスマスク|化妝水|化粧水|乳液|洗面乳|洗顏|卸妝|護唇|睫毛|眉筆|唇膏|口紅|粉底|canmake|\bkate\b|cezanne|curel|珂潤|hadalabo|肌研|melano|minon|洗髮|潤髮|護髮|牙膏|牙刷|ora2|入浴劑|泡澡|バブ|救心|曼秀雷敦|小林製藥/],
  beauty: ['專櫃美妝・精品', /專櫃|百貨|香水|perfume|\bedp\b|\bedt\b|skii|sk-ii|shiseido|資生堂|cledepeau|肌膚之鑰|cosmedecorte|黛珂|decorte|pola|albion|suqqu|lunasol|addiction|rmk|dior|chanel|香奈兒|ysl|hermes|愛馬仕|gucci|louisvuitton|prada|coach|jomalone|diptyque|包包|皮夾|錢包|伴手禮|禮盒/],
  electronics: ['家電・3C', /相機|鏡頭|camera|canon|nikon|fujifilm|富士|instax|拍立得|底片|sony|panasonic|國際牌|吹風機|美容儀|電動牙刷|刮鬍刀|耳機|headphone|イヤホン|手錶|casio|gshock|g-shock|seiko|citizen|switch|任天堂|nintendo|ps5|playstation|遊戲|電子鍋|炊飯|象印|zojirushi|虎牌|膳魔師|thermos|保溫|吸塵器|空氣清淨|dyson|\brefa\b|yaman|鋼彈|gundam|ガンプラ|模型|公仔|玩具|扭蛋/],
  stationery: ['文具・雜貨', /文具|原子筆|鋼筆|鉛筆|自動筆|螢光筆|筆記本|手帳|hobonichi|ほぼ日|貼紙|紙膠帶|膠帶|印章|橡皮擦|pilot|百樂|zebra|斑馬|三菱鉛筆|kokuyo|國譽|midori|traveler|便當盒|水壺|馬克杯|廚具|刀具|菜刀|雨傘|折傘|wpc|行李箱|旅行收納|手工藝|吊飾|kitty|sanrio|三麗鷗|sumikko|角落生物/],
  outdoor: ['戶外・露營', /露營|登山|戶外|camp|outdoor|horinishi|ほりにし|堀西|snowpeak|coleman|logos|captainstag|montbell|northface|北臉|columbia|帳篷|睡袋|焚火|chums|\bkeen\b|salomon|釣魚/],
  sports: ['運動用品', /運動|慢跑|跑鞋|球鞋|球衣|棒球|足球|籃球|羽球|網球|高爾夫|golf|yonex|mizuno|美津濃|asics|亞瑟士|adidas|愛迪達|nike|puma|underarmour|speedo|泳衣|泳鏡/],
  shoes: ['鞋子', /鞋|靴|sneaker|スニーカー|nike|adidas|愛迪達|newbalance|converse|\bvans\b|puma|asics|hoka|reebok|crocs|timberland|drmartens|\bus ?\d|\b\d{2}(\.5)?cm/],
  food: ['零食・調味料', /零食|餅乾|巧克力|糖果|軟糖|泡麵|調味|醬油|醬料|高湯|咖喱|咖哩|咖啡|coffee|茶包|抹茶|堅果|spice|スパイス|horinishi|ほりにし|堀西|調味粉|kaldi|カルディ|果醬|kitkat|calbee|梅酒|威士忌|whisky|清酒|日本酒/],
  donki: ['綜合雜貨', /零食|餅乾|巧克力|軟糖|泡麵|調味|藥妝|藥|面膜|防曬|酒|whisky|horinishi|ほりにし|堀西|kitkat|公仔|玩具|吊飾|行李箱|驚安/],
  pokemon: ['寶可夢', /寶可夢|皮卡丘|pokemon|pok[eé]mon|ポケモン|ピカチュウ|伊布/],
  apple: ['Apple', /iphone|ipad|airpods|macbook|applewatch|airtag|magsafe/],
  onitsuka: ['Onitsuka Tiger', /onitsuka|鬼塚|鬼冢|オニツカ|mexico66/]
};
// main：主打（排前面）；alt：也可能有賣；own：若清單裡已有同一家店，改用你填過的資料
var LIST = [
  {name: 'Pokémon Center 名古屋', main: ['pokemon'], own: /pok[eé]mon|寶可夢|ポケモン/i, hours: '10:00–20:00', address: '名古屋市中區榮3-29-1 名古屋PARCO 東館2F', q: 'ポケモンセンターナゴヤ'},
  {name: 'Apple 名古屋榮', main: ['apple'], own: /^apple/i, hours: '10:00–21:00', address: '名古屋市中區榮3-17-15', q: 'Apple 名古屋栄'},
  {name: 'Onitsuka Tiger 名古屋', main: ['onitsuka'], own: /onitsuka|鬼塚|鬼冢/i, hours: '11:00–20:00', address: '名古屋市中村區名駅4-8-18 1–2F', q: 'オニツカタイガー名古屋'},
  {name: '松本清 中日大樓店', main: ['drug'], own: /松本清|マツモトキヨシ|matsu(moto)?kiyo/i, hours: '10:00–22:30', address: '名古屋市中區榮4-1-1', q: 'マツモトキヨシ 中日ビル店'},
  {name: '松本清 名駅中央郵便局前店', main: ['drug'], own: /松本清.*(名駅|名站|車站)/i, hours: '平日 9:00–22:30，週末假日 11:00–22:30', address: '名古屋市中村區名駅2-45-19', q: 'マツモトキヨシ 名駅中央郵便局前店'},
  {name: 'Alpen NAGOYA（運動・戶外）', main: ['outdoor', 'sports'], alt: ['shoes'], own: /alpen|アルペン/i, hours: '10:00–21:00', address: '名古屋市中區榮3-18-1 Nadya Park', q: 'Alpen NAGOYA'},
  {name: 'ABC-MART GRAND STAGE 名古屋榮', main: ['shoes'], own: /abc.?mart/i, hours: '10:00–21:00', address: '名古屋市中區榮3-27-17', q: 'ABC-MART GRAND STAGE 名古屋栄店'},
  {name: 'KALDI 咖樂迪 Sakaechika', main: ['food'], own: /kaldi|カルディ|咖樂迪/i, hours: '10:00–21:00', address: '名古屋市中區榮3-4-6先 Sakaechika 地下街', q: 'カルディコーヒーファーム サカエチカ店'},
  {name: 'BIC CAMERA 名古屋駅西店', main: ['electronics'], own: /bic.?camera|ビックカメラ/i, hours: '10:00–21:00', address: '名古屋市中村區椿町6-9', q: 'ビックカメラ 名古屋駅西店'},
  {name: 'Hands 名古屋店', main: ['stationery'], alt: ['beauty'], own: /hands|ハンズ/i, hours: '10:00–20:00', address: '名古屋市中村區名駅1-1-4 JR名古屋高島屋 5–10F', q: 'ハンズ名古屋店'},
  {name: '榮 LOFT', main: ['stationery'], own: /loft|ロフト/i, hours: '10:00–20:00', address: '名古屋市中區榮3-4-5 SAKAE NOVA 3–6F', q: '栄ロフト'},
  {name: '松坂屋 名古屋店', main: ['beauty'], own: /松坂屋/, hours: '1–3樓 10:00–20:00，4樓以上 10:00–19:00', address: '名古屋市中區榮3-16-1', q: '松坂屋名古屋店'},
  // 沒有查證到官網資料，只在清單裡已填過這家店時才推薦
  {name: '', ownOnly: true, main: ['donki'], own: /唐吉|吉軻德|吉訶德|激安|驚安|ドンキ|ドン・キホーテ|donki/i}
];

function norm(s) { s = String(s || '').toLowerCase(); return (s.normalize ? s.normalize('NFKC') : s).replace(/[\s._・\-—'’]/g, ''); }
// 店名去掉「名古屋、榮、店」之類的字，剩下的就是品牌
function brand(store) { return norm(store).replace(/nagoya|sakae|store|shop|station|名古屋|名駅|栄|榮|店/g, ''); }
function mapSearch(q) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q); }

// 回傳最多 4 間：[{name, why, hours, address, map, mine}]
function suggest(product, savedStores, usedNames) {
  var p = norm(product); if (p.length < 2) return [];
  var saved = savedStores || {}, names = Object.keys(saved), out = [], seen = {};
  (usedNames || []).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
  function add(name, why, info, mine, score) {
    if (seen[name]) return;
    seen[name] = 1;
    out.push({name: name, why: why, hours: info.hours || '', address: info.address || '', map: info.map || '', mine: mine, score: score});
  }
  names.forEach(function (n) {
    var b = brand(n);
    if (b.length >= 3 && p.indexOf(b) >= 0) add(n, '品牌相同，清單裡已有這家店', saved[n] || {}, true, 4);
  });
  var hit = {};
  // 英文短字要整個字相符，所以同時比對原文與去空白的寫法
  var raw = String(product).toLowerCase();
  Object.keys(KINDS).forEach(function (k) { if (KINDS[k][1].test(p) || KINDS[k][1].test(raw)) hit[k] = 1; });
  LIST.forEach(function (s) {
    var kind = s.main.filter(function (k) { return hit[k]; })[0], score = 2;
    if (!kind) { kind = (s.alt || []).filter(function (k) { return hit[k]; })[0]; score = 1; }
    if (!kind) return;
    if (kind === 'pokemon' || kind === 'apple' || kind === 'onitsuka') score = 3;
    var why = '通常有賣' + KINDS[kind][0];
    var mine = names.filter(function (n) { return s.own.test(n); })[0];
    if (mine) add(mine, why + '，清單裡已有這家店', saved[mine] || {}, true, score + 0.5);
    else if (!s.ownOnly) add(s.name, why, {hours: s.hours, address: s.address, map: mapSearch(s.q)}, false, score);
  });
  return out.sort(function (a, b) { return b.score - a.score; }).slice(0, 4);
}
return {suggest: suggest, mapSearch: mapSearch, checked: CHECKED};
})();
