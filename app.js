const SleepHeavenPreview = (() => {
  const WHATSAPP_NUMBER = '923700572988';
  const ABANDONED_DELAY_MS = 10 * 60 * 1000;
  const PAGE_SIZE = 12;
  const DISCOUNT_AMOUNT = 10; // 10 CAD abandoned cart offer
  const CART_CLEAR_MS = 20 * 60 * 1000;
  const CORE_COMPLETE_CATEGORIES = ['Featured basic range', 'Mattresses', 'Bed Frames', 'Box Springs'];
  const money = value => '$' + Number(value).toLocaleString('en-CA', { minimumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2, maximumFractionDigits: 2 }) + ' CAD';
  const normalize = value => String(value || '').toLowerCase();

  function filterProducts(products, category, query) {
    const q = normalize(query).trim();
    return products.filter(product => {
      const categoryMatch = category === 'All' || (category === 'Featured basic range' ? product.featured : product.category === category);
      if (!categoryMatch) return false;
      if (!q) return true;
      const haystack = normalize([product.name, product.category, (product.details || []).join(' '), (product.variants || []).map(v => v.label).join(' ')].join(' '));
      return haystack.includes(q);
    });
  }

  function pageSlice(products, limit) {
    return products.slice(0, Math.max(0, Number(limit) || PAGE_SIZE));
  }

  function nextVisibleLimit(currentLimit, total) {
    return Math.min(Number(total) || 0, (Number(currentLimit) || PAGE_SIZE) + PAGE_SIZE);
  }

  function categoryNeedsCatalogue(category, query) {
    if (normalize(query).trim()) return true;
    if (category === 'All') return false;
    return !CORE_COMPLETE_CATEGORIES.includes(category);
  }

  function calculateSubtotal(cart) {
    return cart.reduce((sum, item) => sum + (Number(item.price) * Number(item.quantity)), 0);
  }

  function cartCount(cart) {
    return cart.reduce((sum, item) => sum + Number(item.quantity), 0);
  }

  function calculateDiscount(cart, discountApplied) {
    if (!discountApplied) return 0;
    return Math.min(DISCOUNT_AMOUNT, calculateSubtotal(cart));
  }

  function calculateTotal(cart, discountApplied) {
    return Math.round((calculateSubtotal(cart) - calculateDiscount(cart, discountApplied)) * 100) / 100;
  }

  function shouldShowAbandonedCart(state, now) {
    if (state.orderPlaced) return { show: false, reason: '' };
    if (state.lastRemovedItem && state.lastRemovedAt && now - state.lastRemovedAt >= ABANDONED_DELAY_MS && state.shownFor !== state.lastRemovedAt) {
      return { show: true, reason: 'removed' };
    }
    if (state.cartCount > 0 && state.lastCartChangeAt && now - state.lastCartChangeAt >= ABANDONED_DELAY_MS && state.shownFor !== state.lastCartChangeAt) {
      return { show: true, reason: 'cart' };
    }
    return { show: false, reason: '' };
  }

  function splitLeadName(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
  }

  function buildOrderMessage(cart, form, discountApplied) {
    const lines = ['Hello Sleep Heaven.', 'I would like to place an order.', '', 'Order items:'];
    cart.forEach((item, index) => {
      lines.push((index + 1) + '. ' + item.name);
      lines.push('Variant: ' + item.variant);
      if (item.colour) lines.push('Colour: ' + item.colour);
      lines.push('Quantity: ' + item.quantity);
      lines.push('Price: ' + money(item.price * item.quantity));
    });
    lines.push('', 'Subtotal: ' + money(calculateSubtotal(cart)));
    if (discountApplied && calculateDiscount(cart, true) > 0) {
      lines.push('Discount 10 CAD: ' + money(calculateDiscount(cart, true)));
      lines.push('Total: ' + money(calculateTotal(cart, true)));
    }
    lines.push('', 'Customer details:');
    lines.push('First name: ' + form.firstName);
    if (form.lastName) lines.push('Last name: ' + form.lastName);
    lines.push('Phone: ' + form.phone);
    lines.push('Email: ' + form.email);
    lines.push('Street address: ' + form.street);
    lines.push('City: ' + form.city);
    lines.push('Province: ' + form.province);
    lines.push('Postal code: ' + form.postalCode);
    if (form.notes) lines.push('Notes: ' + form.notes);
    lines.push('', 'Please confirm my order and delivery slot.');
    return lines.join('\n');
  }

  function buildOfferMessage(product, variant, form) {
    const lines = ['Hello Sleep Heaven.', 'I would like to make an offer.', '', 'Product: ' + product.name];
    if (variant) lines.push('Variant: ' + variant);
    if (form.desiredPrice) lines.push('My desired price: ' + money(form.desiredPrice));
    lines.push('Quantity: ' + form.quantity);
    lines.push('City: ' + form.city);
    lines.push('Phone: ' + form.phone);
    lines.push('', 'Please confirm the final price.');
    return lines.join('\n');
  }

  function whatsappUrl(message) {
    return 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message);
  }

  return { WHATSAPP_NUMBER, ABANDONED_DELAY_MS, CART_CLEAR_MS, PAGE_SIZE, money, filterProducts, pageSlice, nextVisibleLimit, categoryNeedsCatalogue, calculateSubtotal, cartCount, calculateDiscount, calculateTotal, shouldShowAbandonedCart, splitLeadName, buildOrderMessage, buildOfferMessage, whatsappUrl };
})();

if (typeof module !== 'undefined') { module.exports = SleepHeavenPreview; }

if (typeof document !== 'undefined') {
  const products = [...PRODUCTS];
  const imageRegistry = { ...PRODUCT_IMAGES };
  const loadedChunks = new Set([1]);
  const loadingChunks = new Map();
  let allChunksLoaded = false;
  let neonProductsLoaded = false;
  let activeCategory = 'All';
  let visibleLimit = SleepHeavenPreview.PAGE_SIZE;
  let currentFiltered = [];
  let cart = [];
  let offerProduct = null;
  let discountApplied = false;
  let lastCartChangeAt = null;
  let lastRemovedItem = null;
  let lastRemovedAt = null;
  let abandonedShownFor = null;
  let abandonedReason = '';
  let orderPlaced = false;
  let searchTimer = null;

  const grid = document.getElementById('productGrid');
  const mattressGrid = document.getElementById('mattressGrid');
  const resultLine = document.getElementById('resultLine');
  const loadStatus = document.getElementById('loadStatus');
  const loadMoreButton = document.getElementById('loadMoreButton');
  const searchInput = document.getElementById('searchInput');
  const cartDrawer = document.getElementById('cartDrawer');
  const scrim = document.getElementById('scrim');
  const cartItems = document.getElementById('cartItems');
  const cartSubtotal = document.getElementById('cartSubtotal');
  const cartButton = document.getElementById('cartButton');
  const checkoutModal = document.getElementById('checkoutModal');
  const offerModal = document.getElementById('offerModal');
  const leadModal = document.getElementById('leadModal');
  const abandonedModal = document.getElementById('abandonedModal');
  const checkoutForm = document.getElementById('checkoutForm');

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }

  function resolveImage(product) {
    if (!product || !product.image) return '';
    return imageRegistry[product.image] || product.image;
  }

  function categories() {
    const order = ['All','Featured basic range','Mattresses','Bed Frames','Box Springs','Beds','Bedrooms','Bunkbeds','Upholstery','Dining','Chairs','Coffee Tables','Accessories','Rosemount','Other'];
    const present = new Set(neonProductsLoaded ? products.map(p => p.category) : (typeof CATALOGUE_CATEGORIES !== 'undefined' ? CATALOGUE_CATEGORIES : products.map(p => p.category)));
    return order.filter(c => c === 'All' || c === 'Featured basic range' || present.has(c));
  }

  function renderFilters() {
    const box = document.getElementById('filters');
    box.innerHTML = '';
    categories().forEach(category => {
      const button = document.createElement('button');
      button.className = 'filterButton' + (category === activeCategory ? ' active' : '');
      button.textContent = category;
      button.addEventListener('click', async () => {
        activeCategory = category;
        visibleLimit = SleepHeavenPreview.PAGE_SIZE;
        renderFilters();
        if (SleepHeavenPreview.categoryNeedsCatalogue(activeCategory, searchInput.value)) await loadAllChunks();
        renderProducts();
      });
      box.appendChild(button);
    });
  }

  function badgeText(product) {
    if (product.featured) return 'Featured';
    if (product.category === 'Mattresses') return 'Brand new';
    if (product.priceOnRequest) return 'Quote';
    return 'Brand new';
  }

  function variantButtons(product) {
    if (!product.variants || !product.variants.length) return '';
    return '<div><div class="fieldLabel">Size or variant</div><div class="variantGroup">' + product.variants.map((variant, index) =>
      '<button class="variantButton' + (index === 0 ? ' selected' : '') + '" type="button" data-action="variant" data-index="' + index + '">' + escapeHtml(variant.label) + '</button>'
    ).join('') + '</div></div>';
  }

  function colourButtons(product) {
    if (!product.colours || !product.colours.length) return '';
    return '<div><div class="fieldLabel">Colour</div><div class="colourGroup">' + product.colours.map((colour, index) =>
      '<button class="colourButton' + (index === 0 ? ' selected' : '') + '" type="button" data-action="colour" data-colour="' + escapeHtml(colour) + '">' + escapeHtml(colour) + '</button>'
    ).join('') + '</div></div>';
  }

  /* Favourites: saved in this browser only (localStorage) */
  const favStore = (() => {
    const map = new Map();
    try { JSON.parse(localStorage.getItem('sleepHeavenFavs') || '[]').forEach(f => { if (f && f.id) map.set(f.id, f); }); } catch (error) {}
    const save = () => { try { localStorage.setItem('sleepHeavenFavs', JSON.stringify([...map.values()])); } catch (error) {} };
    const announce = () => document.dispatchEvent(new CustomEvent('sh:favs'));
    return {
      has: id => map.has(id),
      list: () => [...map.values()],
      count: () => map.size,
      toggle(snapshot) { const on = !map.has(snapshot.id); if (on) map.set(snapshot.id, snapshot); else map.delete(snapshot.id); save(); announce(); return on; },
      remove(id) { map.delete(id); save(); announce(); }
    };
  })();
  window.SHFavs = favStore;

  function favButtonHtml(product) {
    const on = favStore.has(product.id);
    return '<button class="favBtn' + (on ? ' isFav' : '') + '" type="button" data-action="fav" aria-pressed="' + on + '" aria-label="' + (on ? 'Remove ' : 'Save ') + escapeHtml(product.name) + (on ? ' from favourites' : ' to favourites') + '" title="Favourite"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4.3 2.4h.1C11.3 6.1 12.7 5 14.7 5c3.3 0 5.1 3.4 3.6 6.8C16.2 16.4 12 21 12 21z" transform="translate(.6 0)"/></svg></button>';
  }

  function cardHtml(product) {
    const imageSrc = resolveImage(product);
    const image = imageSrc ? '<img loading="lazy" decoding="async" src="' + escapeHtml(imageSrc) + '" alt="' + escapeHtml(product.name) + '">' : '<div class="pictureSoon">Picture coming soon<span>' + escapeHtml(product.category) + ' picture area</span></div>';
    const firstPrice = product.variants && product.variants.length ? product.variants[0].price : null;
    const price = product.priceOnRequest ? '<div class="por">Price on request</div>' : '<div class="price" data-price>' + SleepHeavenPreview.money(firstPrice) + '</div>';
    const qty = product.priceOnRequest ? '' : '<div><div class="fieldLabel">Quantity</div><div class="qtyRow"><button class="qtyButton" type="button" data-action="qtyMinus" aria-label="Decrease quantity">&minus;</button><span class="qtyValue" data-qty>1</span><button class="qtyButton" type="button" data-action="qtyPlus" aria-label="Increase quantity">+</button></div></div>';
    const add = product.priceOnRequest ? '' : '<button class="addButton" type="button" data-action="add">Add to cart</button>';
    const offerText = product.priceOnRequest ? 'Ask for a quote' : 'Make an offer';
    const details = product.details && product.details.length ? '<details><summary>Details</summary><ul>' + product.details.map(d => '<li>' + escapeHtml(d) + '</li>').join('') + '</ul></details>' : '';
    const firstColour = product.colours && product.colours.length ? product.colours[0] : '';
    return '<article class="card" data-product-id="' + escapeHtml(product.id) + '" data-variant-index="0" data-colour="' + escapeHtml(firstColour) + '" data-qty="1"><div class="cardImage">' + image + '<span class="badge">' + escapeHtml(badgeText(product)) + '</span>' + favButtonHtml(product) + '</div><div class="cardBody">' +
      '<div class="category">' + escapeHtml(product.category) + '</div><h3>' + escapeHtml(product.name) + '</h3>' + price + variantButtons(product) + colourButtons(product) + qty + details +
      '<div class="cardActions">' + add + '<button class="offerButton" type="button" data-action="offer">' + offerText + '</button></div></div></article>';
  }

  function renderMattresses() {
    const mattresses = products.filter(p => p.category === 'Mattresses');
    mattressGrid.innerHTML = mattresses.map(cardHtml).join('');
  }

  function renderPriceList() {
    const groups = [
      ['Mattresses', products.filter(p => p.category === 'Mattresses')],
      ['Bed frames', products.filter(p => p.category === 'Bed Frames')],
      ['Box springs', products.filter(p => p.category === 'Box Springs')]
    ];
    document.getElementById('priceList').innerHTML = groups.map(([title, items]) => {
      const rows = items.flatMap(product => (product.variants || []).map(variant =>
        '<tr><td>' + escapeHtml(product.name) + '</td><td>' + escapeHtml(variant.label) + '</td><td>' + SleepHeavenPreview.money(variant.price) + '</td></tr>'
      )).join('');
      return '<div class="priceGroup"><h3>' + escapeHtml(title) + '</h3><table class="priceTable"><thead><tr><th>Product</th><th>Size</th><th>Price</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }).join('');
  }

  function renderProducts() {
    currentFiltered = SleepHeavenPreview.filterProducts(products, activeCategory, searchInput.value);
    const slice = SleepHeavenPreview.pageSlice(currentFiltered, visibleLimit);
    grid.innerHTML = slice.map(cardHtml).join('');
    if (allChunksLoaded) {
      resultLine.textContent = 'Showing ' + slice.length + ' of ' + currentFiltered.length + ' products.';
    } else {
      resultLine.textContent = 'Showing ' + slice.length + ' products. More catalogue products load as you browse.';
    }
    const hasMoreLoaded = visibleLimit < currentFiltered.length;
    loadMoreButton.hidden = !hasMoreLoaded && allChunksLoaded;
    loadMoreButton.textContent = hasMoreLoaded ? 'Load more products' : 'Load catalogue products';
  }

  function setLoadStatus(text) {
    loadStatus.textContent = text || '';
  }

  function loadChunk(index) {
    if (neonProductsLoaded) { allChunksLoaded = true; return Promise.resolve(true); }
    if (loadedChunks.has(index)) return Promise.resolve(true);
    if (loadingChunks.has(index)) return loadingChunks.get(index);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'products-' + index + '.js';
      script.async = true;
      script.onload = () => {
        const chunk = window.SleepHeavenChunks && window.SleepHeavenChunks[index];
        if (!chunk || !Array.isArray(chunk.products)) { reject(new Error('Catalogue chunk did not load.')); return; }
        Object.assign(imageRegistry, chunk.images || {});
        const known = new Set(products.map(p => p.id));
        chunk.products.forEach(product => { if (!known.has(product.id)) products.push(product); });
        loadedChunks.add(index);
        loadingChunks.delete(index);
        if ([2,3,4,5,6].every(i => loadedChunks.has(i))) allChunksLoaded = true;
        resolve(true);
      };
      script.onerror = () => { loadingChunks.delete(index); reject(new Error('Catalogue chunk did not load.')); };
      document.body.appendChild(script);
    });
    loadingChunks.set(index, promise);
    return promise;
  }

  async function loadNextChunk() {
    const next = [2,3,4,5,6].find(i => !loadedChunks.has(i));
    if (!next) { allChunksLoaded = true; return true; }
    setLoadStatus('Loading catalogue products.');
    try {
      await loadChunk(next);
      setLoadStatus(allChunksLoaded ? 'Full catalogue loaded.' : '');
      return true;
    } catch (error) {
      setLoadStatus('Catalogue products could not load. Please try Load more products again.');
      return false;
    }
  }

  async function loadAllChunks() {
    if (neonProductsLoaded) { allChunksLoaded = true; renderFilters(); return; }
    while (!allChunksLoaded) {
      const ok = await loadNextChunk();
      if (!ok) break;
    }
    renderFilters();
  }

  async function loadNeonProducts() {
    try {
      const response = await fetch('/api/products', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.products) || !data.products.length) return;
      products.splice(0, products.length, ...data.products);
      neonProductsLoaded = true;
      allChunksLoaded = true;
      visibleLimit = SleepHeavenPreview.PAGE_SIZE;
      const heroProduct = products.find(p => p.id === 'featured-1');
      if (heroProduct) document.getElementById('heroImage').src = resolveImage(heroProduct);
      renderFilters();
      renderMattresses();
      renderPriceList();
      renderProducts();
    } catch (error) {}
  }

  function scheduleIdleLoad() {
    if (allChunksLoaded) return;
    const run = async () => {
      const ok = await loadNextChunk();
      if (ok && activeCategory === 'All' && !searchInput.value.trim()) renderProducts();
      if (!allChunksLoaded) scheduleIdleLoad();
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 2500 });
    else window.setTimeout(run, 1200);
  }

  function markCartChanged() {
    lastCartChangeAt = Date.now();
    orderPlaced = false;
    sendCartEvent();
  }

  let lastCartEventAt = 0;
  function currentLead() {
    try {
      const raw = sessionStorage.getItem('sleepHeavenLead');
      if (raw) return JSON.parse(raw);
      const leads = JSON.parse(localStorage.getItem('sleepHeavenLeads') || '[]');
      return leads.length ? leads[leads.length - 1] : null;
    } catch (error) { return null; }
  }
  function postJson(path, body) {
    try { fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {}); } catch (error) {}
  }
  function sendCartEvent(reason, removedItem) {
    const lead = currentLead();
    if (!lead || !lead.consent || (!lead.phone && !lead.email)) return;
    const now = Date.now();
    const urgent = reason === 'removed' || reason === 'cleared' || reason === 'expired' || reason === 'closed';
    if (!urgent && now - lastCartEventAt < 30000) return;
    lastCartEventAt = now;
    const items = cart.length ? cart.map(item => ({ ...item })) : (removedItem ? [{ ...removedItem }] : []);
    const event = { lead, reason: reason || 'cart', removedItem: removedItem || null, cart: { items, subtotal: SleepHeavenPreview.calculateSubtotal(items), discountAmount: 10 } };
    try { const events = JSON.parse(localStorage.getItem('sleepHeavenCartEvents') || '[]'); events.push({ ...event, createdAt: new Date().toISOString() }); localStorage.setItem('sleepHeavenCartEvents', JSON.stringify(events.slice(-100))); } catch (error) {}
    postJson('/api/leads', event);
  }

  function renderTotals() {
    const subtotal = SleepHeavenPreview.calculateSubtotal(cart);
    const discount = SleepHeavenPreview.calculateDiscount(cart, discountApplied);
    const total = SleepHeavenPreview.calculateTotal(cart, discountApplied);
    cartSubtotal.textContent = 'Subtotal: ' + SleepHeavenPreview.money(subtotal);
    const discountBox = document.getElementById('cartDiscount');
    const totalBox = document.getElementById('cartTotal');
    if (discountApplied && discount > 0) {
      discountBox.hidden = false;
      totalBox.hidden = false;
      discountBox.textContent = 'Discount 10 CAD: ' + SleepHeavenPreview.money(discount);
      totalBox.textContent = 'Total: ' + SleepHeavenPreview.money(total);
    } else {
      discountBox.hidden = true;
      totalBox.hidden = true;
      discountBox.textContent = '';
      totalBox.textContent = '';
    }
    const summary = document.getElementById('checkoutSummary');
    if (summary) {
      summary.innerHTML = '<p>Subtotal: ' + SleepHeavenPreview.money(subtotal) + '</p>' + (discountApplied && discount > 0 ? '<p>Discount 10 CAD: ' + SleepHeavenPreview.money(discount) + '</p><p>Total: ' + SleepHeavenPreview.money(total) + '</p>' : '');
    }
  }

  function announceCart() {
    window.SHCartCount = SleepHeavenPreview.cartCount(cart);
    document.dispatchEvent(new CustomEvent('sh:cart', { detail: {
      items: cart.map(item => ({ ...item })),
      count: SleepHeavenPreview.cartCount(cart),
      subtotal: SleepHeavenPreview.calculateSubtotal(cart),
      discountApplied
    } }));
  }

  function renderCart() {
    // Update cart count badge (the icon button contains SVG + .cartBadge, not plain text)
    var _badgeEl = document.getElementById('cartBadge');
    if (_badgeEl) {
      _badgeEl.textContent = SleepHeavenPreview.cartCount(cart);
    } else {
      cartButton.textContent = 'Cart (' + SleepHeavenPreview.cartCount(cart) + ')';
    }
    cartButton.setAttribute('aria-label', 'Open cart (' + SleepHeavenPreview.cartCount(cart) + ' items)');
    if (!cart.length) {
      cartItems.innerHTML = '<p>Your cart is empty.</p>';
    } else {
      cartItems.innerHTML = cart.map((item, index) => '<div class="cartItem"><h4>' + escapeHtml(item.name) + '</h4><div class="cartMeta">Variant: ' + escapeHtml(item.variant) + (item.colour ? '<br>Colour: ' + escapeHtml(item.colour) : '') + '<br>Price: ' + SleepHeavenPreview.money(item.price * item.quantity) + '</div><div class="cartControls"><button class="qtyButton" type="button" data-cart-minus="' + index + '" aria-label="Decrease quantity">&minus;</button><span class="qtyValue">' + item.quantity + '</span><button class="qtyButton" type="button" data-cart-plus="' + index + '" aria-label="Increase quantity">+</button><button class="removeButton" type="button" data-cart-remove="' + index + '">Remove</button></div></div>').join('');
    }
    renderTotals();
    cartItems.querySelectorAll('[data-cart-minus]').forEach(button => button.addEventListener('click', () => { const item = cart[Number(button.dataset.cartMinus)]; const next = Math.max(1, item.quantity - 1); if (next !== item.quantity) { item.quantity = next; markCartChanged(); } renderCart(); }));
    cartItems.querySelectorAll('[data-cart-plus]').forEach(button => button.addEventListener('click', () => { cart[Number(button.dataset.cartPlus)].quantity += 1; markCartChanged(); renderCart(); }));
    cartItems.querySelectorAll('[data-cart-remove]').forEach(button => button.addEventListener('click', () => { const removed = cart.splice(Number(button.dataset.cartRemove), 1)[0]; lastRemovedItem = removed; lastRemovedAt = Date.now(); markCartChanged(); sendCartEvent(cart.length ? 'removed' : 'cleared', removed); renderCart(); }));
    announceCart();
  }

  function openCart() { cartDrawer.classList.add('open'); scrim.classList.add('open'); }
  function closeCart() { cartDrawer.classList.remove('open'); scrim.classList.remove('open'); }
  function openModal(modal) { modal.classList.add('open'); }
  function closeModal(modal) { modal.classList.remove('open'); }

  function openOffer(product, variant) {
    offerProduct = { product, variant };
    document.getElementById('offerTitle').textContent = product.priceOnRequest ? 'Ask for a quote' : 'Make an offer';
    document.getElementById('offerProductLine').textContent = product.name + (variant ? '. Variant: ' + variant + '.' : '.');
    document.getElementById('desiredPrice').required = !product.priceOnRequest;
    document.getElementById('desiredPriceHelp').textContent = product.priceOnRequest ? 'Your desired price in CAD is optional for a quote.' : 'Your desired price in CAD is required.';
    openModal(offerModal);
  }

  function handleCardClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const card = button.closest('.card');
    if (!card) return;
    const product = products.find(p => p.id === card.dataset.productId);
    if (!product) return;
    const action = button.dataset.action;
    if (action === 'variant') {
      card.dataset.variantIndex = button.dataset.index;
      card.querySelectorAll('.variantButton').forEach(b => b.classList.toggle('selected', b === button));
      const priceBox = card.querySelector('[data-price]');
      if (priceBox) priceBox.textContent = SleepHeavenPreview.money(product.variants[Number(button.dataset.index)].price);
    }
    if (action === 'colour') {
      card.dataset.colour = button.dataset.colour;
      card.querySelectorAll('.colourButton').forEach(b => b.classList.toggle('selected', b === button));
    }
    if (action === 'qtyMinus' || action === 'qtyPlus') {
      const current = Number(card.dataset.qty || 1);
      const next = action === 'qtyPlus' ? current + 1 : Math.max(1, current - 1);
      card.dataset.qty = String(next);
      const qtyBox = card.querySelector('[data-qty]');
      if (qtyBox) qtyBox.textContent = String(next);
    }
    if (action === 'add') {
      const variant = product.variants[Number(card.dataset.variantIndex || 0)];
      const item = { productId: product.id, name: product.name, variant: variant.label, colour: card.dataset.colour || '', price: variant.price, quantity: Number(card.dataset.qty || 1) };
      const existing = cart.find(x => x.productId === item.productId && x.variant === item.variant && x.colour === item.colour);
      if (existing) existing.quantity += item.quantity; else cart.push(item);
      markCartChanged();
      renderCart(); openCart();
    }
    if (action === 'fav') {
      const first = product.variants && product.variants.length ? product.variants[0].price : null;
      const on = favStore.toggle({ id: product.id, name: product.name, category: product.category, image: resolveImage(product), price: first, priceOnRequest: !!product.priceOnRequest });
      button.classList.toggle('isFav', on);
      button.setAttribute('aria-pressed', String(on));
      button.setAttribute('aria-label', (on ? 'Remove ' : 'Save ') + product.name + (on ? ' from favourites' : ' to favourites'));
      return;
    }
    if (action === 'offer') {
      const variant = product.variants && product.variants.length ? product.variants[Number(card.dataset.variantIndex || 0)].label : '';
      openOffer(product, variant);
    }
  }

  function prefillCheckoutFromLead() {
    try {
      let raw = sessionStorage.getItem('sleepHeavenLead');
      if (!raw) {
        const leads = JSON.parse(localStorage.getItem('sleepHeavenLeads') || '[]');
        if (leads.length) raw = JSON.stringify(leads[leads.length - 1]);
      }
      if (!raw) return;
      const lead = JSON.parse(raw);
      const split = SleepHeavenPreview.splitLeadName(lead.name);
      if (split.firstName) checkoutForm.elements.firstName.value = split.firstName;
      if (split.lastName) checkoutForm.elements.lastName.value = split.lastName;
      if (lead.phone) checkoutForm.elements.phone.value = lead.phone;
      if (lead.email && checkoutForm.elements.email && !checkoutForm.elements.email.value) checkoutForm.elements.email.value = lead.email;
    } catch (error) {}
  }

  function closeLead() { closeModal(leadModal); try { localStorage.setItem('sleepHeavenLeadSeen', '1'); } catch (error) {} }

  document.getElementById('leadClose').addEventListener('click', closeLead);
  document.getElementById('leadSkip').addEventListener('click', closeLead);
  document.getElementById('leadForm').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const lead = { name: String(data.get('leadName') || '').trim(), phone: String(data.get('leadPhone') || '').trim(), email: String(data.get('leadEmail') || '').trim(), consent: data.get('leadConsent') === 'on', createdAt: new Date().toISOString() };
    try { sessionStorage.setItem('sleepHeavenLead', JSON.stringify(lead)); } catch (error) {}
    try { const leads = JSON.parse(localStorage.getItem('sleepHeavenLeads') || '[]'); leads.push(lead); localStorage.setItem('sleepHeavenLeads', JSON.stringify(leads.slice(-100))); } catch (error) {}
    postJson('/api/leads', { lead, reason: 'lead', cart: { items: cart.map(item => ({ ...item })), subtotal: SleepHeavenPreview.calculateSubtotal(cart), discountAmount: 10 } });
    document.dispatchEvent(new CustomEvent('sh:lead', { detail: lead }));
    prefillCheckoutFromLead();
    closeLead();
  });

  function dismissAbandoned() {
    abandonedShownFor = abandonedReason === 'removed' ? lastRemovedAt : lastCartChangeAt;
    closeModal(abandonedModal);
  }

  function clearExpiredCart() {
    if (orderPlaced || !lastCartChangeAt) return;
    if (SleepHeavenPreview.cartCount(cart) > 0 && Date.now() - lastCartChangeAt >= SleepHeavenPreview.CART_CLEAR_MS) {
      sendCartEvent('expired');
      cart = [];
      discountApplied = false;
      lastRemovedItem = null;
      lastRemovedAt = null;
      abandonedShownFor = null;
      closeModal(abandonedModal);
      renderCart();
    }
  }

  function checkAbandonedCart() {
    const result = SleepHeavenPreview.shouldShowAbandonedCart({ cartCount: SleepHeavenPreview.cartCount(cart), lastCartChangeAt, lastRemovedAt, lastRemovedItem, shownFor: abandonedShownFor, orderPlaced }, Date.now());
    if (!result.show) return;
    abandonedReason = result.reason;
    const message = document.getElementById('abandonedMessage');
    if (result.reason === 'removed' && lastRemovedItem) {
      message.textContent = 'Hi, we noticed you removed ' + lastRemovedItem.name + ' from your cart. Is something stopping your order? Add it back and complete your order now to get 10 CAD off.';
    } else {
      message.textContent = 'Hi, we noticed you left items in your cart. Is something stopping your order? Complete your order now and get 10 CAD off.';
    }
    openModal(abandonedModal);
  }

  document.getElementById('abandonedClose').addEventListener('click', dismissAbandoned);
  document.getElementById('abandonedContinue').addEventListener('click', dismissAbandoned);
  document.getElementById('abandonedApply').addEventListener('click', () => {
    discountApplied = true;
    if (abandonedReason === 'removed' && lastRemovedItem) {
      const item = { ...lastRemovedItem };
      const existing = cart.find(x => x.productId === item.productId && x.variant === item.variant && x.colour === item.colour);
      if (existing) existing.quantity += item.quantity; else cart.push(item);
      lastRemovedItem = null;
      lastRemovedAt = null;
    }
    markCartChanged();
    abandonedShownFor = lastCartChangeAt;
    renderCart();
    closeModal(abandonedModal);
    closeCart();
    prefillCheckoutFromLead();
    openModal(checkoutModal);
  });

  cartButton.addEventListener('click', openCart);
  document.getElementById('closeCart').addEventListener('click', closeCart);
  scrim.addEventListener('click', closeCart);
  document.getElementById('checkoutButton').addEventListener('click', () => {
    if (!cart.length) { alert('Your cart is empty.'); return; }
    prefillCheckoutFromLead();
    renderTotals();
    closeCart(); openModal(checkoutModal);
  });
  document.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', () => closeModal(button.closest('.modalBack'))));
  document.querySelectorAll('.modalBack').forEach(modal => modal.addEventListener('click', event => { if (event.target === modal) closeModal(modal); }));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    closeCart();
    document.querySelectorAll('.modalBack.open').forEach(closeModal);
  });

  searchInput.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(async () => {
      visibleLimit = SleepHeavenPreview.PAGE_SIZE;
      if (SleepHeavenPreview.categoryNeedsCatalogue(activeCategory, searchInput.value)) await loadAllChunks();
      renderProducts();
    }, 250);
  });

  loadMoreButton.addEventListener('click', async () => {
    if (visibleLimit < currentFiltered.length) {
      visibleLimit = SleepHeavenPreview.nextVisibleLimit(visibleLimit, currentFiltered.length);
      renderProducts();
      return;
    }
    if (!allChunksLoaded) {
      const ok = await loadNextChunk();
      if (ok) {
        visibleLimit += SleepHeavenPreview.PAGE_SIZE;
        renderProducts();
      }
    }
  });

  grid.addEventListener('click', handleCardClick);
  mattressGrid.addEventListener('click', handleCardClick);

  document.getElementById('checkoutForm').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const form = { firstName: data.get('firstName'), lastName: data.get('lastName'), phone: data.get('phone'), email: data.get('email'), street: data.get('street'), city: data.get('city'), province: data.get('province'), postalCode: data.get('postalCode'), notes: data.get('notes') };
    orderPlaced = true;
    const orderRecord = { id: 'SH' + Date.now(), createdAt: new Date().toISOString(), items: cart.map(item => ({ ...item })), subtotal: SleepHeavenPreview.calculateSubtotal(cart), discount: SleepHeavenPreview.calculateDiscount(cart, discountApplied), total: SleepHeavenPreview.calculateTotal(cart, discountApplied), customer: form };
    try { const orders = JSON.parse(localStorage.getItem('sleepHeavenOrders') || '[]'); orders.push(orderRecord); localStorage.setItem('sleepHeavenOrders', JSON.stringify(orders.slice(-100))); } catch (error) {}
    postJson('/api/orders', orderRecord);
    document.dispatchEvent(new CustomEvent('sh:order', { detail: { items: cart.map(item => ({ ...item })), phone: form.phone, email: form.email, order: orderRecord } }));
    window.open(SleepHeavenPreview.whatsappUrl(SleepHeavenPreview.buildOrderMessage(cart, form, discountApplied)), '_blank');
  });

  document.getElementById('offerForm').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const form = { desiredPrice: data.get('desiredPrice'), quantity: data.get('quantity'), city: data.get('city'), phone: data.get('phone') };
    window.open(SleepHeavenPreview.whatsappUrl(SleepHeavenPreview.buildOfferMessage(offerProduct.product, offerProduct.variant, form)), '_blank');
  });

  const heroProduct = products.find(p => p.id === 'featured-1');
  if (heroProduct) document.getElementById('heroImage').src = resolveImage(heroProduct);
  if (typeof SITE_IMAGES !== 'undefined' && SITE_IMAGES.bedroom) document.getElementById('whyImage').src = SITE_IMAGES.bedroom;
  document.getElementById('whatsappContact').href = SleepHeavenPreview.whatsappUrl('Hello Sleep Heaven. I would like product help.');

  window.SHCatalog = { all: () => products, ensureAll: loadAllChunks, image: resolveImage };

  renderFilters();
  renderMattresses();
  renderPriceList();
  renderProducts();
  renderCart();
  prefillCheckoutFromLead();
  let leadSeen = null;
  try { leadSeen = localStorage.getItem('sleepHeavenLeadSeen'); } catch (error) {}
  if (!leadSeen) window.setTimeout(() => openModal(leadModal), 2500);
  loadNeonProducts();
  setInterval(() => { clearExpiredCart(); checkAbandonedCart(); }, 1000);
  window.addEventListener('pagehide', () => { if (!orderPlaced && (cart.length || lastRemovedItem)) sendCartEvent('closed', lastRemovedItem); });
  scheduleIdleLoad();
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && !allChunksLoaded) loadNextChunk();
    }, { rootMargin: '500px' });
    observer.observe(document.getElementById('loadWrap'));
  }
}
