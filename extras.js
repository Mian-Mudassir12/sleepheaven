/* ═══════════════════════════════════════════════════
   SLEEP HEAVEN — extras.js
   1. Assistant chat (replaces the old "Help" button)
   2. Favourites drawer (hearts live in app.js cards)
   3. Cart reminder engine (10 min -> 10% offer, optional webhook)
   No external libraries. Safe to load after app.js.
═══════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Config (override with window.SH_CONFIG in placeholders.js) ── */
  var CFG = Object.assign({
    whatsapp: (typeof SleepHeavenPreview !== 'undefined' && SleepHeavenPreview.WHATSAPP_NUMBER) || '',
    instagram: '@sleephaven.ca',
    reminderDelayMs: 10 * 60 * 1000,
    discountPercent: 10,
    reminderWebhook: ''          // Make / n8n / Supabase URL that sends the WhatsApp or email reminder
  }, window.SH_CONFIG || {});

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var money = function (v) {
    return (typeof SleepHeavenPreview !== 'undefined') ? SleepHeavenPreview.money(v) : '$' + v + ' CAD';
  };
  var waUrl = function (msg) {
    return 'https://wa.me/' + CFG.whatsapp + '?text=' + encodeURIComponent(msg);
  };
  function scrollToProducts() {
    var el = (window.SHTabs && window.SHTabs.show('products')) || document.getElementById('products');
    if (!el) return;
    if (window.__lenis) window.__lenis.scrollTo(el, { offset: -72, duration: 1.1 });
    else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function showInGrid(query) {
    if (window.SHTabs) window.SHTabs.show('products');
    var input = document.getElementById('searchInput');
    if (input) {
      input.value = query;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    scrollToProducts();
  }

  /* ═══════════════ 1. FAVOURITES DRAWER ═══════════════ */
  var favBtn = document.getElementById('favButton');
  var favCount = document.getElementById('favCount');
  var favDrawer, favScrim, favList;

  function buildFavDrawer() {
    favScrim = document.createElement('div');
    favScrim.className = 'favScrim';
    favDrawer = document.createElement('aside');
    favDrawer.className = 'favDrawer';
    favDrawer.setAttribute('data-lenis-prevent', '');
    favDrawer.setAttribute('aria-label', 'Favourites');
    favDrawer.innerHTML =
      '<div class="favHead"><h2>Favourites</h2><button type="button" aria-label="Close favourites">&times;</button></div>' +
      '<div class="favList" data-lenis-prevent></div>';
    document.body.appendChild(favScrim);
    document.body.appendChild(favDrawer);
    favList = $('.favList', favDrawer);
    $('button', favDrawer).addEventListener('click', closeFav);
    favScrim.addEventListener('click', closeFav);
    favList.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]');
      if (!b) return;
      var id = b.getAttribute('data-id');
      if (b.getAttribute('data-act') === 'remove') { window.SHFavs.remove(id); return; }
      if (b.getAttribute('data-act') === 'view') { closeFav(); showInGrid(b.getAttribute('data-name')); }
    });
  }

  function renderFavs() {
    if (!window.SHFavs) return;
    var items = window.SHFavs.list();
    if (favCount) {
      favCount.textContent = items.length;
      favCount.hidden = items.length === 0;
    }
    if (!favList) return;
    if (!items.length) {
      favList.innerHTML = '<div class="favEmpty"><b>Nothing saved yet</b>Tap the heart on any product to keep it here for later.</div>';
      return;
    }
    favList.innerHTML = items.map(function (f) {
      var price = f.priceOnRequest || f.price == null ? 'Price on request' : 'From ' + money(f.price);
      var img = f.image ? '<img src="' + esc(f.image) + '" alt="' + esc(f.name) + '" loading="lazy">' : '<div class="noImg"></div>';
      return '<div class="favItem">' + img + '<div><small>' + esc(f.category) + '</small><h3>' + esc(f.name) + '</h3>' +
        '<div class="fp">' + esc(price) + '</div><div class="favRow">' +
        '<button type="button" data-act="view" data-name="' + esc(f.name) + '">View</button>' +
        '<button type="button" class="ghost" data-act="remove" data-id="' + esc(f.id) + '">Remove</button></div></div></div>';
    }).join('');
  }

  function syncHearts() {
    if (!window.SHFavs) return;
    document.querySelectorAll('.card .favBtn').forEach(function (b) {
      var card = b.closest('.card');
      var on = !!(card && window.SHFavs.has(card.dataset.productId));
      b.classList.toggle('isFav', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function openFav() {
    if (!favDrawer) buildFavDrawer();
    renderFavs();
    favDrawer.classList.add('open');
    favScrim.classList.add('open');
  }
  function closeFav() {
    if (favDrawer) favDrawer.classList.remove('open');
    if (favScrim) favScrim.classList.remove('open');
  }

  if (favBtn) favBtn.addEventListener('click', openFav);
  document.addEventListener('sh:favs', function () { renderFavs(); syncHearts(); bumpFav(); });
  document.addEventListener('click', function (e) {          // little "pop" when a heart is tapped
    var h = e.target.closest && e.target.closest('.favBtn');
    if (h) { h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop'); }
  });
  function bumpFav() {
    if (!favCount) return;
    favCount.classList.remove('bump'); void favCount.offsetWidth; favCount.classList.add('bump');
  }
  renderFavs();

  /* ═══════════════ 2. ASSISTANT CHAT ═══════════════ */
  var FAQ = {
    delivery: 'GTA delivery is free today from 6PM to 10PM. Shipping is available across Canada. Outside the GTA, delivery charges may apply and are confirmed after the order.',
    prices: 'Prices are in CAD and are per piece. Some catalogue products say "Price on request" \u2014 for those, use "Ask for a quote" on the product card.',
    order: 'Add priced items to your cart, open checkout and fill in the form. WhatsApp opens with your order ready \u2014 just tap send. Sleep Heaven then contacts you to confirm your order and delivery slot. No account needed.',
    offer: 'Every product has a "Make an offer" button: tell us the price you have in mind and the team confirms the final price on WhatsApp.',
    sizes: 'Typical bed widths: Single 39", Double 54", Queen 60", King 78". One adult is comfortable on a Single; for two adults pick Queen or Double. Each product card shows the sizes available.',
    mattresses: 'Mattress options are near the top of the page with pictures, size choices and CAD prices. Pick a size, then add to cart or make an offer.'
  };
  var CHIPS = ['Mattresses', 'Prices', 'Sizes', 'Delivery', 'How to order', 'Make an offer', 'Talk to the team'];
  var STOP = ('a an the i me my we our you your is are was be am do does did have has any some for to of in on at it its this that these those ' +
    'what which who how much many show find need want looking look can could would please with and or but if then than ' +
    'there here get got give tell about price prices cost costs size sizes under below less max upto within budget dollars dollar cad ' +
    'cheap cheapest cheaper lowest affordable best good nice').split(' ');

  var launcher, panel, msgs, form, input, chipsBar;
  var chatOpen = false, greeted = false, catalogPromise = null;

  function buildChat() {
    launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'chatLauncher';
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('aria-controls', 'shChat');
    launcher.innerHTML = '<span class="live" aria-hidden="true"></span>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>' +
      '<span>Ask us</span>';

    panel = document.createElement('section');
    panel.className = 'chatPanel';
    panel.id = 'shChat';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Sleep Heaven assistant');
    panel.innerHTML =
      '<div class="chatHead"><div class="avatar" aria-hidden="true">SH</div>' +
      '<div><h2>Sleep Heaven Assistant</h2><p>Automated helper \u00b7 replies instantly</p></div>' +
      '<span class="spacer"></span><button type="button" class="chatClose" aria-label="Close assistant">&times;</button></div>' +
      '<div class="chatMsgs" data-lenis-prevent aria-live="polite"></div>' +
      '<div class="chatChips" aria-label="Quick questions"></div>' +
      '<form class="chatForm" autocomplete="off"><input type="text" name="q" placeholder="Ask about products, prices, delivery\u2026" aria-label="Your question" maxlength="200"><button type="submit">Send</button></form>' +
      '<div class="chatNote">Automated answers. For anything else, <a href="' + esc(waUrl('Hello Sleep Heaven. I have a question.')) + '" target="_blank" rel="noopener">chat with the team on WhatsApp</a>.</div>';

    document.body.appendChild(launcher);
    document.body.appendChild(panel);
    msgs = $('.chatMsgs', panel);
    form = $('.chatForm', panel);
    input = $('input', form);
    chipsBar = $('.chatChips', panel);

    CHIPS.forEach(function (label) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', function () { ask(label); });
      chipsBar.appendChild(b);
    });
    launcher.addEventListener('click', openChat);
    $('.chatClose', panel).addEventListener('click', closeChat);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = input.value.trim();
      if (!v) return;
      input.value = '';
      ask(v);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (chatOpen) closeChat();
      closeFav();
    });
  }

  function openChat() {
    chatOpen = true;
    panel.classList.add('open');
    launcher.setAttribute('aria-expanded', 'true');
    if (!greeted) {
      greeted = true;
      botSay('Hi! I\u2019m the Sleep Heaven assistant \u2014 an automated helper. Ask me about mattresses, bed frames, prices, sizes, delivery or how to order.');
    }
    prepareCatalog();
    setTimeout(function () { input.focus(); }, 60);
  }
  function closeChat() {
    chatOpen = false;
    panel.classList.remove('open');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.focus();
  }

  function scrollMsgs() { msgs.scrollTop = msgs.scrollHeight; }
  function addNode(node) { msgs.appendChild(node); scrollMsgs(); return node; }
  function userSay(text) {
    var d = document.createElement('div');
    d.className = 'msg user';
    d.textContent = text;
    addNode(d);
  }
  function botSay(text) {
    var d = document.createElement('div');
    d.className = 'msg bot';
    d.textContent = text;
    addNode(d);
  }
  function actions(list) {
    var wrap = document.createElement('div');
    wrap.className = 'msgActions';
    list.forEach(function (a) {
      var el;
      if (a.href) {
        el = document.createElement('a');
        el.href = a.href;
        el.target = '_blank';
        el.rel = 'noopener';
      } else {
        el = document.createElement('button');
        el.type = 'button';
        el.addEventListener('click', a.fn);
      }
      if (a.ghost) el.className = 'ghost';
      el.textContent = a.label;
      wrap.appendChild(el);
    });
    addNode(wrap);
  }
  function typing() {
    var t = document.createElement('div');
    t.className = 'typing';
    t.innerHTML = '<i></i><i></i><i></i>';
    return addNode(t);
  }

  /* ---- catalogue access ---- */
  function allProducts() {
    if (window.SHCatalog) return window.SHCatalog.all();
    return (typeof PRODUCTS !== 'undefined') ? PRODUCTS : [];
  }
  function prepareCatalog() {
    if (catalogPromise || !window.SHCatalog) return catalogPromise;
    catalogPromise = Promise.race([
      window.SHCatalog.ensureAll().catch(function () {}),
      new Promise(function (r) { setTimeout(r, 7000); })
    ]);
    return catalogPromise;
  }
  function fromPrice(p) {
    if (p.priceOnRequest || !p.variants || !p.variants.length) return null;
    return Math.min.apply(null, p.variants.map(function (v) { return Number(v.price); }));
  }

  /* ---- product search ---- */
  var SYN = { twin: 'single', full: 'double', couch: 'sofa', bedframe: 'frame', boxspring: 'spring', mattresses: 'mattress', beds: 'bed', frames: 'frame', springs: 'spring' };
  function words(q) {
    return q.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean).map(function (w) {
      w = SYN[w] || w;
      if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) w = w.slice(0, -1);
      return SYN[w] || w;
    }).filter(function (w) { return STOP.indexOf(w) < 0; });
  }
  function parseBudget(l) {
    var m = l.match(/(?:under|below|less than|max|upto|up to|within|budget(?: of)?|around)\s*\$?\s*(\d{2,5})/) || l.match(/\$\s*(\d{2,5})/);
    return m ? Number(m[1]) : null;
  }
  function searchProducts(q) {
    var l = q.toLowerCase();
    var toks = words(l.replace(/\$?\s*\d{2,5}/g, ' '));
    var budget = parseBudget(l);
    var cheap = /cheap|lowest|affordable|budget|sasta/.test(l);
    var list = allProducts().filter(function (p) { return !budget || (fromPrice(p) != null && fromPrice(p) <= budget); });
    if (!toks.length) return cheap || budget ? sortByPrice(list).slice(0, 12) : [];
    function hay(p) {
      return (p.name + ' ' + p.category + ' ' + (p.details || []).join(' ') + ' ' + (p.variants || []).map(function (v) { return v.label; }).join(' ')).toLowerCase();
    }
    function score(p) {
      var h = hay(p), n = p.name.toLowerCase(), s = 0, hit = 0;
      toks.forEach(function (t) {
        if (h.indexOf(t) >= 0) { hit++; s += n.indexOf(t) >= 0 ? 3 : 1; }
      });
      return { s: s, hit: hit };
    }
    var scored = list.map(function (p) { var r = score(p); return { p: p, s: r.s, hit: r.hit }; });
    var strict = scored.filter(function (x) { return x.hit === toks.length; });
    var res = strict.length ? strict : scored.filter(function (x) { return toks.length > 2 && x.hit >= Math.ceil(toks.length / 2); });
    res.sort(function (a, b) {
      if (cheap || budget) { return (fromPrice(a.p) || 1e9) - (fromPrice(b.p) || 1e9); }
      return b.s - a.s;
    });
    return res.map(function (x) { return x.p; });
  }
  function sortByPrice(list) {
    return list.slice().sort(function (a, b) { return (fromPrice(a) || 1e9) - (fromPrice(b) || 1e9); });
  }
  function productCard(p) {
    var price = fromPrice(p);
    var img = window.SHCatalog ? window.SHCatalog.image(p) : '';
    var sizes = (p.variants || []).slice(0, 3).map(function (v) { return v.label; }).join(' \u00b7 ');
    var d = document.createElement('div');
    d.className = 'pCard';
    d.innerHTML = (img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" loading="lazy">' : '<div class="noImg"></div>') +
      '<div><b>' + esc(p.name) + '</b><span>' + (price == null ? 'Price on request' : 'From ' + esc(money(price))) + '</span>' +
      (sizes ? '<em>' + esc(sizes) + '</em>' : '') + '<button type="button">View &amp; add to cart</button></div>';
    $('button', d).addEventListener('click', function () {
      showInGrid(p.name);
      if (window.innerWidth <= 640) closeChat();
    });
    return addNode(d);
  }

  /* ---- intent routing ---- */
  var NOUNS = /mattress|frame|bed|spring|foam|bunk|sofa|chair|table|dining|futon|pillow|bamboo|eurotop|orthopedic|upholster|rosemount|single|double|queen|king/;
  function ask(text) {
    userSay(text);
    var l = text.toLowerCase();
    var t = typing();
    var needProducts = NOUNS.test(l) || parseBudget(l) || /cheap|sasta|lowest/.test(l);
    var go = function () {
      if (t.parentNode) t.parentNode.removeChild(t);
      answer(text, l);
    };
    var wait = needProducts ? Promise.resolve(prepareCatalog()) : Promise.resolve();
    wait.then(function () { setTimeout(go, 380); });
  }

  function contactActions(msg) {
    return [
      { label: 'Chat on WhatsApp', href: waUrl(msg || 'Hello Sleep Heaven. I would like product help.') },
      { label: 'Instagram ' + CFG.instagram, href: 'https://instagram.com/' + CFG.instagram.replace('@', ''), ghost: true }
    ];
  }

  function answer(text, l) {
    // quick topic buttons
    if (l === 'mattresses') { botSay(FAQ.mattresses); showResults('mattress', 3); return; }
    if (l === 'talk to the team') { botSay('Happy to connect you with the team. They reply on WhatsApp, and you can also find us on Instagram.'); actions(contactActions()); return; }

    if (/^(hi|hello|hey|hii+|salam|salaam|assalam\w*|aoa|hola|good (morning|evening|afternoon))\b/.test(l) && l.split(/\s+/).length <= 4) {
      botSay('Hello! What are you looking for today \u2014 a mattress, a bed frame, or help with delivery and ordering?'); return;
    }
    if (/\b(thanks|thank you|thx|shukriya|shukria)\b/.test(l)) { botSay('You\u2019re welcome! Anything else I can help with?'); return; }
    if (/\b(human|person|agent|someone|whatsapp|call|phone|contact|talk to|instagram|support|team)\b/.test(l)) {
      botSay('Sure \u2014 the team replies on WhatsApp, and you can also message us on Instagram.');
      actions(contactActions('Hello Sleep Heaven. ' + text)); return;
    }
    if (/\b(refund|return|warranty|exchange|guarantee|assembly|install|cancel)/.test(l)) {
      botSay('I don\u2019t have return, warranty or assembly details on hand, so I don\u2019t want to guess. The team can confirm this for you on WhatsApp.');
      actions(contactActions('Hello Sleep Heaven. I have a question: ' + text)); return;
    }
    if (/\b(track|where is my order|order status)\b/.test(l)) {
      botSay('Orders are confirmed over WhatsApp. Message us your name and phone number and the team will update you on your order and delivery slot.');
      actions(contactActions('Hello Sleep Heaven. I would like an update on my order.')); return;
    }
    if (/\b(deliver|delivery|shipping|ship|arrive|dispatch|gta|how long|kab tak|kitne din)\b/.test(l)) {
      botSay(FAQ.delivery); return;
    }
    if (/\b(offer|discount|coupon|promo|deal|negotiat|cheaper|best price|bargain|sasta|price kam)\b/.test(l) && !/\bunder\b/.test(l)) {
      botSay(FAQ.offer); actions([{ label: 'Browse products', fn: scrollToProducts, ghost: true }]); return;
    }
    if (/\b(how (do|to|can)|checkout|place an order|payment|pay|order kaise)\b/.test(l) && !NOUNS.test(l)) {
      botSay(FAQ.order);
      if (/pay|payment/.test(l)) botSay('I don\u2019t have payment-method details here \u2014 the team confirms everything with you on WhatsApp.');
      return;
    }

    // product search
    var res = searchProducts(l);
    if (res.length) { showProductResults(res, text); return; }

    if (/\b(size|sizes|dimension|dimensions|fit|how big|couple|two people|kid|child|wide|width)\b/.test(l)) { botSay(FAQ.sizes); return; }
    if (/\b(price|prices|cost|how much|qeemat|kitne ka|kitna|rate)\b/.test(l)) { botSay(FAQ.prices); return; }
    if (/\b(order|buy|purchase)\b/.test(l)) { botSay(FAQ.order); return; }

    botSay('I couldn\u2019t find that one. I can help with products and prices, sizes, delivery and how to order \u2014 or the team can answer directly on WhatsApp.');
    actions(contactActions('Hello Sleep Heaven. I have a question: ' + text));
  }

  function showResults(q, n) {
    var res = searchProducts(q);
    if (!res.length) return;
    res.slice(0, n).forEach(productCard);
    actions([{ label: 'See all ' + res.length + ' on the page', fn: function () { showInGrid(q); if (window.innerWidth <= 640) closeChat(); } }]);
  }
  function showProductResults(res, text) {
    botSay(res.length === 1 ? 'I found this one:' : 'Here are the best matches (' + res.length + ' found):');
    res.slice(0, 3).forEach(productCard);
    var q = words(text.replace(/\$?\s*\d{2,5}/g, ' ')).join(' ') || text;
    if (res.length > 3) {
      actions([{ label: 'See all ' + res.length + ' on the page', fn: function () { showInGrid(q); if (window.innerWidth <= 640) closeChat(); } }]);
    }
  }

  buildChat();

  /* ═══════════════ 3. CART-REMINDER ENGINE ═══════════════ */
  var lead = null;
  try { lead = JSON.parse(sessionStorage.getItem('sleepHeavenLead') || 'null'); } catch (e) {}
  var sid = null;
  try {
    sid = localStorage.getItem('sleepHeavenSid');
    if (!sid) { sid = 'sh-' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('sleepHeavenSid', sid); }
  } catch (e) { sid = 'sh-' + Date.now().toString(36); }

  var lastCart = null, snapshot = null, hookTimer = null;

  document.addEventListener('sh:lead', function (e) {
    lead = e.detail;
    if (snapshot) queueHook('cart');
  });
  document.addEventListener('sh:cart', function (e) {
    lastCart = e.detail;
    if (e.detail.count > 0) { snapshot = e.detail; queueHook('cart'); }
    else if (snapshot) { queueHook('cart_emptied'); }
  });
  document.addEventListener('sh:order', function () {
    snapshot = null;
    clearTimeout(hookTimer);
    postHook('order');
  });

  function queueHook(type) {
    clearTimeout(hookTimer);
    hookTimer = setTimeout(function () { postHook(type); }, 1500);
  }
  function canContact() {
    return !!(lead && lead.consent && (lead.phone || lead.email));
  }
  function postHook(type) {
    if (!CFG.reminderWebhook || !canContact()) return;
    var src = snapshot || lastCart || { items: [], subtotal: 0 };
    var now = Date.now();
    var payload = {
      type: type,                                   // cart | cart_emptied | order
      sessionId: sid,
      at: new Date(now).toISOString(),
      remindAt: new Date(now + CFG.reminderDelayMs).toISOString(),
      delayMinutes: Math.round(CFG.reminderDelayMs / 60000),
      discountPercent: CFG.discountPercent,
      currency: 'CAD',
      customer: {
        name: lead.name || '',
        phone: lead.phone || '',
        email: lead.email || '',
        preferredChannel: lead.phone ? 'whatsapp' : 'email'
      },
      items: (src.items || []).map(function (i) {
        return { name: i.name, variant: i.variant, colour: i.colour || '', quantity: i.quantity, price: i.price };
      }),
      subtotal: src.subtotal || 0,
      page: location.origin + location.pathname
    };
    try {
      fetch(CFG.reminderWebhook, {
        method: 'POST', mode: 'no-cors', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(payload)
      }).catch(function () {});
    } catch (e) {}
  }

  // On page 10% popup (logic lives in app.js): add a WhatsApp button that sends the cart to the team.
  var abModal = document.getElementById('abandonedModal');
  if (abModal && 'MutationObserver' in window) {
    new MutationObserver(function () {
      if (!abModal.classList.contains('open')) return;
      var box = $('.modal', abModal);
      var a = $('.waNudge', box);
      if (!a) {
        a = document.createElement('a');
        a.className = 'waNudge';
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = 'Message us on WhatsApp';
        box.appendChild(a);
      }
      a.href = waUrl(cartMessage());
    }).observe(abModal, { attributes: true, attributeFilter: ['class'] });
  }
  function cartMessage() {
    var c = snapshot || lastCart;
    var lines = ['Hello Sleep Heaven.', 'I left items in my cart and would like my ' + CFG.discountPercent + '% discount.'];
    if (c && c.items && c.items.length) {
      lines.push('', 'Cart:');
      c.items.forEach(function (i, n) {
        lines.push((n + 1) + '. ' + i.name + ' (' + i.variant + (i.colour ? ', ' + i.colour : '') + ') x ' + i.quantity);
      });
      lines.push('Subtotal: ' + money(c.subtotal));
    }
    if (lead) {
      if (lead.name) lines.push('', 'Name: ' + lead.name);
      if (lead.phone) lines.push('Phone: ' + lead.phone);
      if (lead.email) lines.push('Email: ' + lead.email);
    }
    return lines.join('\n');
  }

  /* ═══════════════ 4. FLY-TO-CART / FLY-TO-FAVOURITES ═══════════════ */
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function bump(el) {
    if (!el) return;
    el.classList.remove('iconBump'); void el.offsetWidth; el.classList.add('iconBump');
  }

  function flyFrom(srcEl, target, kind, done) {
    if (!srcEl || !target || reduced || !target.animate) { bump(target); if (done) done(); return; }
    var holder = srcEl.closest ? srcEl.closest('.card, .arrivalCard, .heroProductWrap, .lovedCard, .pCard, .favItem') : null;
    var img = holder ? holder.querySelector('img') : null;
    var hasImg = !!(img && img.naturalWidth);
    var fr = (hasImg ? img : srcEl).getBoundingClientRect();
    var to = target.getBoundingClientRect();
    var size = hasImg ? Math.max(60, Math.min(104, fr.width * 0.38)) : 26;
    var h = size / 2;
    var x0 = fr.left + fr.width / 2, y0 = fr.top + fr.height / 2;
    var x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
    var cx = (x0 + x1) / 2 + (x1 > x0 ? -40 : 40);          // control point: arcs up and over
    var cy = Math.max(20, Math.min(y0, y1) - 150);

    var el = document.createElement('div');
    el.className = 'flyItem ' + kind + (hasImg ? '' : ' flyBare');
    el.style.width = el.style.height = size + 'px';
    if (hasImg) el.style.backgroundImage = 'url("' + (img.currentSrc || img.src) + '")';
    if (kind === 'fav') el.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4.3 2.4h.1C11.3 6.1 12.7 5 14.7 5c3.3 0 5.1 3.4 3.6 6.8C16.2 16.4 12 21 12 21z"/></svg>';
    document.body.appendChild(el);

    var N = 18, frames = [];
    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;      // ease in-out
      var x = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * cx + e * e * x1;
      var y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * cy + e * e * y1;
      var s = 1 - 0.82 * e, r = (kind === 'fav' ? 360 : -18 + 40 * e) * e;
      frames.push({ transform: 'translate3d(' + (x - h) + 'px,' + (y - h) + 'px,0) scale(' + s.toFixed(3) + ') rotate(' + r.toFixed(1) + 'deg)', opacity: t > 0.88 ? 1 - (t - 0.88) * 5 : 1 });
    }
    var a = el.animate(frames, { duration: 900, easing: 'linear', fill: 'forwards' });
    var finished = false;
    function end() { if (finished) return; finished = true; el.remove(); bump(target); if (done) done(); }
    a.onfinish = end; a.oncancel = end;
    setTimeout(end, 1400);                                    // safety net
  }

  window.SHFly = {
    cart: function (srcEl, done) { flyFrom(srcEl, document.getElementById('cartButton'), 'cart', done); },
    fav: function (srcEl, done) { flyFrom(srcEl, document.getElementById('favButton'), 'fav', done); }
  };

  document.addEventListener('click', function (e) {
    var h = e.target.closest && e.target.closest('.favBtn');
    if (h && h.classList.contains('isFav')) window.SHFly.fav(h);   // only when it was just added
  });

  /* ═══════════════ 5. SIMPLE WAVE EDGES (only where the background colour changes) ═══════════════ */
  (function waves() {
    var W = 2880;
    function sine(y, amp, period, shift) {
      var x = -period + shift;
      var d = 'M' + x + ' ' + y + ' Q ' + (x + period / 4) + ' ' + (y - 2 * amp) + ' ' + (x + period / 2) + ' ' + y;
      for (x = x + period; x <= W + period; x += period / 2) d += ' T ' + x + ' ' + y;
      return d + ' V 90 H ' + (-period) + ' Z';
    }
    function make(type, fromColor, toColor) {
      var div = document.createElement('div');
      div.className = 'wave wave--' + type;
      div.setAttribute('aria-hidden', 'true');
      if (fromColor) div.style.setProperty('--from', fromColor);
      if (toColor) div.style.setProperty('--to', toColor);
      var vb = 'viewBox="0 0 ' + W + ' 90" preserveAspectRatio="none"';
      div.innerHTML =
        '<svg class="waveBack" ' + vb + '><path d="' + sine(44, 14, 720, 200) + '"/></svg>' +
        '<svg class="waveFront" ' + vb + '><path d="' + sine(52, 16, 1440, 0) + '"/></svg>';
      return div;
    }
    function before(id, type, from, to) {
      var el = document.getElementById(id);
      if (el && el.parentNode) el.parentNode.insertBefore(make(type, from, to), el);
    }
    before('arrivals', 'solid', 'var(--ink)', 'var(--cream)');
    before('mostloved', 'solid', 'var(--cream)', 'var(--ink)');
    before('reviews', 'overlap', null, 'var(--cream)');
    before('mattresses', 'overlap', null, 'var(--cream)');
  })();

  /* ═══════════════ 6. CATALOGUE TABS (Mattresses | All products | Price list) ═══════════════ */
  (function shopTabs() {
    var TABS = [
      { key: 'mattresses', label: 'Mattresses' },
      { key: 'products', label: 'All products' },
      { key: 'pricing', label: 'Price list' }
    ];
    var first = document.getElementById('mattresses');
    if (!first || !first.parentNode) return;
    var bar = document.createElement('div');
    bar.className = 'shopTabs';
    bar.id = 'shopTabs';
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('aria-label', 'Catalogue');
    TABS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-tab', t.key);
      b.textContent = t.label;
      b.addEventListener('click', function () { show(t.key, true); });
      bar.appendChild(b);
    });
    first.parentNode.insertBefore(bar, first);

    function refresh() { if (window.ScrollTrigger) { try { window.ScrollTrigger.refresh(); } catch (e) {} } }
    function show(key, scroll) {
      var known = false;
      TABS.forEach(function (t) {
        var sec = document.getElementById(t.key);
        var on = t.key === key;
        if (on) known = true;
        if (sec) sec.classList.toggle('tabHidden', !on);
      });
      if (!known) return null;
      bar.querySelectorAll('button').forEach(function (b) {
        var on = b.getAttribute('data-tab') === key;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      refresh();
      if (scroll) {
        var top = bar.getBoundingClientRect().top + window.scrollY - 70;
        if (window.__lenis) window.__lenis.scrollTo(top, { duration: 0.7 }); else window.scrollTo({ top: top, behavior: 'smooth' });
      }
      return bar;
    }
    window.SHTabs = {
      show: function (key) { return show(key, false); },
      reveal: function (id) {                          // anchors like #products or #pricing
        var key = String(id).replace('#', '');
        return TABS.some(function (t) { return t.key === key; }) ? show(key, false) : null;
      }
    };
    var start = (location.hash || '').replace('#', '');
    show(TABS.some(function (t) { return t.key === start; }) ? start : 'mattresses', false);
  })();

  // Featured mattresses: show the first 9, the rest on request (keeps the page short)
  (function mattressLimit() {
    var grid = document.getElementById('mattressGrid');
    if (!grid || !grid.parentNode) return;
    var LIMIT = 9, expanded = false;
    var wrap = document.createElement('div');
    wrap.className = 'showMoreWrap';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'showMoreBtn';
    wrap.appendChild(btn);
    grid.parentNode.insertBefore(wrap, grid.nextSibling);
    function apply() {
      var n = grid.children.length;
      for (var i = 0; i < n; i++) grid.children[i].classList.toggle('moreHidden', !expanded && i >= LIMIT);
      wrap.hidden = n <= LIMIT;
      btn.textContent = expanded ? 'Show fewer' : 'Show all ' + n + ' mattresses';
    }
    btn.addEventListener('click', function () {
      expanded = !expanded;
      apply();
      if (window.ScrollTrigger) { try { window.ScrollTrigger.refresh(); } catch (e) {} }
    });
    if ('MutationObserver' in window) new MutationObserver(apply).observe(grid, { childList: true });
    apply();
  })();

  /* ═══════════════ 7. MOBILE MENU ═══════════════ */
  (function mobileMenu() {
    var actions = document.querySelector('.headerActions');
    var links = document.querySelectorAll('.headerNav a');
    if (!actions || !links.length) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'iconBtn menuBtn';
    btn.setAttribute('aria-label', 'Open menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span></span><span></span><span></span>';
    actions.appendChild(btn);

    var nav = document.createElement('nav');
    nav.className = 'mobileNav';
    nav.setAttribute('aria-label', 'Mobile navigation');
    nav.setAttribute('data-lenis-prevent', '');
    var html = '';
    links.forEach(function (a) { html += '<a href="' + esc(a.getAttribute('href')) + '">' + esc(a.textContent) + '</a>'; });
    html += '<a href="#products">PRODUCTS</a><a href="#pricing">PRICING</a>';
    html += '<a class="mobileNavCta" href="' + esc(waUrl('Hello Sleep Heaven. I have a question.')) + '" target="_blank" rel="noopener">CHAT ON WHATSAPP</a>';
    nav.innerHTML = html;
    document.body.appendChild(nav);

    function setOpen(open) {
      nav.classList.toggle('open', open);
      btn.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.documentElement.classList.toggle('menuOpen', open);
      if (window.__lenis) { if (open) window.__lenis.stop(); else window.__lenis.start(); }
    }
    btn.addEventListener('click', function () { setOpen(!nav.classList.contains('open')); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    window.addEventListener('resize', function () { if (window.innerWidth > 768) setOpen(false); });
  })();

  // hide the cart badge while the cart is empty
  (function cartBadgeZero() {
    var badge = document.getElementById('cartBadge');
    if (!badge || !('MutationObserver' in window)) return;
    var sync = function () { badge.hidden = badge.textContent.trim() === '0' || badge.textContent.trim() === ''; };
    new MutationObserver(sync).observe(badge, { childList: true, characterData: true, subtree: true });
    sync();
  })();

  // initial hearts state (cards rendered before this script ran already carry it; this is a safety net)
  syncHearts();
})();
