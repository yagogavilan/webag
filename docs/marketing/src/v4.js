/* Webag - apresentações v4: motor do deck, da simulação e das páginas do PDF. Sem rede; funciona abrindo o arquivo.
   Fonte dos textos: docs/marketing/roteiro-apresentacoes-v4.md (DEC-177: no PDF, uma página por toque, com link interno).
   1) elenco e imagens  2) arte e ícones  3) telas do app e do painel  4) simulação  5) páginas do PDF  6) deck
   Passo de simulação: {s: tela, st: estado que muda, c: legenda, t: alvo do toque (data-t), g:'swipe',
   f: [data-t que o enquadramento deve mostrar], dialog, toast, w: espera em ms}. */
(function () {
  'use strict';

  /* ===================== 1. dados ===================== */
  var DIR = 'assets-v4/';
  /* padrões iguais ao config.json (abrindo por file:// não dá para ler o arquivo) */
  var CFG = { nome: 'Yago', whatsapp: '', instagram: '@webag', qrWhatsapp: '', flags: { mostrarComissao: true, testeFechado: true, ctaLojaQueQuer: false, instagramConfirmado: false } };
  var ITEM = 'Vestido floral';
  var BELLA = [
    { n: ITEM, p: 70, o: 100, img: 'prod-bella-moda-1.jpg', q: 5 },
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
  var BANNERS = [
    { img: 'loja-bella-moda.jpg', t: 'Novidades na Bella Moda' },
    { img: 'loja-lar-e-cia.jpg', t: 'Casa arrumada' },
    { img: 'loja-patas-e-cia.jpg', t: 'Para o seu pet' }
  ];
  var NOTICE = 'Chegaram vestidos novos. Venha ver.';

  /* ===================== utilidades ===================== */
  var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var REDUCE = !!(reduceQuery && reduceQuery.matches);
  function all(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function brl(v) { return 'R$ ' + v.toFixed(2).replace('.', ','); }
  function price(v) { var p = v.toFixed(2).split('.'); return '<span class="pr"><small>R$</small>' + p[0] + '<sup>,' + p[1] + '</sup></span>'; }
  function off(p, o) { return Math.round((1 - p / o) * 100); }
  function ph(file, color, alt) {
    return '<span class="ph"' + (color ? ' style="--c:' + color + '"' : '') + '><i>' + esc(file) + '</i><img src="' + DIR + esc(file) + '" alt="' + esc(alt || '') + '" draggable="false" onerror="this.remove()"></span>';
  }

  /* ===================== 2. arte e ícones ===================== */
  /* Arte de categoria: mesma família de objetos do app (docs/prototipo/app-cliente-v3.html). */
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
    pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>', hand: '<path d="M9 12V5a1.500 1.500 0 0 1 3 0v5V8a1.500 1.500 0 0 1 3 0v3-1a1.500 1.500 0 0 1 3 0v4c0 4-2 7-6 7s-5-2-7-7c-.5-2 2-2.500 4 1"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/>',
    truck: '<path d="M2 6h11v10H2zM13 9h5l3 3.5V16h-8"/><circle cx="6" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    store: '<path d="M4 10v10h16V10M3 9l2-5h14l2 5c0 3-18 3-18 0z"/>',
    box: '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9z"/><path d="M4 7.500l8 4.500 8-4.500M12 12v9"/>',
    swap: '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.8.4-1 1-1 1.700M12 17h.1"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/>',
    flag: '<path d="M6 21V4h12l-2 4 2 4H6"/>',
    camera: '<path d="M4 8h4l1.500-2.500h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>'
  };
  function ic(name, cls, fill) {
    return '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  /* símbolo da marca (logo v4a): barras + sacola; "olhos" na cor do fundo */
  function sym(color, eye) {
    return '<svg class="sym" viewBox="0 0 160 104" aria-hidden="true"><g fill="' + color + '"><rect x="24" y="34" width="23" height="14" rx="7"/><rect x="0" y="62" width="49" height="14" rx="7"/><rect x="18" y="90" width="34" height="14" rx="7"/><polygon points="67,43 145,43 133,95 72,95" stroke="' + color + '" stroke-width="18" stroke-linejoin="round"/></g><path d="M80 42A26 30 0 0 1 132 42" fill="none" stroke="' + color + '" stroke-width="14"/><circle cx="80" cy="52" r="5" fill="' + eye + '"/><circle cx="132" cy="52" r="5" fill="' + eye + '"/></svg>';
  }

  /* ===================== 3a. app do cliente (360 x 640) ===================== */
  function stb(cls) { return '<div class="stb ' + (cls || '') + '"><span>9:41</span><i></i></div>'; }
  function wrap(cls, inner) { return '<div class="a ' + (cls || '') + '">' + inner + '</div>'; }
  function scr(inner) { return '<div class="sc"><div class="scc">' + inner + '</div></div>'; }
  function tabbar() {
    return '<div class="tabbar"><span class="on">' + ic('home') + 'Início</span><span>' + ic('search') + 'Buscar</span><span>' + ic('receipt') + 'Pedidos</span><span>' + ic('user') + 'Conta</span></div>';
  }
  function toast(html, low) { return '<div class="toast" data-t="toast" style="bottom:' + (low || 16) + 'px">' + html + '</div>'; }
  function hd(title) { return '<div class="hd"><span class="ib soft">' + ic('back') + '</span><b>' + title + '</b></div>'; }
  function btn(label, key, cls) { return '<span class="btn ' + (cls || '') + '"' + (key ? ' data-t="' + key + '"' : '') + '>' + label + '</span>'; }

  var APP = {
    home: function (st, step, prev) {
      var b = st.banner || 0, pb = prev.banner || 0;
      return wrap('', stb('brand-bg') + scr(
        '<div class="hero"><div class="hero-bg"></div><div class="hero-top">' + sym('#fff', '#C02EF0') + '<div class="addr" data-t="addr">' + ic('pin', 'pin') + '<span>Rua Exemplo, 100</span>' + ic('chev') + '</div><span class="ib ink">' + ic('bag') + '</span></div>' +
        '<div class="srch">' + ic('search') + 'Buscar produtos e lojas</div></div>' +
        '<div class="bwin" data-t="banner"><div class="btrack" style="transform:translateX(' + (-328 * b) + 'px)"' + (pb !== b ? ' data-from="translateX(' + (-328 * pb) + 'px)"' : '') + '>' +
        BANNERS.map(function (x, i) { return '<div class="bcard"' + (i === b ? ' data-t="slide"' : '') + '>' + ph(x.img, '#6A1580') + '<em>' + x.t + '</em></div>'; }).join('') + '</div></div>' +
        '<div class="dots" data-t="dots">' + BANNERS.map(function (x, i) { return '<i class="' + (i === b ? 'on' : '') + '"></i>'; }).join('') + ic('pause') + '</div>' +
        '<div class="cats" data-t="cats">' + CATS.map(function (c, i) { return '<span class="cat' + (i === 0 ? ' ink' : '') + '"><i>' + art(c[1], c[2]) + '</i>' + c[0] + '</span>'; }).join('') + '</div>' +
        '<div class="cuts" data-t="cuts"><span>' + ic('sliders') + 'Filtros</span><span data-t="sc-discounts">' + ic('ticket') + 'Maiores descontos</span><span>' + ic('down') + 'Menor preço</span><span>' + ic('heart') + 'Favoritas</span></div>' +
        '<div class="sech"><b>Lojas perto de você</b><span>Ver todas</span></div>' +
        '<div class="stc"><div class="cov">' + ph('loja-bella-moda.jpg', '#6A1580') + '</div><span class="ib">' + ic('heart') + '</span><span class="logo">BM</span><h3>Bella Moda Ateliê</h3><div class="meta">Novo · Moda</div><div class="meta">Entrega R$ 5,00</div></div>' +
        '<div class="stc"><div class="cov">' + ph('loja-passo-certo.jpg', '#2F4A6B') + '</div><span class="ib">' + ic('heart') + '</span><span class="logo">PC</span><h3>Passo Certo Calçados</h3><div class="meta">Novo · Calçados</div><div class="meta">Entrega R$ 5,00</div></div>') + tabbar());
    },
    results: function () {
      return wrap('', stb('') + '<div class="hd"><span class="ib soft">' + ic('back') + '</span><span class="search2">' + ic('search') + 'Maiores descontos</span></div>' +
        '<div class="tabs"><span class="on">Produtos (4)</span><span>Lojas (4)</span></div>' +
        '<div class="tools"><span>' + ic('sliders') + 'Filtros (1)</span><span>Ordenar: Maiores descontos</span></div>' +
        scr('<div data-t="rows">' + OFFERS.map(function (p, i) {
          return '<div class="row"' + (i === 0 ? ' data-t="row-0"' : '') + '><span class="pic">' + ph(p.img) + '</span><div class="tx"><b>' + p.n + '</b><div class="meta">' + esc(p.s) + '</div><div class="p">' + price(p.p) + '<s class="old">' + brl(p.o) + '</s><span class="offb">-' + off(p.p, p.o) + '%</span></div></div></div>';
        }).join('') + '</div>'));
    },
    store: function (st, step) {
      var mini = st.mini;
      var news = st.news ? '<div class="news" data-t="news"><small>Novidade · hoje</small><p>' + NOTICE + '</p><span>' + ic('flag') + 'Denunciar</span></div>' : '';
      var out = stb('over') + scr(
        '<div class="cover' + (mini ? ' mini' : '') + '">' + ph('loja-bella-moda.jpg', '#6A1580') + '<div class="acts"><span class="ib">' + ic('back') + '</span><span class="sp"></span><span class="ib' + (st.fav ? ' on-fav' : '') + '" data-t="fav">' + ic('heart', '', st.fav) + '</span><span class="ib">' + ic('share') + '</span></div><span class="logo">BM</span></div>' +
        '<div class="sinfo"><h1>Bella Moda Ateliê</h1><div class="open">Aberta</div>' +
        (mini ? '' : '<div class="stats"><div><b>Novo</b><span>avaliações</span></div><div><b>R$ 5,00</b><span>entrega</span></div></div>') +
        '<div class="follow" data-t="followbox"><div class="tx"><b>Receber novidades e promoções desta loja</b><span>' + (st.follow ? 'Ligado. A loja vê seu primeiro nome e seu bairro. Desligue quando quiser.' : 'A loja verá seu primeiro nome e seu bairro. Nunca telefone, e-mail ou endereço.') + '</span></div><span class="sw' + (st.follow ? ' on' : '') + '" data-t="follow"></span></div>' + news +
        (mini ? '' : '<div class="tix"><span>' + ic('store') + 'Retire grátis na loja</span><span>' + ic('swap') + 'Troca em até 7 dias</span></div><div class="links"><span>Política de trocas</span><span>Sobre a loja</span></div>') + '</div>' +
        '<div class="pgrid' + (mini ? ' mini' : '') + '">' + BELLA.map(function (p) {
          return '<div class="pc"><div class="pic">' + ph(p.img) + '</div><div class="p">' + price(p.p) + (p.o ? '<span class="offb">-' + off(p.p, p.o) + '%</span>' : '') + '</div><b>' + p.n + '</b></div>';
        }).join('') + '</div>');
      if (step.toast) out += toast(step.toast);
      return wrap('', out);
    },
    product: function (st) {
      var p = BELLA[0], size = st.size;
      return wrap('', stb('over') + scr(
        '<div class="stage" data-t="stage">' + ph(p.img) + '<div class="acts"><span class="ib">' + ic('back') + '</span><span class="sp"></span><span class="ib">' + ic('heart') + '</span></div></div>' +
        '<div class="psheet"><div class="price" data-t="price">' + price(p.p) + '<s class="old">' + brl(p.o) + '</s><span class="offb">-' + off(p.p, p.o) + '%</span></div><h1>' + p.n + '</h1><div class="meta">Novo</div>' +
        '<div class="smini" data-t="store-link"><span class="logo s">BM</span><b>Bella Moda Ateliê</b><span class="lk">Ver loja</span></div>' +
        '<div class="vars" data-t="vars"><div class="h"><div><b>Tamanho</b><span class="mut">Escolha 1 opção</span></div><em>' + (size ? 'ESCOLHIDO' : 'OBRIGATÓRIO') + '</em></div><div class="o"><span>P</span><span data-t="size-M" class="' + (size ? 'sel' : '') + '">M</span><span class="no">G</span></div></div>' +
        '<div class="lnk">' + ic('swap') + 'Troca por tamanho ou cor em até 7 dias</div></div>') +
        '<div class="foot-bar"><div class="cta2"><span class="qty">−<span>1</span>+</span>' + (size ? btn('Adicionar · ' + brl(p.p), 'add') : btn('Escolha o Tamanho', '', 'off')) + '</div></div>');
    },
    cart: function () {
      var p = BELLA[0];
      return wrap('', stb('') + hd('Sacola') + scr('<div class="pad"><div class="boxc"><div class="h"><b>Pedido na Bella Moda Ateliê</b><span class="lk">Ver loja</span></div></div>' +
        '<div class="row flat" data-t="line"><span class="pic">' + ph(p.img) + '</span><div class="tx"><b>' + p.n + '</b><div class="meta">Tamanho: M</div><div class="p sp"><span class="qty s">−<span>1</span>+</span>' + price(p.p) + '</div></div></div>' +
        '<span class="lk">Adicionar mais itens</span></div>') +
        '<div class="foot-bar"><div class="test">Período de teste: nada será cobrado.</div><div class="sum t"><span>Total</span><span>R$ 75,00</span></div>' + btn('Revisar pedido', 'review') + '</div>');
    },
    review: function () {
      return wrap('', stb('') + hd('Revisar pedido') + scr('<div class="pad">' +
        '<div class="note">Período de teste: nada será cobrado</div>' +
        '<div class="lab">Como você quer receber?</div><div class="seg"><span class="on">Entrega</span><span>Retirada</span></div>' +
        '<div class="boxc"><div class="h"><b>Rua Exemplo, 100</b><span class="lk">Trocar</span></div></div>' +
        '<div class="boxc" data-t="sum"><b>Resumo</b><div class="sum"><span>Itens</span><span>R$ 70,00</span></div><div class="sum"><span>Entrega</span><span>R$ 5,00</span></div><div class="sum t"><span>Total</span><span>R$ 75,00</span></div></div></div>') +
        '<div class="foot-bar"><div class="test">Período de teste: nada será cobrado.</div>' + btn('Fazer pedido', 'place') + '</div>');
    },
    confirmed: function () {
      return wrap('', stb('') + '<div class="done"><span class="ok">' + ic('check') + '</span><h1 data-t="done">Pedido enviado.</h1><p class="mut">A loja ainda vai aceitar.</p><p><b>R$ 75,00 · teste, nada será cobrado</b></p></div>' +
        '<div class="foot-bar">' + btn('Acompanhar pedido', 'track') + btn('Voltar ao início', '', 'txt') + '</div>');
    },
    order: function (st) {
      var n = st.stage || 1;
      var titles = ['Pedido confirmado', 'A loja está separando seu pedido', 'A loja está levando o seu pedido', 'Pedido entregue'];
      var names = ['Confirmado', 'Separando', 'A caminho', 'Entregue'];
      var tl = '<ul class="tl" data-t="tl">' + titles.map(function (t, i) {
        var k = i + 1, cls = k < n || n === 4 ? 'ok' : (k === n ? 'now' : '');
        return '<li class="' + cls + '"><i>' + (cls === 'ok' ? ic('check') : '') + '</i>' + t + '</li>';
      }).join('') + '</ul>';
      return wrap('', stb('') + hd('Seu pedido') + scr('<div class="ohead" data-t="ohead"><h1>' + titles[n - 1] + '</h1><p>Etapa ' + n + ' de 4 · ' + names[n - 1] + '</p><div class="segs">' +
        [1, 2, 3, 4].map(function (k) { return '<i class="' + (k <= n ? 'on' : '') + '"></i>'; }).join('') + '</div></div>' +
        '<div class="pad">' + tl + '<div class="boxc"><b>Endereço de entrega</b><div class="mut">Rua Exemplo, 100</div></div>' +
        '<span class="btn sec" style="margin-top:10px">' + (n === 4 ? 'Avaliar pedido' : ic('chat') + 'Falar com a loja') + '</span></div>'));
    }
  };

  /* ===================== 3b. painel do lojista (360 no celular, 480 no tablet) ===================== */
  function mhead(title) {
    return '<div class="mh">' + stb('') + '<div class="mh-top">' + sym('#fff', '#C02EF0') + '<span class="pill"><i></i>Bella Moda Ateliê <small>Aprovada</small></span></div>' + (title ? '<h1>' + title + '</h1>' : '') + '</div>';
  }
  function mnav(active) {
    var items = [['home', 'Início'], ['receipt', 'Pedidos'], ['box', 'Produtos'], ['swap', 'Trocas'], ['grid', 'Mais']];
    return '<div class="tabbar five">' + items.map(function (i) { return '<span class="' + (i[1] === active ? 'on' : '') + '">' + ic(i[0]) + i[1] + '</span>'; }).join('') + '</div>';
  }
  function panel(title, body, foot, over) {
    return wrap('painel', mhead(title) + '<div class="mcard">' + scr('<div class="pad">' + body + '</div>') + (foot || '') + '</div>' + (over || ''));
  }
  function ptabs(labels, on, keys) {
    return '<div class="ptabs">' + labels.map(function (l, i) { return '<span class="' + (i === on ? 'on' : '') + '"' + (keys && keys[i] ? ' data-t="' + keys[i] + '"' : '') + '>' + l + '</span>'; }).join('') + '</div>';
  }
  function etapas(on) {
    return '<div class="etapas">' + ['1. Colar', '2. Revisar', '3. Fotos'].map(function (l, i) { return '<span class="' + (i === on ? 'on' : '') + '">' + l + '</span>'; }).join('') + '</div>';
  }
  function field(label, value) { return '<label class="fld"><small>' + label + '</small><span>' + value + '</span></label>'; }
  function orderCard(k) {
    var label = { novo: 'Aguardando você', accepted: 'Pedido aceito', preparing: 'Em separação', out: 'Saiu para entrega', delivered: 'Entregue' }[k];
    var action = '';
    if (k === 'novo') action = '<div class="oa"><span class="pb lm" data-t="accept">Aceitar pedido</span><span class="pb ol">Recusar</span></div>';
    if (k === 'accepted') action = '<span class="pb" data-t="prepare">Iniciar separação</span>';
    if (k === 'preparing') action = '<span class="pb" data-t="dispatch">Saiu para entrega</span>';
    if (k === 'out') action = '<div class="oa"><span class="pb" data-t="complete">Confirmar entrega</span><span class="pb sec">Cliente ausente</span></div>';
    return '<div class="oc' + (k === 'novo' ? ' new' : '') + '" data-t="card"><div class="badges"><span class="bd ' + (k === 'delivered' ? 'ok' : 'info') + '">' + label + '</span><span class="bd n">' + ic('truck') + 'Entrega pela loja</span><span class="bd warn">Pedido de teste: não cobrar</span></div>' +
      '<span class="it">1 item · ' + ITEM + '</span><span class="tot">R$ 75,00</span>' + action + '</div>';
  }
  var PAINEL = {
    paste: function () {
      return panel('', '<h2 class="ph2">Adicionar vários produtos</h2>' + etapas(0) + '<b class="lbl">Cole sua lista, uma linha por produto</b>' +
        '<div class="ta big" data-t="list">' + BELLA.map(function (p) { return p.n + ' ' + p.p.toFixed(2).replace('.', ',') + ' - ' + p.q + ' un'; }).join('<br>') + '</div>' +
        '<p class="hint-t">4 linhas · até 100 por vez. Pode colar direto do WhatsApp.</p>',
        '<div class="foot-bar"><div class="cta2"><span class="pb sec">Colar do WhatsApp</span>' + btn('Ler a lista', 'read') + '</div><p class="hint-t">O texto fica só no Webag. Nada vai para serviços de fora.</p></div>');
    },
    review: function () {
      return panel('', '<h2 class="ph2">Revisar a lista</h2>' + etapas(1) + '<b class="lbl" data-t="summary">4 linhas lidas: 4 prontas</b>' +
        BELLA.map(function (p, i) {
          return '<div class="kcard"><div class="h"><b>Linha ' + (i + 1) + '</b><span class="okt">' + ic('check') + 'Pronta</span></div>' + field('Nome', p.n) + '<div class="two">' + field('Quantidade', p.q) + field('Preço (R$)', p.p.toFixed(2).replace('.', ',')) + '</div></div>';
        }).join(''), '<div class="foot-bar">' + btn('Criar 4 rascunhos', 'create') + '</div>');
    },
    photos: function () {
      return panel('', '<h2 class="ph2">Tirar as fotos</h2><b class="lbl" data-t="count">4 de 4 com foto</b>' +
        BELLA.map(function (p) {
          return '<div class="kcard"><div class="h"><b>' + p.n + '</b><span class="okt">Pronta</span></div><div class="h"><span class="thumb">' + ph(p.img) + '</span><span class="pb sec in">' + ic('camera') + 'Trocar foto</span></div></div>';
        }).join(''), '<div class="foot-bar">' + btn('Publicar os válidos (4)', 'publish') + '<p class="hint-t">Os que faltam foto ou preço ficam como rascunho.</p></div>');
    },
    products: function () {
      return panel('Produtos', '<p class="mut" data-t="count">4 produtos</p><div class="chips"><span class="on">Todos</span><span>Vendendo</span><span>Pausados</span></div><div data-t="rows">' +
        BELLA.map(function (p) {
          return '<div class="prow"><span class="thumb">' + ph(p.img) + '</span><div class="tx"><b>' + p.n + '</b><span class="mut">' + brl(p.p) + '</span></div><div class="end"><span class="sell"><span class="sw on"></span>Vendendo</span><span class="stk">− ' + p.q + ' +</span></div></div>';
        }).join('') + '</div>', mnav('Produtos'));
    },
    orders: function (st, step) {
      var k = st.order;
      var group = { novo: 'Novos', accepted: 'Em preparo', preparing: 'Em preparo', out: 'A entregar' }[k];
      var head = '<div data-t="tabs">' + ptabs(['Em andamento', 'Histórico'], k === 'delivered' ? 1 : 0) + '</div>';
      var body;
      if (k === 'delivered') body = head + orderCard('delivered');
      else {
        body = head + '<div class="sound"><span>' + ic('sound') + 'Som ligado</span><span>Sincronizado há 3 s</span></div>' +
          (group ? '<h3 class="grp" data-t="grp">' + group + ' <small>(1)</small></h3>' + orderCard(k)
            : '<h3 class="grp" data-t="grp">Novos <small>(0)</small></h3><div class="empty" data-t="empty">' + ic('receipt') + '<b>Nenhum pedido agora</b></div>');
      }
      var over = '';
      if (step.dialog === 'code') {
        over = '<div class="ov"><div class="dlg" data-t="dlg"><h2>Confirmar entrega</h2><p>Peça o código de 4 dígitos ao cliente.</p><b>Código do cliente</b><div class="otp"><span>•</span><span>•</span><span>•</span><span>•</span></div><span class="pb" data-t="confirm-code">Confirmar entrega</span><span class="pb sec">Cancelar</span></div></div>';
      }
      if (step.toast) over += toast(step.toast);
      return panel('Pedidos', body, '', over);
    },
    news: function (st, step) {
      var on = st.filled;
      var meters = [['Hoje', 1], ['Esta semana', 2], ['Este mês', 8]];
      var body = ptabs(['Enviar', 'Quem ativou', 'Enviadas'], 0) +
        '<div class="meters" data-t="meters">' + meters.map(function (m) { return '<div><b>' + m[0] + '</b>0 de ' + m[1] + '</div>'; }).join('') + '</div>' +
        '<b class="lbl">Texto da novidade</b><p class="hint-t">Sem link nem telefone.</p><div class="ta' + (on ? '' : ' ph0') + '" data-t="text">' + (on ? NOTICE : 'Escreva a novidade') + '</div>' +
        (on ? '<div class="h"><span class="thumb big">' + ph(BELLA[0].img) + '</span><span class="lk">Trocar imagem</span></div><b class="lbl">No celular</b><div class="push" data-t="preview"><b>Bella Moda Ateliê</b>' + NOTICE + '</div>' : '<span class="pb sec in">Escolher imagem (opcional)</span>') +
        '<span class="ck' + (on ? ' on' : '') + '" data-t="terms"><i>' + (on ? ic('check') : '') + '</i>O que eu anuncio é oferta e vou cumprir.</span>' +
        '<span class="pb' + (on ? '' : ' off') + '" data-t="send">Enviar para 8 clientes</span>';
      var over = '';
      if (step.dialog === 'send') {
        over = '<div class="ov"><div class="dlg" data-t="dlg"><h2>Enviar para 8 clientes?</h2><p>Conta 1 envio hoje, na semana e no mês. Depois de enviado, o aviso não volta.</p><span class="pb" data-t="confirm-send">Confirmar envio</span><span class="pb sec">Voltar</span></div></div>';
      }
      return panel('Novidades', body, '', over);
    },
    sent: function () {
      return panel('Novidades', ptabs(['Enviar', 'Quem ativou', 'Enviadas'], 2, [null, 'tab-followers']) +
        '<div class="kcard" data-t="sent"><b>' + NOTICE + '</b><span class="mut">Recebida por 8</span><span class="lk">Apagar da loja</span></div>');
    },
    followers: function () {
      var list = ['Ana · Centro', 'Marina · Centro', 'Bruno · Bairro não informado', 'Carla · Centro', 'Diego · Centro', 'Elaine · Bairro não informado', 'Fábio · Centro', 'Gabi · Centro'];
      return panel('Novidades', ptabs(['Enviar', 'Quem ativou', 'Enviadas'], 1) + '<b class="lbl" data-t="total">8 pessoas ativaram os avisos</b><p class="hint-t">Só primeiro nome e bairro. Sem telefone, e-mail ou endereço, e sem exportar.</p><ul class="fol" data-t="fol">' + list.map(function (m) { return '<li>' + m + '</li>'; }).join('') + '</ul>');
    },
    finance: function () {
      var show = CFG.flags.mostrarComissao;
      return panel('Financeiro', '<div class="chips"><span>Hoje</span><span>7 dias</span><span class="on">30 dias</span><span>Este mês</span></div>' + ptabs(['Resumo', 'Extrato'], 0, [null, 'tab-statement']) +
        '<h3 class="grp">Vendas do teste</h3><span class="bd warn">Simulada, não cobrada</span>' +
        '<div class="kpi" data-t="kpi"><small>' + (show ? 'Resultado simulado' : 'Vendas (produtos)') + '</small><b>' + (show ? 'R$ 68,00' : 'R$ 70,00') + '</b><span class="mut">1 pedido entregue</span></div>' +
        '<div class="dl" data-t="dl"><span>Vendas (produtos)</span><span>R$ 70,00</span><span>Entrega da loja</span><span>R$ 5,00</span>' +
        (show ? '<span>Comissão Webag (simulada)</span><span>- R$ 7,00</span><span class="st">Resultado simulado</span><span class="st">R$ 68,00</span>' : '') + '</div>');
    },
    statement: function () {
      var show = CFG.flags.mostrarComissao;
      return panel('Financeiro', '<div class="chips"><span>Hoje</span><span>7 dias</span><span class="on">30 dias</span><span>Este mês</span></div>' + ptabs(['Resumo', 'Extrato'], 1) +
        '<div class="chips"><span class="on">Vendas do teste</span><span>Vendas reais</span></div><span class="pb in">Exportar CSV</span>' +
        '<div class="kcard" data-t="line"><div class="h"><b>Pedido entregue</b>' + (show ? '<b>R$ 68,00</b>' : '') + '</div><span class="mut">Vendas R$ 70,00 · Entrega R$ 5,00 · Devolvido R$ 0,00' + (show ? ' · Comissão R$ 7,00 (simulada)' : '') + '</span><span class="bd warn">Simulado</span></div>');
    }
  };

  /* ===================== 4. simulação ===================== */
  var SIZES = { phone: { w: 376, screen: 360 }, tablet: { w: 500, screen: 480 } };
  var LIB = { app: APP, painel: PAINEL };

  function deviceHTML(device) {
    return '<div class="win win-' + device + '"><div class="dev ' + device + '"><div class="dscreen" aria-hidden="true"></div></div></div>';
  }
  function statesOf(steps) {
    var acc = {};
    return steps.map(function (s) {
      Object.keys(s.st || {}).forEach(function (k) { acc[k] = s.st[k]; });
      var copy = {};
      Object.keys(acc).forEach(function (k) { copy[k] = acc[k]; });
      return copy;
    });
  }
  function visible(node) { return !!(node && node.getBoundingClientRect().width > 0 && !node.closest('[style*="visibility: hidden"]')); }
  function jump(node, transform) {
    node.style.transition = 'none';
    node.style.transform = transform;
    void node.offsetWidth;
    node.style.transition = '';
  }

  /* O aparelho cabe inteiro no slide: cabeçalho e rodapé do app ficam fixos e só o conteúdo rola.
     Nada com texto aparece pela metade: o que cruzaria a borda da área rolável é escondido inteiro. */
  var UNIT = '.btn,.pb,.ta,.ib,.qty,.sw,.logo,.chips>span,.seg>span,.otp>span,svg';
  function units(root) {
    return all('*', root).filter(function (n) {
      if (n.ownerSVGElement || n.closest('.ph')) return false;
      return n.matches(UNIT) || [].some.call(n.childNodes, function (x) { return x.nodeType === 3 && x.nodeValue.trim() !== ''; });
    });
  }
  function scaleOf(node) { return node.getBoundingClientRect().width / (node.offsetWidth || 1) || 1; }
  function boxIn(node, base, k) {
    var r = node.getBoundingClientRect(), b = base.getBoundingClientRect();
    return { top: (r.top - b.top) / k, bottom: (r.bottom - b.top) / k, left: (r.left - b.left) / k, right: (r.right - b.left) / k };
  }
  /* altura útil da área rolável: o aviso (toast) também conta como borda de baixo */
  function viewHeight(layer, sc) {
    var toastNode = layer.querySelector('.toast'), h = sc.clientHeight;
    return toastNode ? Math.min(h, boxIn(toastNode, sc, scaleOf(sc)).top) : h;
  }
  function cleanCut(layer) {
    var sc = layer.querySelector('.sc');
    if (!sc) return;
    var k = scaleOf(sc), vh = viewHeight(layer, sc), H = sc.clientHeight, W = sc.clientWidth;
    units(sc).forEach(function (n) {
      var b = boxIn(n, sc, k);
      var shows = b.bottom > 1 && b.top < H && b.right > 1 && b.left < W;
      if (shows && (b.top < -1.5 || b.bottom > vh + 1.5 || b.left < -1.5 || b.right > W + 1.5)) n.style.visibility = 'hidden';
    });
  }

  /* rolagem dentro da tela (transform): só rola o necessário para mostrar o alvo e o que está em step.f.
     Aplica na hora (a medição usa a posição final); a animação é feita depois, em render(). */
  function place(layer, step, from) {
    var sc = layer.querySelector('.sc'), c = sc && sc.querySelector('.scc');
    if (!c) return 0;
    var over = layer.querySelector('.stb.over');
    if (over) over.classList.remove('solid');
    jump(c, 'translateY(0px)');
    var k = scaleOf(sc);
    var boxes = (step.t ? [step.t] : []).concat(step.f || []).map(function (key) {
      return c.querySelector('[data-t="' + key + '"]');
    }).filter(visible).map(function (n) { return boxIn(n, c, k); });
    var vh = viewHeight(layer, sc);
    var goal = null;
    if (boxes.length) {
      goal = { top: Math.min.apply(null, boxes.map(function (b) { return b.top; })), bottom: Math.max.apply(null, boxes.map(function (b) { return b.bottom; })) };
      if (goal.bottom - goal.top > vh) goal = boxes[0];
    }
    function target() {
      var y = from;
      if (goal) {
        if (goal.top < y) y = goal.top - 8;
        else if (goal.bottom > y + vh - 4) y = Math.min(goal.top - 8, goal.bottom - vh + 12);
      }
      return Math.round(Math.max(0, Math.min(Math.max(0, c.offsetHeight - vh), y)));
    }
    var y = target();
    /* rolou: a barra de status deixa de ficar sobre a foto e vira uma faixa sólida */
    if (y > 0 && over) { over.classList.add('solid'); vh = viewHeight(layer, sc); y = target(); }
    /* se o topo ainda cortaria algo por pouco, rola mais um tanto e passa do item inteiro */
    if (y > 0) {
      var next = y;
      units(c).forEach(function (n) {
        var b = boxIn(n, c, k);
        if (b.top < y - 1 && b.bottom > y + 1) next = Math.max(next, Math.ceil(b.bottom) + 1);
      });
      if (next - y <= 24 && (!goal || next <= goal.top) && next <= c.offsetHeight - vh) y = next;
    }
    jump(c, 'translateY(' + (-y) + 'px)');
    cleanCut(layer);
    return y;
  }

  function Sim(slide, def) {
    var self = this;
    this.slide = slide;
    this.def = def;
    this.steps = def.steps;
    this.lib = LIB[def.screens];
    this.states = statesOf(def.steps);
    this.i = 0;
    this.y = 0;
    this.cur = null;
    this.layer = null;
    this.timers = [];
    this.active = false;
    this.manual = false;
    this.playing = !REDUCE;
    this.onchange = function () {};
    this.onend = function () {};
    slide.classList.add('sim', 'sim-' + def.device);

    var side = slide.querySelector('.side');
    this.sideHTML = side.innerHTML;
    this.cap = el('p', 'cap');
    this.cap.setAttribute('aria-live', 'polite');
    this.prog = el('p', 'prog');
    side.appendChild(this.cap);
    side.appendChild(this.prog);

    slide.insertAdjacentHTML('beforeend', deviceHTML(def.device));
    this.win = slide.lastElementChild;
    this.screen = this.win.querySelector('.dscreen');
    this.ptr = el('div', 'ptr');
    this.screen.appendChild(this.ptr);
    this.ptr.style.transform = 'translate(' + (SIZES[def.device].screen / 2) + 'px,420px)';

    var down = null;
    this.screen.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY }; self.swiped = false; });
    this.screen.addEventListener('pointerup', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (self.steps[self.i].g === 'swipe' && dx < -30 && Math.abs(dx) > Math.abs(dy)) {
        self.swiped = true;
        self.manual = true;
        self.go(self.i + 1);
      }
    });
    this.screen.addEventListener('click', function (e) {
      e.stopPropagation();
      if (self.swiped) { self.swiped = false; return; }
      var i = self.i, step = self.steps[i];
      self.manual = true;
      self.clear();
      if (i >= self.steps.length - 1) {
        /* último passo com alvo destacado: o toque nele segue para o próximo slide, como no PDF */
        if (step.t && e.target.closest('[data-t="' + step.t + '"]')) self.onend(); else self.go(0);
        return;
      }
      var target = step.t && self.layer.querySelector('[data-t="' + step.t + '"]');
      if (!visible(target) || e.target.closest('[data-t="' + step.t + '"]')) { self.go(i + 1); return; }
      self.ui();
      target.classList.remove('flash');
      void target.offsetWidth;
      target.classList.add('flash');
    });
    this.render(0, false);
    this.ui();
  }
  Sim.prototype.clear = function () {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.ptr.classList.remove('tap');
  };
  Sim.prototype.after = function (ms, fn) { this.timers.push(setTimeout(fn, ms)); };
  Sim.prototype.render = function (i, animate) {
    var step = this.steps[i], st = this.states[i];
    var same = this.cur === step.s;
    var prev = animate && same && !REDUCE ? this.states[this.i] : st;
    var html = this.lib[step.s](st, step, prev);
    var old = this.layer;
    this.ptr.classList.remove('on', 'tap');
    if (!old || (!same && animate && !REDUCE)) {
      var layer = el('div', 'lay' + (old ? ' enter' : ''), html);
      this.screen.insertBefore(layer, this.ptr);
      this.layer = layer;
      if (old) setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 340);
    } else {
      old.className = 'lay';
      old.innerHTML = html;
    }
    var from = same ? this.y : 0;
    this.y = place(this.layer, step, from);
    var content = this.layer.querySelector('.scc');
    if (content && animate && same && !REDUCE && this.y !== from) {
      jump(content, 'translateY(' + (-from) + 'px)');
      content.style.transform = 'translateY(' + (-this.y) + 'px)';
    }
    all('[data-from]', this.layer).forEach(function (node) {
      var to = node.style.transform;
      jump(node, node.getAttribute('data-from'));
      node.style.transform = to;
    });
    this.cur = step.s;
    this.i = i;
  };
  Sim.prototype.ui = function () {
    var n = this.steps.length, step = this.steps[this.i];
    this.cap.textContent = step.c;
    this.prog.textContent = 'Passo ' + (this.i + 1) + ' de ' + n + (this.manual && this.i < n - 1 ? ' · toque no destaque' : '');
    all('.hint', this.layer).forEach(function (x) { x.classList.remove('hint', 'flash'); });
    if (this.manual && step.t) {
      var target = this.layer.querySelector('[data-t="' + step.t + '"]');
      if (target) target.classList.add('hint');
    }
    this.onchange();
  };
  Sim.prototype.go = function (j) {
    if (j < 0 || j >= this.steps.length) return;
    this.clear();
    this.render(j, true);
    this.ui();
    this.schedule();
  };
  Sim.prototype.pointAt = function (key, swipe) {
    var node = this.layer.querySelector('[data-t="' + key + '"]');
    if (!visible(node)) return false;
    var s = this.screen.getBoundingClientRect(), k = s.width / this.screen.offsetWidth || 1, r = node.getBoundingClientRect();
    var x = (r.left - s.left + r.width / 2) / k, y = (r.top - s.top + r.height / 2) / k;
    var ptr = this.ptr;
    ptr.classList.add('on');
    ptr.style.transform = 'translate(' + (swipe ? x + 100 : x) + 'px,' + y + 'px)';
    if (swipe) this.after(560, function () { ptr.style.transform = 'translate(' + (x - 100) + 'px,' + y + 'px)'; });
    return true;
  };
  Sim.prototype.schedule = function () {
    var self = this;
    this.clear();
    if (!this.active || !this.playing || this.manual || document.hidden) return;
    var i = this.i, step = this.steps[i];
    if (i >= this.steps.length - 1) return;
    var wait = step.w || Math.max(2400, 1600 + step.c.length * 50);
    this.after(wait, function () {
      if (step.t && !REDUCE && self.pointAt(step.t, step.g === 'swipe')) {
        self.after(step.g === 'swipe' ? 1150 : 700, function () {
          self.ptr.classList.add('tap');
          self.after(320, function () { self.go(i + 1); });
        });
      } else self.go(i + 1);
    });
  };
  Sim.prototype.toggle = function () {
    if (this.i >= this.steps.length - 1) {
      this.manual = false;
      this.playing = true;
      this.go(0);
      return;
    }
    if (this.manual) { this.manual = false; this.playing = true; } else this.playing = !this.playing;
    this.ui();
    this.schedule();
  };
  Sim.prototype.setManual = function (on) {
    this.manual = on;
    if (!on) this.playing = !REDUCE;
    this.clear();
    this.ptr.classList.remove('on');
    this.ui();
    this.schedule();
  };
  Sim.prototype.setActive = function (on, atEnd) {
    this.active = on;
    if (!on) { this.clear(); return; }
    this.manual = false;
    this.playing = !REDUCE && !atEnd;
    this.render(atEnd ? this.steps.length - 1 : 0, false);
    this.ui();
    this.schedule();
  };
  Sim.prototype.refresh = function () {
    this.y = 0;
    this.render(this.i, false);
    this.ui();
    this.schedule();
  };

  /* ===================== 5. páginas do PDF (uma por toque) ===================== */
  /* monta um passo parado dentro de "box": mesma tela, anel no alvo e link interno para a página seguinte */
  function staticPage(sim, box, i, nextId) {
    var def = sim.def, step = sim.steps[i], n = sim.steps.length;
    box.innerHTML = '<div class="side">' + sim.sideHTML + '<p class="cap">' + esc(step.c) + '</p><p class="prog">Passo ' + (i + 1) + ' de ' + n + '</p></div>' + deviceHTML(def.device);
    var screen = box.querySelector('.dscreen');
    var layer = el('div', 'lay', sim.lib[step.s](sim.states[i], step, sim.states[i]));
    screen.appendChild(layer);
    place(layer, step, 0);
    if (!nextId) return;
    var target = step.t && layer.querySelector('[data-t="' + step.t + '"]');
    var node = visible(target) ? target : box.querySelector('.win');
    if (node === target) target.classList.add('hint');
    var b = box.getBoundingClientRect(), k = b.width / (box.offsetWidth || 1) || 1, r = node.getBoundingClientRect();
    var a = el('a', 'go');
    a.href = '#' + nextId;
    a.setAttribute('aria-label', 'Próxima página');
    a.style.left = (r.left - b.left) / k + 'px';
    a.style.top = (r.top - b.top) / k + 'px';
    a.style.width = r.width / k + 'px';
    a.style.height = r.height / k + 'px';
    box.appendChild(a);
  }
  function buildPrint(sims) {
    var slides = all('.deck > .slide');
    sims.forEach(function (sim, index) {
      if (!sim) return;
      var slide = sim.slide, n = sim.steps.length, after = slides[index + 1] ? slides[index + 1].id : null;
      var first = el('div', 'print');
      first.setAttribute('aria-hidden', 'true');
      slide.appendChild(first);
      staticPage(sim, first, 0, n > 1 ? slide.id + '-2' : after);
      var last = slide;
      for (var i = 1; i < n; i += 1) {
        var page = el('section', slide.className.replace(/\bon\b/, '') + ' pg');
        page.id = slide.id + '-' + (i + 1);
        page.setAttribute('aria-hidden', 'true');
        slide.parentNode.insertBefore(page, last.nextSibling);
        staticPage(sim, page, i, i < n - 1 ? slide.id + '-' + (i + 2) : after);
        last = page;
      }
    });
    var meta = document.querySelector('meta[name="marketing-slides"]');
    if (meta) meta.setAttribute('content', String(all('section.slide').length));
  }
  /* telas paradas dentro de slides comuns (ex.: vitrine do slide "sua loja no celular") */
  function fillMocks() {
    all('[data-mock]').forEach(function (node) {
      var parts = node.getAttribute('data-mock').split(':'), st = {};
      try { st = JSON.parse(node.getAttribute('data-st') || '{}'); } catch (e) { st = {}; }
      node.innerHTML = deviceHTML('phone');
      node.querySelector('.dscreen').appendChild(el('div', 'lay', LIB[parts[0]][parts[1]](st, {}, st)));
    });
  }

  /* ===================== 6. deck ===================== */
  function Deck(defs) {
    var self = this;
    this.deck = document.querySelector('.deck');
    this.slides = all('.deck > .slide');
    this.sims = this.slides.map(function (slide) {
      var id = slide.getAttribute('data-sim');
      return id && defs[id] ? new Sim(slide, defs[id]) : null;
    });
    this.cur = -1;
    this.portrait = null;

    var nav = el('div', 'nav');
    function button(label, html, fn) {
      var b = el('button', '', html);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.addEventListener('click', function (e) { e.stopPropagation(); fn(); });
      nav.appendChild(b);
      return b;
    }
    this.navPrev = button('Voltar', ic('back'), function () { self.step(-1); });
    this.count = el('span');
    nav.appendChild(this.count);
    this.navNext = button('Avançar', ic('next'), function () { self.step(1); });
    this.navPlay = button('Pausar a simulação', ic('pause'), function () { var s = self.sims[self.cur]; if (s) s.toggle(); });
    this.navMan = button('Navegar você mesmo', ic('hand'), function () { var s = self.sims[self.cur]; if (s) s.setManual(!s.manual); });
    var root = document.documentElement;
    if (root.requestFullscreen) button('Tela cheia', ic('full'), function () {
      if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen();
    });
    document.body.appendChild(nav);
    this.sims.forEach(function (sim) {
      if (!sim) return;
      sim.onchange = function () { if (self.sims[self.cur] === sim) self.ui(); };
      sim.onend = function () { if (self.sims[self.cur] === sim) self.show(self.cur + 1); };
    });

    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var onControl = e.target.closest && e.target.closest('button,a');
      if (e.key === 'ArrowRight' || e.key === 'PageDown') self.step(1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') self.step(-1);
      else if (e.key === 'Home') self.show(0);
      else if (e.key === 'End') self.show(self.slides.length - 1);
      else if (e.key === ' ' && !onControl) { var sim = self.sims[self.cur]; if (sim) sim.toggle(); else self.step(1); }
      else return;
      e.preventDefault();
    });

    var start = null, swiped = false;
    this.deck.addEventListener('pointerdown', function (e) {
      swiped = false;
      start = e.pointerType !== 'mouse' && !e.target.closest('.dscreen,button,a') ? { x: e.clientX, y: e.clientY } : null;
    });
    this.deck.addEventListener('pointerup', function (e) {
      if (!start) return;
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        swiped = true;
        self.step(dx < 0 ? 1 : -1);
      }
    });
    this.deck.addEventListener('click', function (e) {
      if (swiped) { swiped = false; return; }
      var link = e.target.closest('a');
      if (link) {
        var id = (link.getAttribute('href') || '').slice(1);
        self.slides.forEach(function (s, i) { if (s.id === id) { e.preventDefault(); self.show(i); } });
        return;
      }
      if (e.target.closest('button,.dscreen')) return;
      self.step(e.clientX < window.innerWidth * 0.3 ? -1 : 1);
    });
    window.addEventListener('resize', function () { self.fit(); });
    document.addEventListener('visibilitychange', function () { var sim = self.sims[self.cur]; if (sim) sim.schedule(); });

    this.fit();
    var hash = (location.hash || '').slice(1), first = 0;
    this.slides.forEach(function (s, i) { if (s.id === hash) first = i; });
    this.show(first);
  }
  Deck.prototype.fit = function () {
    var vw = window.innerWidth, vh = window.innerHeight, portrait = vh > vw * 1.1;
    var w = portrait ? 1080 : 1920, h = portrait ? 1920 : 1080, s = Math.min(vw / w, vh / h);
    var root = document.documentElement;
    root.classList.toggle('portrait', portrait);
    root.style.setProperty('--s', s.toFixed(4));
    root.style.setProperty('--dx', Math.round((vw - w * s) / 2) + 'px');
    root.style.setProperty('--dy', Math.round((vh - h * s) / 2) + 'px');
    if (portrait !== this.portrait) {
      this.portrait = portrait;
      this.sims.forEach(function (sim) { if (sim) sim.refresh(); });
    }
  };
  /* avançar: primeiro os passos da simulação, depois o próximo slide (igual às páginas do PDF) */
  Deck.prototype.step = function (d) {
    var sim = this.sims[this.cur];
    if (sim && sim.i + d >= 0 && sim.i + d < sim.steps.length) {
      sim.playing = false;
      sim.go(sim.i + d);
      return;
    }
    this.show(this.cur + d, d < 0);
  };
  Deck.prototype.show = function (n, atEnd) {
    if (n < 0 || n >= this.slides.length || n === this.cur) return;
    if (this.cur >= 0) {
      this.slides[this.cur].classList.remove('on');
      if (this.sims[this.cur]) this.sims[this.cur].setActive(false);
    }
    this.cur = n;
    var slide = this.slides[n];
    slide.classList.add('on');
    var bg = getComputedStyle(slide).backgroundColor;
    document.body.style.background = bg;
    document.documentElement.style.background = bg;
    if (this.sims[n]) this.sims[n].setActive(true, atEnd);
    this.ui();
    try { history.replaceState(null, '', '#' + slide.id); } catch (e) { /* file:// em alguns navegadores */ }
  };
  Deck.prototype.ui = function () {
    var sim = this.sims[this.cur], n = this.slides.length;
    this.count.textContent = (this.cur + 1) + ' / ' + n;
    this.navPrev.disabled = this.cur === 0 && (!sim || sim.i === 0);
    this.navNext.disabled = this.cur === n - 1 && (!sim || sim.i === sim.steps.length - 1);
    this.navPlay.hidden = this.navMan.hidden = !sim;
    if (!sim) return;
    var running = sim.playing && !sim.manual && sim.i < sim.steps.length - 1;
    this.navPlay.innerHTML = ic(running ? 'pause' : 'play');
    this.navPlay.setAttribute('aria-label', running ? 'Pausar a simulação' : 'Reproduzir a simulação');
    this.navMan.setAttribute('aria-pressed', String(sim.manual));
  };

  /* ===================== partida ===================== */
  function loadConfig() {
    if (window.__CONFIG) return Promise.resolve(window.__CONFIG);
    if (location.protocol === 'file:' || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch('config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  /* link do WhatsApp com a mensagem pronta; número com DDD e sem 55 ganha o 55 */
  function waLink() {
    var d = String(CFG.whatsapp).replace(/\D/g, '');
    if (!d) return '';
    return 'https://wa.me/' + (d.length <= 11 ? '55' : '') + d + '?text=' + encodeURIComponent('quero testar');
  }
  function applyConfig(c) {
    if (c) {
      /* instagram vazio no config apaga o padrão */
      ['nome', 'whatsapp', 'instagram', 'qrWhatsapp'].forEach(function (k) { if (c[k] || (k === 'instagram' && c[k] === '')) CFG[k] = c[k]; });
      Object.keys(CFG.flags).forEach(function (k) { if (c.flags && c.flags[k] !== undefined) CFG.flags[k] = !!c.flags[k]; });
    }
    var cond = { qr: !!CFG.qrWhatsapp, ig: !!CFG.instagram && CFG.flags.instagramConfirmado };
    /* data-if aceita mais de uma condição separada por espaço (todas precisam valer) */
    all('[data-if]').forEach(function (n) {
      var ok = n.getAttribute('data-if').split(' ').every(function (f) {
        var neg = f.charAt(0) === '!';
        if (neg) f = f.slice(1);
        return (f in cond ? cond[f] : !!CFG.flags[f]) !== neg;
      });
      if (!ok && n.parentNode) n.parentNode.removeChild(n);
    });
    all('[data-cfg]').forEach(function (n) {
      var v = CFG[n.getAttribute('data-cfg')];
      if (v) { n.textContent = v; n.classList.remove('line'); }
    });
    var wa = waLink();
    if (wa) all('a[data-wa]').forEach(function (a) { a.href = wa; });
    all('img[data-qr]').forEach(function (img) { img.src = CFG.qrWhatsapp; });
  }

  window.WebagV4 = {
    start: function (defs) {
      document.body.insertAdjacentHTML('afterbegin', artDefs());
      loadConfig().then(function (c) {
        applyConfig(c);
        all('[data-img]').forEach(function (n) { n.innerHTML = ph(n.getAttribute('data-img'), n.getAttribute('data-c'), n.getAttribute('data-alt')); });
        fillMocks();
        var deck = new Deck(defs || {});
        window.WebagV4.deck = deck;
        var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
        fonts.then(function () {
          all('[data-mock] .lay').forEach(cleanCut);
          buildPrint(deck.sims);
          var sim = deck.sims[deck.cur];
          if (sim) sim.refresh();
          document.documentElement.setAttribute('data-ready', '1');
        });
      });
    }
  };
})();
