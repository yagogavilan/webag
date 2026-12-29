/* Webag - apresentações v4.1: telas do app e do painel (um estado por celular), links e navegação do deck.
   Roteiro: docs/marketing/roteiro-apresentacoes-v4-1.md. Sem rede; independe de v4.js.
   No HTML: <div class="dev" data-screen="nome" data-go="chave:#slide" data-opt="x"> vira um celular;
   o elemento [data-t="chave"] da tela recebe o anel e o link. */
(function () {
  'use strict';

  var DIR = 'assets-v4/';
  var CFG = { nome: 'Yago', whatsapp: '', qrWhatsapp: '', instagram: '', fraseMercadoria: '', flags: { mostrarComissao: true, testeFechado: true, instagramConfirmado: false } };
  var ITEM = 'Vestido floral';
  var NOTICE = 'Chegaram vestidos novos. Venha ver.';
  var BELLA = [
    { n: ITEM, p: 70, o: 100, img: 'prod-bella-moda-1.jpg', q: 5, pos: '50% 30%' },
    { n: 'Blusa de botão', p: 50, img: 'prod-bella-moda-2.jpg', q: 8 },
    { n: 'Calça jeans', p: 100, img: 'prod-bella-moda-3.jpg', q: 4 },
    { n: 'Bolsa caramelo', p: 120, img: 'prod-bella-moda-4.jpg', q: 2 }
  ];
  var OFFERS = [
    { n: ITEM, p: 70, o: 100, s: 'Bella Moda Ateliê', img: 'prod-bella-moda-1.jpg' },
    { n: 'Urso de pelúcia', p: 60, o: 80, s: 'Pequeno Mundo Brinquedos', img: 'prod-pequeno-mundo-4.jpg' },
    { n: 'Tênis branco', p: 120, o: 150, s: 'Passo Certo Calçados', img: 'prod-passo-certo-1.jpg' },
    { n: 'Jogo de panelas', p: 180, o: 200, s: 'Lar & Cia Utilidades', img: 'prod-lar-e-cia-1.jpg' }
  ];

  function all(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function brl(v) { return 'R$ ' + v.toFixed(2).replace('.', ','); }
  function price(v) { var p = v.toFixed(2).split('.'); return '<span class="pr"><small>R$</small>' + p[0] + '<sup>,' + p[1] + '</sup></span>'; }
  function off(p, o) { return '<span class="off">-' + Math.round((1 - p / o) * 100) + '%</span>'; }
  function ph(file, pos) {
    return '<span class="ph"><img src="' + DIR + esc(file) + '" alt="" draggable="false"' + (pos ? ' style="object-position:' + pos + '"' : '') + '></span>';
  }

  /* ---------- arte de categoria (mesma família do app) ---------- */
  function mix(h, t, k) {
    var a = parseInt(h.slice(1), 16), b = parseInt(t.slice(1), 16);
    function c(s) { return Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k); }
    return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1);
  }
  function tones(c) {
    var a = parseInt(c.slice(1), 16), L = (0.2126 * ((a >> 16) & 255) + 0.7152 * ((a >> 8) & 255) + 0.0722 * (a & 255)) / 255;
    if (L < 0.2) return [mix(c, '#000000', 0.45), mix(c, '#FFFFFF', 0.16)];
    if (L > 0.82) return [mix(c, '#1C1721', 0.11), '#FFFFFF'];
    return [mix(c, '#1C1721', 0.24), mix(c, '#FFFFFF', 0.3)];
  }
  var TK = { b: 'var(--b)', s: 'var(--s)', h: 'var(--h)', x: '#C02EF0', g: 'rgba(28,23,33,.16)', k: '#2C2632', w: '#FFFFFF', m: '#C9A24A', v: '#4A6630', vl: '#6E8F47' };
  function oP(t, d, sw) { return '<path d="' + d + '" style="fill:' + TK[t] + ';stroke:' + TK[t] + '" stroke-width="' + (sw || 5) + '" stroke-linejoin="round"/>'; }
  function oL(t, d, w) { return '<path d="' + d + '" style="fill:none;stroke:' + TK[t] + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function oR(t, x, y, w, h, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" style="fill:' + TK[t] + '"/>'; }
  function oC(t, cx, cy, r) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" style="fill:' + TK[t] + '"/>'; }
  function oE(t, cx, cy, rx, ry, rot) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '"' + (rot ? ' transform="rotate(' + rot + ' ' + cx + ' ' + cy + ')"' : '') + ' style="fill:' + TK[t] + '"/>'; }
  function oG(rx) { return oE('g', 100, 184, rx, 7); }
  var OBJ = {
    tee: oG(60) + oP('s', 'M82 34Q100 25 118 34Q100 54 82 34Z') + oP('b', 'M82 34L58 42L22 78L42 100L60 84V172H140V84L158 100L178 78L142 42L118 34Q100 54 82 34Z') + oP('s', 'M142 42L178 78L158 100L140 84Z') + oL('h', 'M84 37Q100 57 116 37', 4) + oL('s', 'M64 165H136', 2.5),
    sneaker: oG(80) + oR('k', 16, 160, 170, 16, 8) + oR('w', 16, 144, 170, 22, 10) + oP('b', 'M24 146Q22 128 46 122L90 108L116 84Q128 76 144 80L160 86Q176 92 178 110L182 146Z') + oP('h', 'M110 92L120 70Q126 64 132 70L128 86Z') + oP('s', 'M24 146Q22 128 46 122L56 120Q48 134 52 146Z') + oL('x', 'M104 118L122 115', 6) + oL('x', 'M90 129L132 123', 6) + oL('x', 'M100 139L126 135', 6),
    perfume: oG(52) + oR('m', 88, 56, 24, 22, 4) + oP('b', 'M68 76H132L146 92V164Q146 174 136 174H64Q54 174 54 164V92Z') + oP('s', 'M132 76L146 92V164Q146 174 136 174H130V90Z') + oR('w', 76, 108, 46, 40, 5) + oR('s', 84, 118, 30, 6, 3) + oR('k', 80, 26, 40, 34, 9),
    phones: oG(70) + oL('b', 'M44 114V98A56 56 0 0 1 156 98V114', 14) + oL('s', 'M70 63A46 46 0 0 1 130 63', 7) + oR('s', 37, 94, 14, 24, 5) + oR('s', 149, 94, 14, 24, 5) + oR('b', 26, 108, 42, 68, 19) + oR('b', 132, 108, 42, 68, 19) + oR('k', 62, 114, 14, 56, 7) + oR('k', 124, 114, 14, 56, 7),
    vase: oG(54) + oL('v', 'M100 58Q97 38 86 22', 3) + oL('v', 'M100 58Q104 36 118 24', 3) + oL('v', 'M100 58V30', 3) + oE('vl', 84, 26, 8, 16, -35) + oE('v', 120, 28, 8, 16, 35) + oE('vl', 100, 24, 7, 14) + oR('s', 76, 52, 48, 13, 5) + oP('b', 'M84 65H116V74Q152 92 150 132Q148 170 122 174H78Q52 170 50 132Q48 92 84 74Z') + oL('s', 'M56 116Q100 128 144 116', 3),
    racao: oG(66) + oP('b', 'M48 48H152L160 166Q160 174 152 174H48Q40 174 40 166Z') + oP('s', 'M143 48H152L160 166Q160 174 152 174H150Z') + oP('s', 'M46 28H154V46H46Z') + oC('w', 100, 112, 34) + oE('s', 100, 122, 13, 11) + oC('s', 84, 106, 6) + oC('s', 94, 97, 6) + oC('s', 106, 97, 6) + oC('s', 116, 106, 6),
    teddy: oG(58) + oC('b', 66, 40, 18) + oC('b', 134, 40, 18) + oC('s', 66, 40, 8) + oC('s', 134, 40, 8) + oE('b', 100, 134, 46, 42) + oE('b', 54, 124, 14, 26, 30) + oE('b', 146, 124, 14, 26, -30) + oE('s', 68, 168, 20, 14) + oE('s', 132, 168, 20, 14) + oC('b', 100, 70, 42) + oE('w', 100, 84, 20, 15) + oE('k', 100, 77, 8, 6) + oC('k', 84, 62, 5) + oC('k', 116, 62, 5) + oL('k', 'M92 90Q100 97 108 90', 3) + oE('h', 100, 138, 24, 24)
  };
  var CATS = [['Moda', 'tee', '#F2EFE9'], ['Calçados', 'sneaker', '#4E6E91'], ['Casa', 'vase', '#D99A3D'], ['Pet', 'racao', '#D2553A'], ['Eletrônicos', 'phones', '#5A6470'], ['Beleza', 'perfume', '#D99A3D'], ['Brinquedos', 'teddy', '#C8945A']];
  function art(k, c) { var t = tones(c); return '<svg viewBox="0 0 200 200" aria-hidden="true" style="--b:' + c + ';--s:' + t[0] + ';--h:' + t[1] + '"><use href="#o-' + k + '"/></svg>'; }
  function artDefs() {
    return '<svg class="defs" aria-hidden="true"><defs>' + Object.keys(OBJ).map(function (k) { return '<symbol id="o-' + k + '" viewBox="0 0 200 200" overflow="visible">' + OBJ[k] + '</symbol>'; }).join('') + '</defs></svg>';
  }

  var ICONS = {
    back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', chev: '<path d="M6 9l6 6 6-6"/>',
    arrow: '<path d="M4 12h15M13 5l7 7-7 7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    heart: '<path d="M12 20S3.5 15 3.5 8.8C3.5 6.2 5.5 4.5 7.8 4.5c1.8 0 3.3 1 4.2 2.6.9-1.6 2.4-2.6 4.2-2.6 2.3 0 4.3 1.7 4.3 4.3C20.5 15 12 20 12 20z"/>',
    share: '<circle cx="6" cy="12" r="2.6"/><circle cx="17" cy="5.5" r="2.6"/><circle cx="17" cy="18.5" r="2.6"/><path d="M8.3 10.8l6.4-4M8.3 13.2l6.4 4"/>',
    bag: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    pin: '<path d="M12 21s6.5-5.8 6.5-11a6.5 6.5 0 0 0-13 0c0 5.2 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2"/>',
    sliders: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="8.5" cy="17" r="2.3"/>',
    ticket: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M9 15l6-6M9.5 9.5h.1M14.5 14.5h.1"/>',
    down: '<path d="M12 4v15M6 13l6 6 6-6"/>',
    home: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M9 15q3 2 6 0"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>',
    grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    truck: '<path d="M2 6h11v10H2zM13 9h5l3 3.5V16h-8"/><circle cx="6" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    box: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    swap: '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>'
  };
  function ic(name, fill) {
    return '<svg class="i" viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  function sym(color, eye) {
    return '<svg class="sym" viewBox="0 0 160 104" aria-hidden="true"><g fill="' + color + '"><rect x="24" y="34" width="23" height="14" rx="7"/><rect x="0" y="62" width="49" height="14" rx="7"/><rect x="18" y="90" width="34" height="14" rx="7"/><polygon points="67,43 145,43 133,95 72,95" stroke="' + color + '" stroke-width="18" stroke-linejoin="round"/></g><path d="M80 42A26 30 0 0 1 132 42" fill="none" stroke="' + color + '" stroke-width="14"/><circle cx="80" cy="52" r="5" fill="' + eye + '"/><circle cx="132" cy="52" r="5" fill="' + eye + '"/></svg>';
  }

  /* ---------- peças comuns ---------- */
  function sb(cls) { return '<div class="sb ' + (cls || '') + '"><span>9:41</span><i></i></div>'; }
  function hd(title) { return '<div class="hd"><span class="ib soft">' + ic('back') + '</span><b>' + title + '</b></div>'; }
  function btn(label, key, cls) { return '<span class="btn ' + (cls || '') + '"' + (key ? ' data-t="' + key + '"' : '') + '>' + label + '</span>'; }
  function tabbar() {
    return '<div class="tabbar"><span class="on">' + ic('home') + 'Início</span><span>' + ic('search') + 'Buscar</span><span>' + ic('receipt') + 'Pedidos</span><span>' + ic('user') + 'Conta</span></div>';
  }
  function cards(list) {
    return '<div class="grid">' + list.map(function (p) {
      return '<div class="pc"><div class="pic">' + ph(p.img, p.pos) + '</div><div class="p">' + price(p.p) + (p.o ? off(p.p, p.o) : '') + '</div><b>' + p.n + '</b></div>';
    }).join('') + '</div>';
  }
  function cover(fav, h) {
    return '<div class="cover" style="height:' + h + 'px">' + ph('loja-bella-moda.jpg', '50% 44%') + '<div class="acts"><span class="ib">' + ic('back') + '</span><span class="sp"></span><span class="ib' + (fav ? ' fav' : '') + '">' + ic('heart', fav) + '</span><span class="ib">' + ic('share') + '</span></div><span class="logo">BM</span></div>' +
      '<div class="sinfo"><h3>Bella Moda Ateliê</h3><div class="open">Aberta</div></div>';
  }

  /* ---------- telas do app do cliente ---------- */
  var SCREENS = {
    home: function () {
      return sb('roxo') +
        '<div class="hero"><div class="top">' + sym('#fff', '#C02EF0') + '<div class="addr">' + ic('pin') + '<span>Rua Exemplo, 100</span>' + ic('chev') + '</div><span class="ib ink">' + ic('bag') + '</span></div><div class="srch">' + ic('search') + 'Buscar produtos e lojas</div></div>' +
        '<div class="banner">' + ph('loja-bella-moda.jpg', '50% 46%') + '<em>Novidades na Bella Moda</em></div>' +
        '<div class="cats">' + CATS.map(function (c, i) { return '<span class="cat' + (i === 0 ? ' ink' : '') + '"' + (i === 0 ? ' data-t="moda"' : '') + '><i>' + art(c[1], c[2]) + '</i>' + c[0] + '</span>'; }).join('') + '</div>' +
        '<div class="cuts"><span>' + ic('sliders') + 'Filtros</span><span data-t="discounts">' + ic('ticket') + 'Maiores<br>descontos</span><span>' + ic('down') + 'Menor<br>preço</span><span>' + ic('heart') + 'Favoritas</span></div>' +
        '<div class="sech">Lojas perto de você</div>' +
        '<div class="near">' + ph('loja-passo-certo.jpg', '50% 45%') + '<b>Passo Certo Calçados</b></div>' + tabbar();
    },
    results: function () {
      return sb() + '<div class="hd"><span class="ib soft">' + ic('back') + '</span><span class="search2">' + ic('search') + 'Maiores descontos</span></div>' +
        '<div class="seltabs"><span class="on">Produtos (4)</span><span>Lojas (4)</span></div>' +
        '<div class="rows">' + OFFERS.map(function (p, i) {
          return '<div class="row"' + (i === 0 ? ' data-t="row"' : '') + '><span class="pic">' + ph(p.img, i === 0 ? '50% 35%' : '') + '</span><div class="tx"><b>' + p.n + '</b><span class="st">' + esc(p.s) + '</span>' + price(p.p) + '<div class="de"><s class="old">' + brl(p.o) + '</s>' + off(p.p, p.o) + '</div></div></div>';
        }).join('') + '</div>';
    },
    product: function () {
      var p = BELLA[0];
      return sb() +
        '<div class="stage">' + ph(p.img, '50% 25%') + '<div class="acts"><span class="ib" data-t="back">' + ic('back') + '</span><span class="ib">' + ic('heart') + '</span></div></div>' +
        '<div class="sheet"><div class="price">' + price(p.p) + '<s class="old">' + brl(p.o) + '</s>' + off(p.p, p.o) + '</div><h3>' + p.n + '</h3>' +
        '<div class="smini"><span class="logo s">BM</span><b>Bella Moda Ateliê</b><span class="lk">Ver loja</span></div>' +
        '<div class="vars"><b>Tamanho</b><div class="o"><span>P</span><span class="sel">M</span><span class="no">G</span></div></div></div>' +
        '<div class="foot"><div class="cta2"><span class="qty">−<span>1</span>+</span>' + btn('Adicionar · ' + brl(p.p)) + '</div></div>';
    },
    store: function () {
      return sb() + cover(false, 190) + cards(BELLA);
    },
    storenews: function () {
      return sb() + cover(false, 150) +
        '<div class="news mini"><small>Novidade · hoje</small><p>' + NOTICE + '</p></div>' + cards(BELLA);
    },
    follow: function () {
      return sb() + cover(true, 180) +
        '<div class="follow"><div class="tx"><b>Receber novidades e promoções desta loja</b><span>A loja vê seu primeiro nome e seu bairro</span></div><span class="sw"></span></div>' +
        cards(BELLA.slice(0, 2));
    },
    notice: function () {
      return sb() + '<div class="hd"><span class="ib soft">' + ic('back') + '</span><b class="grow">Bella Moda Ateliê</b><span class="ib soft fav">' + ic('heart', true) + '</span></div>' +
        '<div class="news" data-t="news"><small>Novidade · hoje</small><p>' + NOTICE + '</p><div class="pic">' + ph(BELLA[0].img, '50% 30%') + '</div></div>' +
        cards(BELLA.slice(1, 3));
    },
    cart: function () {
      var p = BELLA[0];
      return sb() + hd('Sacola') +
        '<div class="pad grow"><div class="between"><b>Bella Moda Ateliê</b><span class="lk">Ver loja</span></div>' +
        '<div class="item"><div class="pic">' + ph(p.img, '50% 25%') + '</div><div class="tx"><b>' + p.n + '</b><div class="mut">Tamanho: M</div><div class="between" style="margin-top:10px"><span class="qty">−<span>1</span>+</span>' + price(p.p) + '</div></div></div></div>' +
        '<div class="foot"><div class="test">Período de teste: nada será cobrado.</div><div class="sum t"><span>Total</span><span>R$ 75,00</span></div>' + btn('Revisar pedido') + '</div>';
    },
    confirmed: function () {
      var p = BELLA[0];
      return sb() +
        '<div class="pad grow" style="gap:12px;padding:8px 22px 14px"><span class="ok">' + ic('check') + '</span><h4>Pedido<br>enviado.</h4><p class="mut" style="font:700 19px/24px var(--txt)">A loja ainda vai aceitar.</p>' +
        '<div class="item" style="margin-top:6px"><div class="pic">' + ph(p.img, '50% 30%') + '</div><div class="tx"><b>1 item · ' + p.n + '</b><div class="mut">R$ 75,00 · teste, nada será cobrado</div></div></div></div>' +
        '<div class="foot">' + btn('Acompanhar pedido', 'track') + btn('Voltar ao início', '', 'txt') + '</div>';
    },
    order: function (opt) {
      var n = opt === '2' ? 2 : 3;
      var titles = ['Pedido confirmado', 'A loja está separando seu pedido', 'A loja está levando o seu pedido', 'Pedido entregue'];
      var names = ['Confirmado', 'Separando', 'A caminho', 'Entregue'];
      var keys = ['', '', '', 'delivered'];
      var tl = '<ul class="tl">' + titles.map(function (t, i) {
        var k = i + 1, cls = k < n ? 'done' : (k === n ? 'now' : '');
        return '<li class="' + cls + '"' + (keys[i] ? ' data-t="' + keys[i] + '"' : '') + '><i>' + (cls === 'done' ? ic('check') : '') + '</i>' + t + '</li>';
      }).join('') + '</ul>';
      return sb() + hd('Seu pedido') +
        '<div class="ohead"><h4>' + titles[n - 1] + '</h4><p>Etapa ' + n + ' de 4 · ' + names[n - 1] + '</p><div class="segs">' +
        [1, 2, 3, 4].map(function (k) { return '<i class="' + (k <= n ? 'on' : '') + '"></i>'; }).join('') + '</div></div>' +
        '<div class="pad grow" style="padding-top:14px">' + tl +
        '<div class="box mini-item"><span class="pic">' + ph(BELLA[0].img, '50% 35%') + '</span><div><b>1 item · ' + ITEM + '</b><span class="mut">Bella Moda Ateliê</span></div></div>' +
        '<div class="box"><b>Endereço de entrega</b><span class="mut">Rua Exemplo, 100</span></div>' +
        '<span class="grow"></span>' + btn(ic('chat') + 'Falar com a loja', '', 'sec') + '<span style="height:8px"></span></div>';
    },
    checkout: function () {
      return sb() + hd('Revisar pedido') +
        '<div class="pad grow"><div class="note">Período de teste: nada será cobrado</div>' +
        '<div class="lab">Como você quer receber?</div><div class="seg"><span class="on">Entrega</span><span data-t="pickup">Retirada</span></div>' +
        '<div class="box between"><b>Rua Exemplo, 100</b><span class="lk">Trocar</span></div>' +
        '<div class="box mini-item"><span class="pic">' + ph(BELLA[0].img, '50% 35%') + '</span><div><b>' + ITEM + '</b><span class="mut">Tamanho: M</span></div></div>' +
        '<div class="box"><b>Resumo</b><div class="sum"><span>Itens</span><span>R$ 70,00</span></div><div class="sum"><span>Entrega</span><span>R$ 5,00</span></div><div class="sum t"><span>Total</span><span>R$ 75,00</span></div></div></div>' +
        '<div class="foot">' + btn('Fazer pedido') + '</div>';
    },

    /* ---------- telas do painel do lojista ---------- */
    pnew: function () {
      return panel('Pedidos', 'Pedidos',
        orderTabs() +
        '<div class="grp">Novos <small>(1)</small></div>' +
        '<div class="oc"><div class="badges"><span class="bd info">Aguardando você</span><span class="bd">' + ic('truck') + 'Entrega pela loja</span><span class="bd warn">Pedido de teste: não cobrar</span></div>' +
        '<span class="it" data-t="item">1 item · ' + ITEM + '</span><span class="tot">R$ 75,00</span>' + btn('Aceitar pedido', '', 'lm') + btn('Recusar', '', 'ol') + '</div>');
    },
    pprep: function () {
      return panel('Pedidos', 'Pedidos',
        orderTabs() +
        '<div class="grp">Em preparo <small>(1)</small></div>' +
        '<div class="oc light"><div class="badges"><span class="bd info">Em separação</span><span class="bd">' + ic('truck') + 'Entrega pela loja</span><span class="bd warn">Pedido de teste: não cobrar</span></div>' +
        '<span class="it">1 item · ' + ITEM + '</span><span class="tot">R$ 75,00</span>' + btn('Saiu para entrega', 'dispatch') + '</div>' +
        '<div class="grp zero">Novos <small>(0)</small></div><div class="grp zero">A entregar <small>(0)</small></div>');
    },
    paste: function () {
      return panel('', 'Produtos',
        '<h5>Adicionar vários produtos</h5>' + etapas(0) + '<span class="lbl">Cole sua lista, uma linha por produto</span>' +
        '<div class="ta list">' + BELLA.map(function (p) { return '<p>' + p.n + ' ' + p.p.toFixed(2).replace('.', ',') + ' - ' + p.q + ' un</p>'; }).join('') + '</div>' +
        '<span class="hint">4 linhas · até 100 por vez. Pode colar direto do WhatsApp.</span>' + btn('Ler a lista'), true);
    },
    preview: function () {
      return panel('', 'Produtos',
        '<h5>Revisar a lista</h5>' + etapas(1) + '<span class="lbl">4 linhas lidas: 4 prontas</span>' +
        BELLA.map(function (p) {
          return '<div class="kcard"><div class="between"><b>' + p.n + '</b><span class="okt">' + ic('check') + 'Pronta</span></div><div class="between v"><span>Quantidade ' + p.q + '</span><em>' + brl(p.p) + '</em></div></div>';
        }).join('') + btn('Criar 4 rascunhos'), true);
    },
    products: function () {
      return panel('Produtos', 'Produtos',
        '<div class="chips"><span class="on">Todos</span><span>Vendendo</span><span>Pausados</span></div>' +
        BELLA.map(function (p) {
          return '<div class="prow"><span class="thumb">' + ph(p.img, p.pos) + '</span><div class="tx"><b>' + p.n + '</b>' + price(p.p) + '<span class="sell">Vendendo · ' + p.q + ' un</span></div><span class="sw"></span></div>';
        }).join(''));
    },
    send: function () {
      var meters = [['Hoje', 1], ['Esta semana', 2], ['Este mês', 8]];
      return panel('Novidades', 'Mais',
        '<div class="ptabs"><span class="on">Enviar</span><span>Quem ativou</span><span>Enviadas</span></div>' +
        '<div class="meters">' + meters.map(function (m) { return '<div><b>' + m[0] + '</b>0 de ' + m[1] + '</div>'; }).join('') + '</div>' +
        '<span class="lbl">Texto da novidade</span><div class="ta">' + NOTICE + '</div>' +
        '<div class="shot">' + ph(BELLA[0].img, '50% 30%') + '</div>' +
        '<span class="ck"><i>' + ic('check') + '</i>O que eu anuncio é oferta e vou cumprir.</span>' + btn('Enviar para 8 clientes', 'send'));
    },
    finance: function () {
      var show = CFG.flags.mostrarComissao;
      return panel('Financeiro', 'Mais',
        '<div class="chips"><span>Hoje</span><span>7 dias</span><span class="on">30 dias</span><span>Este mês</span></div>' +
        '<div class="ptabs"><span class="on">Resumo</span><span data-t="statement">Extrato</span></div>' +
        '<div class="between"><div class="grp">Vendas do teste</div></div><span class="bd warn">Simulada, não cobrada</span>' +
        '<div class="kpi"><small>' + (show ? 'Resultado simulado' : 'Vendas (produtos)') + '</small><b>' + (show ? 'R$ 68,00' : 'R$ 70,00') + '</b><span>1 pedido entregue</span></div>' +
        '<div class="dl"><span>Vendas (produtos)</span><span>R$ 70,00</span><span>Entrega da loja</span><span>R$ 5,00</span>' +
        (show ? '<span>Comissão Webag (simulada)</span><span>- R$ 7,00</span>' : '') + '</div>');
    }
  };
  function panel(title, active, body, noNav) {
    var items = [['home', 'Início'], ['receipt', 'Pedidos'], ['box', 'Produtos'], ['swap', 'Trocas'], ['grid', 'Mais']];
    var nav = '<div class="tabbar five">' + items.map(function (i) {
      return '<span class="' + (i[1] === active ? 'on' : '') + '"' + (i[1] === 'Pedidos' ? ' data-t="orders"' : '') + '>' + ic(i[0]) + i[1] + '</span>';
    }).join('') + '</div>';
    return sb('roxo') + '<div class="mh"><div class="top">' + sym('#fff', '#C02EF0') + '<span class="pill"><i></i>Bella Moda Ateliê <small>Aprovada</small></span></div>' + (title ? '<h3>' + title + '</h3>' : '') + '</div>' +
      '<div class="mcard"><div class="mbody"' + (noNav ? ' style="padding-bottom:26px"' : '') + '>' + body + '</div>' + (noNav ? '' : nav) + '</div>';
  }
  function orderTabs() {
    return '<div class="ptabs"><span class="on">Em andamento</span><span>Histórico</span></div><div class="sound"><span>' + ic('sound') + 'Som ligado</span><span>Sincronizado há 3 s</span></div>';
  }
  function etapas(on) {
    return '<div class="etapas">' + ['1. Colar', '2. Revisar', '3. Fotos'].map(function (l, i) { return '<span class="' + (i === on ? 'on' : '') + '">' + l + '</span>'; }).join('') + '</div>';
  }

  /* ---------- montagem ---------- */
  function linkInto(target, href) {
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    var a = el('a', 'hit');
    a.href = href;
    a.setAttribute('aria-label', 'Próximo slide');
    target.appendChild(a);
  }
  function buildPhones() {
    all('.dev[data-screen]').forEach(function (dev) {
      var name = dev.getAttribute('data-screen');
      dev.innerHTML = '<div class="phone"><div class="screen">' + SCREENS[name](dev.getAttribute('data-opt')) + '</div><i class="island"></i></div>';
      var go = dev.getAttribute('data-go');
      if (!go) return;
      var parts = go.split(':'), target = dev.querySelector('[data-t="' + parts[0] + '"]');
      if (target) linkInto(target, parts[1]);
    });
  }
  function waHref() {
    var d = String(CFG.whatsapp).replace(/\D/g, '');
    if (d.length <= 11) d = '55' + d;
    return 'https://wa.me/' + d + '?text=' + encodeURIComponent('quero testar');
  }
  function applyConfig(c) {
    if (c) {
      ['nome', 'whatsapp', 'qrWhatsapp', 'instagram', 'fraseMercadoria'].forEach(function (k) { if (c[k]) CFG[k] = c[k]; });
      Object.keys(CFG.flags).forEach(function (k) { if (c.flags && c.flags[k] !== undefined) CFG.flags[k] = !!c.flags[k]; });
    }
    var has = {
      mostrarComissao: CFG.flags.mostrarComissao,
      testeFechado: CFG.flags.testeFechado,
      zap: !!CFG.whatsapp,
      qr: !!CFG.qrWhatsapp,
      frase: !!CFG.fraseMercadoria,
      insta: !!(CFG.flags.instagramConfirmado && CFG.instagram)
    };
    all('[data-if]').forEach(function (n) {
      var f = n.getAttribute('data-if'), neg = f.charAt(0) === '!';
      if (neg) f = f.slice(1);
      if (has[f] === neg) n.parentNode.removeChild(n);
    });
    all('[data-cfg]').forEach(function (n) { n.textContent = CFG[n.getAttribute('data-cfg')]; });
    all('a[data-wa]').forEach(function (a) { a.href = waHref(); });
    all('a[data-insta]').forEach(function (a) { a.href = 'https://instagram.com/' + String(CFG.instagram).replace('@', ''); });
    all('img[data-qr]').forEach(function (img) { img.src = CFG.qrWhatsapp; });
  }
  function fill() {
    all('[data-img]').forEach(function (n) { n.innerHTML = ph(n.getAttribute('data-img'), n.getAttribute('data-pos')); });
    all('[data-ic]').forEach(function (n) { n.innerHTML = ic(n.getAttribute('data-ic')); });
    all('[data-sym]').forEach(function (n) { n.innerHTML = sym('#fff', '#C02EF0'); });
    buildPhones();
  }

  /* ---------- deck na tela ---------- */
  function deck() {
    var root = document.documentElement, box = document.querySelector('.deck'), slides = all('.deck > .slide'), cur = -1;
    var nav = el('div', 'nav');
    function button(label, icon, fn) {
      var b = el('button', '', ic(icon));
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.addEventListener('click', function (e) { e.stopPropagation(); fn(); });
      nav.appendChild(b);
      return b;
    }
    var prev = button('Voltar', 'back', function () { show(cur - 1); });
    var count = el('span');
    nav.appendChild(count);
    var next = button('Avançar', 'next', function () { show(cur + 1); });
    if (root.requestFullscreen) button('Tela cheia', 'full', function () {
      if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen();
    });
    document.body.appendChild(nav);
    function show(n) {
      if (n < 0 || n >= slides.length || n === cur) return;
      if (cur >= 0) slides[cur].classList.remove('on');
      cur = n;
      slides[n].classList.add('on');
      var bg = getComputedStyle(slides[n]).backgroundColor;
      root.style.background = document.body.style.background = bg;
      count.textContent = (n + 1) + ' / ' + slides.length;
      prev.disabled = n === 0;
      next.disabled = n === slides.length - 1;
    }
    function fit() {
      var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      root.style.setProperty('--s', s.toFixed(4));
      root.style.setProperty('--dx', Math.round((window.innerWidth - 1920 * s) / 2) + 'px');
      root.style.setProperty('--dy', Math.round((window.innerHeight - 1080 * s) / 2) + 'px');
    }
    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var onControl = e.target.closest && e.target.closest('button,a');
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !onControl)) show(cur + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') show(cur - 1);
      else if (e.key === 'Home') show(0);
      else if (e.key === 'End') show(slides.length - 1);
      else return;
      e.preventDefault();
    });
    var start = null, swiped = false;
    box.addEventListener('pointerdown', function (e) { swiped = false; start = e.pointerType !== 'mouse' ? { x: e.clientX, y: e.clientY } : null; });
    box.addEventListener('pointerup', function (e) {
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) { swiped = true; show(cur + (dx < 0 ? 1 : -1)); }
    });
    box.addEventListener('click', function (e) {
      if (swiped) { swiped = false; return; }
      var a = e.target.closest('a');
      if (a) {
        var href = a.getAttribute('href') || '';
        if (href.charAt(0) !== '#') return;
        e.preventDefault();
        slides.forEach(function (s, i) { if (s.id === href.slice(1)) show(i); });
        return;
      }
      show(cur + (e.clientX < window.innerWidth * 0.3 ? -1 : 1));
    });
    window.addEventListener('resize', fit);
    fit();
    var hash = (location.hash || '').slice(1), first = 0;
    slides.forEach(function (s, i) { if (s.id === hash) first = i; });
    show(first);
  }

  /* ---------- partida ---------- */
  function loadConfig() {
    if (window.__CONFIG) return Promise.resolve(window.__CONFIG);
    if (location.protocol === 'file:' || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch('config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function ready() {
    var waits = all('img').map(function (img) {
      if (img.complete) return Promise.resolve();
      return new Promise(function (ok) { img.onload = img.onerror = ok; });
    });
    if (document.fonts && document.fonts.load) {
      ['400 20px Figtree', '600 20px Figtree', '700 20px Figtree', '800 20px Figtree', '700 20px "Bricolage Grotesque"', '800 20px "Bricolage Grotesque"'].forEach(function (f) {
        waits.push(document.fonts.load(f).catch(function () {}));
      });
    }
    Promise.all(waits).then(function () { document.documentElement.setAttribute('data-ready', '1'); });
  }
  loadConfig().then(function (c) {
    document.body.insertAdjacentHTML('afterbegin', artDefs());
    applyConfig(c);
    fill();
    deck();
    var meta = document.querySelector('meta[name="marketing-slides"]');
    if (meta) meta.setAttribute('content', String(all('section.slide').length));
    ready();
  });
})();
