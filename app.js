const SleepHeavenPreview = (() => {
  const WHATSAPP_NUMBER = '923700572988';
  const ABANDONED_DELAY_MS = 10 * 60 * 1000;
  const PAGE_SIZE = 24;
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

  function startingPrice(product) {
    const prices = (product && product.variants ? product.variants : []).map(v => Number(v.price)).filter(price => Number.isFinite(price));
    return prices.length ? Math.min(...prices) : null;
  }

  function normalizeIndex(index, total) {
    const count = Number(total) || 0;
    if (!count) return 0;
    return ((Number(index) % count) + count) % count;
  }

  function nextIndex(current, total, step) {
    return normalizeIndex((Number(current) || 0) + (Number(step) || 1), total);
  }

  function shouldRotateHero(state) {
    return Boolean(state && Number(state.total) > 1 && !state.paused && !state.hidden && !state.reducedMotion);
  }

  function selectHeroProducts(products) {
    const preferred = ['featured-1','featured-4','featured-5','featured-6'].map(id => products.find(p => p.id === id)).filter(p => p && !p.priceOnRequest && startingPrice(p) !== null);
    if (preferred.length > 1) return preferred;
    return products.filter(p => p.featured && !p.priceOnRequest && startingPrice(p) !== null).slice(0, 4);
  }

  function selectArrivalProducts(products) {
    const priced = products.filter(p => !p.priceOnRequest && startingPrice(p) !== null);
    const later = priced.slice(6, 18);
    return later.length ? later : priced.slice(0, 12);
  }

  function selectPopularPicks(products) {
    const picks = products.filter(p => p.featured && !p.priceOnRequest && startingPrice(p) !== null);
    if (picks.length >= 4) return picks.slice(0, 6);
    return products.filter(p => !p.priceOnRequest && startingPrice(p) !== null).slice(0, 6);
  }

  function clampCarouselIndex(index, total) {
    const max = Math.max(0, (Number(total) || 0) - 1);
    return Math.min(Math.max(0, Number(index) || 0), max);
  }

  function carouselOffset(index, step, maxOffset) {
    const safeStep = Math.max(0, Number(step) || 0);
    const safeMax = Math.max(0, Number(maxOffset) || 0);
    return -Math.min((Number(index) || 0) * safeStep, safeMax);
  }

  function calculateSubtotal(cart) {
    return cart.reduce((sum, item) => sum + (Number(item.price) * Number(item.quantity)), 0);
  }

  function cartCount(cart) {
    return cart.reduce((sum, item) => sum + Number(item.quantity), 0);
  }

  function calculateDiscount(cart, discountApplied) {
    if (!discountApplied) return 0;
    return Math.round(calculateSubtotal(cart) * 0.05 * 100) / 100;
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
      lines.push('Discount 5 percent: ' + money(calculateDiscount(cart, true)));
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

  return { WHATSAPP_NUMBER, ABANDONED_DELAY_MS, PAGE_SIZE, money, filterProducts, pageSlice, nextVisibleLimit, categoryNeedsCatalogue, startingPrice, normalizeIndex, nextIndex, shouldRotateHero, selectHeroProducts, selectArrivalProducts, selectPopularPicks, clampCarouselIndex, carouselOffset, calculateSubtotal, cartCount, calculateDiscount, calculateTotal, shouldShowAbandonedCart, splitLeadName, buildOrderMessage, buildOfferMessage, whatsappUrl };
})();

if (typeof module !== 'undefined') { module.exports = SleepHeavenPreview; }

if (typeof document !== 'undefined') {
  const products = [...PRODUCTS];
  const imageRegistry = { ...PRODUCT_IMAGES };
  const loadedChunks = new Set([1]);
  const loadingChunks = new Map();
  let allChunksLoaded = false;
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
  let heroIndex = 0;
  let heroTimer = null;
  let heroPaused = false;
  let heroChanging = false;
  let arrivalsIndex = 0;
  let arrivalsStartX = null;
  let revealObserver = null;
  const reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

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
  const heroShowcase = document.getElementById('heroShowcase');
  const heroStage = document.getElementById('heroStage');
  const heroImage = document.getElementById('heroImage');
  const heroProductCategory = document.getElementById('heroProductCategory');
  const heroProductName = document.getElementById('heroProductName');
  const heroProductPrice = document.getElementById('heroProductPrice');
  const heroDots = document.getElementById('heroDots');
  const arrivalsViewport = document.getElementById('arrivalsViewport');
  const arrivalsTrack = document.getElementById('arrivalsTrack');
  const arrivalsPrev = document.getElementById('arrivalsPrev');
  const arrivalsNext = document.getElementById('arrivalsNext');
  const categoryTiles = document.getElementById('categoryTiles');
  const popularRow = document.getElementById('popularRow');

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }

  function resolveImage(product) {
    if (!product || !product.image) return '';
    return imageRegistry[product.image] || product.image;
  }

  function observeReveals(root) {
    const scope = root || document;
    const items = scope.querySelectorAll ? scope.querySelectorAll('.reveal:not(.inView)') : [];
    if (reducedMotion || !('IntersectionObserver' in window)) {
      items.forEach(item => item.classList.add('inView'));
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('inView');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { rootMargin: '240px' });
    }
    items.forEach(item => revealObserver.observe(item));
    window.setTimeout(() => {
      items.forEach(item => {
        const rect = item.getBoundingClientRect();
        if (rect.top < window.innerHeight + 240) item.classList.add('inView');
      });
    }, 350);
  }

  function categories() {
    const order = ['All','Featured basic range','Mattresses','Bed Frames','Box Springs','Beds','Bedrooms','Bunkbeds','Upholstery','Dining','Chairs','Coffee Tables','Accessories','Rosemount','Other'];
    const present = new Set(typeof CATALOGUE_CATEGORIES !== 'undefined' ? CATALOGUE_CATEGORIES : products.map(p => p.category));
    return order.filter(c => c === 'All' || c === 'Featured basic range' || present.has(c));
  }

  async function selectCategory(category, shouldScroll) {
    activeCategory = category;
    visibleLimit = SleepHeavenPreview.PAGE_SIZE;
    renderFilters();
    renderCategoryTiles();
    if (SleepHeavenPreview.categoryNeedsCatalogue(activeCategory, searchInput.value)) await loadAllChunks();
    renderProducts();
    renderCategoryTiles();
    if (shouldScroll) document.getElementById('products').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function renderFilters() {
    const box = document.getElementById('filters');
    box.innerHTML = '';
    categories().forEach(category => {
      const button = document.createElement('button');
      button.className = 'filterButton' + (category === activeCategory ? ' active' : '');
      button.textContent = category;
      button.addEventListener('click', () => selectCategory(category, false));
      box.appendChild(button);
    });
  }

  function categoryImageFor(category) {
    const product = category === 'Featured basic range' ? products.find(p => p.featured && resolveImage(p)) : products.find(p => p.category === category && resolveImage(p));
    return product ? resolveImage(product) : '';
  }

  function renderCategoryTiles() {
    if (!categoryTiles) return;
    categoryTiles.innerHTML = categories().filter(category => category !== 'All').map(category => {
      const imageSrc = categoryImageFor(category);
      const image = imageSrc ? '<img loading="lazy" decoding="async" src="' + escapeHtml(imageSrc) + '" alt="' + escapeHtml(category) + '">' : escapeHtml(category.charAt(0));
      const subtitle = category === 'Featured basic range' ? 'Featured products' : 'Browse products';
      return '<button class="categoryTile' + (category === activeCategory ? ' active' : '') + '" type="button" data-category="' + escapeHtml(category) + '"><span class="tileImage">' + image + '</span><span class="tileText">' + escapeHtml(category) + '<span>' + subtitle + '</span></span></button>';
    }).join('');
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

  function cardHtml(product) {
    const imageSrc = resolveImage(product);
    const image = imageSrc ? '<img loading="lazy" decoding="async" src="' + escapeHtml(imageSrc) + '" alt="' + escapeHtml(product.name) + '">' : '<div class="pictureSoon">Picture coming soon<span>' + escapeHtml(product.category) + ' picture area</span></div>';
    const firstPrice = product.variants && product.variants.length ? product.variants[0].price : null;
    const price = product.priceOnRequest ? '<div class="por">Price on request</div>' : '<div class="price" data-price>' + SleepHeavenPreview.money(firstPrice) + '</div>';
    const qty = product.priceOnRequest ? '' : '<div><div class="fieldLabel">Quantity</div><div class="qtyRow"><button class="qtyButton" type="button" data-action="qtyMinus">Less</button><span class="qtyValue" data-qty>1</span><button class="qtyButton" type="button" data-action="qtyPlus">More</button></div></div>';
    const add = product.priceOnRequest ? '' : '<button class="addButton" type="button" data-action="add">Add to cart</button>';
    const offerText = product.priceOnRequest ? 'Ask for a quote' : 'Make an offer';
    const details = product.details && product.details.length ? '<details><summary>Details</summary><ul>' + product.details.map(d => '<li>' + escapeHtml(d) + '</li>').join('') + '</ul></details>' : '';
    const firstColour = product.colours && product.colours.length ? product.colours[0] : '';
    return '<article class="card reveal" data-product-id="' + escapeHtml(product.id) + '" data-variant-index="0" data-colour="' + escapeHtml(firstColour) + '" data-qty="1"><div class="cardImage">' + image + '<span class="badge">' + escapeHtml(badgeText(product)) + '</span></div><div class="cardBody">' +
      '<div class="category">' + escapeHtml(product.category) + '</div><h3>' + escapeHtml(product.name) + '</h3>' + price + variantButtons(product) + colourButtons(product) + qty + details +
      '<div class="cardActions">' + add + '<button class="offerButton" type="button" data-action="offer">' + offerText + '</button></div></div></article>';
  }

  function compactCardHtml(product, label) {
    const imageSrc = resolveImage(product);
    const image = imageSrc ? '<img loading="lazy" decoding="async" src="' + escapeHtml(imageSrc) + '" alt="' + escapeHtml(product.name) + '">' : '<div class="pictureSoon">Picture coming soon<span>' + escapeHtml(product.category) + ' picture area</span></div>';
    const firstColour = product.colours && product.colours.length ? product.colours[0] : '';
    const price = SleepHeavenPreview.startingPrice(product);
    return '<article class="card miniCard reveal" data-product-id="' + escapeHtml(product.id) + '" data-variant-index="0" data-colour="' + escapeHtml(firstColour) + '" data-qty="1"><div class="cardImage miniImage">' + image + '<span class="badge">' + escapeHtml(label || badgeText(product)) + '</span></div><div class="cardBody miniBody"><div class="category">' + escapeHtml(product.category) + '</div><h3>' + escapeHtml(product.name) + '</h3><div class="price miniPrice">From ' + SleepHeavenPreview.money(price) + '</div><div class="cardActions"><button class="addButton" type="button" data-action="add">Add to cart</button><button class="offerButton" type="button" data-action="offer">Make an offer</button></div></div></article>';
  }

  function renderMattresses() {
    const mattresses = products.filter(p => p.category === 'Mattresses');
    mattressGrid.innerHTML = mattresses.map(cardHtml).join('');
    observeReveals(mattressGrid);
  }

  function updateArrivals() {
    if (!arrivalsTrack || !arrivalsViewport) return;
    const items = SleepHeavenPreview.selectArrivalProducts(products);
    arrivalsIndex = SleepHeavenPreview.clampCarouselIndex(arrivalsIndex, items.length);
    const firstCard = arrivalsTrack.children[0];
    const step = firstCard ? firstCard.getBoundingClientRect().width + 18 : 0;
    const maxOffset = Math.max(0, arrivalsTrack.scrollWidth - arrivalsViewport.clientWidth);
    arrivalsTrack.style.transform = 'translateX(' + SleepHeavenPreview.carouselOffset(arrivalsIndex, step, maxOffset) + 'px)';
    arrivalsPrev.disabled = arrivalsIndex <= 0;
    arrivalsNext.disabled = !items.length || arrivalsIndex >= items.length - 1 || maxOffset <= 0;
  }

  function renderArrivals() {
    if (!arrivalsTrack) return;
    arrivalsTrack.innerHTML = SleepHeavenPreview.selectArrivalProducts(products).map(product => compactCardHtml(product, 'Collection')).join('');
    observeReveals(arrivalsTrack);
    updateArrivals();
  }

  function renderPopularPicks() {
    if (!popularRow) return;
    popularRow.innerHTML = SleepHeavenPreview.selectPopularPicks(products).map(product => compactCardHtml(product, 'Featured')).join('');
    observeReveals(popularRow);
  }

  function renderHeroDots() {
    const heroProducts = SleepHeavenPreview.selectHeroProducts(products);
    heroDots.innerHTML = heroProducts.map((product, index) => '<button class="heroDot' + (index === heroIndex ? ' active' : '') + '" type="button" data-hero-index="' + index + '" aria-label="Show ' + escapeHtml(product.name) + '">' + (index + 1) + '</button>').join('');
  }

  function showHeroProduct(index, animate) {
    const heroProducts = SleepHeavenPreview.selectHeroProducts(products);
    if (!heroProducts.length || !heroStage) return;
    if (animate && !reducedMotion && heroChanging) return;
    heroIndex = SleepHeavenPreview.normalizeIndex(index, heroProducts.length);
    const product = heroProducts[heroIndex];
    const apply = () => {
      heroImage.src = resolveImage(product);
      heroImage.alt = product.name;
      heroProductCategory.textContent = product.category;
      heroProductName.textContent = product.name;
      heroProductPrice.textContent = 'From ' + SleepHeavenPreview.money(SleepHeavenPreview.startingPrice(product));
      renderHeroDots();
      heroStage.classList.remove('isChanging');
      heroChanging = false;
    };
    if (!animate || reducedMotion) { apply(); return; }
    if (heroChanging) return;
    heroChanging = true;
    heroStage.classList.add('isChanging');
    window.setTimeout(apply, 220);
  }

  function stopHeroRotation() {
    if (heroTimer) window.clearInterval(heroTimer);
    heroTimer = null;
  }

  function startHeroRotation() {
    stopHeroRotation();
    const heroProducts = SleepHeavenPreview.selectHeroProducts(products);
    if (!SleepHeavenPreview.shouldRotateHero({ paused: heroPaused, hidden: document.hidden, reducedMotion, total: heroProducts.length })) return;
    heroTimer = window.setInterval(() => showHeroProduct(SleepHeavenPreview.nextIndex(heroIndex, heroProducts.length, 1), true), 4500);
  }

  function renderHero() {
    showHeroProduct(0, false);
    startHeroRotation();
  }

  function renderPriceList() {
    const groups = [
      ['Mattresses', PRODUCTS.filter(p => p.category === 'Mattresses')],
      ['Bed frames', PRODUCTS.filter(p => p.category === 'Bed Frames')],
      ['Box springs', PRODUCTS.filter(p => p.category === 'Box Springs')]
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
    observeReveals(grid);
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
    while (!allChunksLoaded) {
      const ok = await loadNextChunk();
      if (!ok) break;
    }
    renderFilters();
    renderCategoryTiles();
  }

  function scheduleIdleLoad() {
    if (allChunksLoaded) return;
    const run = async () => {
      const ok = await loadNextChunk();
      if (ok && activeCategory === 'All' && !searchInput.value.trim()) renderProducts();
      if (allChunksLoaded) renderCategoryTiles();
      if (!allChunksLoaded) scheduleIdleLoad();
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 2500 });
    else window.setTimeout(run, 1200);
  }

  function markCartChanged() {
    lastCartChangeAt = Date.now();
    orderPlaced = false;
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
      discountBox.textContent = 'Discount 5 percent: ' + SleepHeavenPreview.money(discount);
      totalBox.textContent = 'Total: ' + SleepHeavenPreview.money(total);
    } else {
      discountBox.hidden = true;
      totalBox.hidden = true;
      discountBox.textContent = '';
      totalBox.textContent = '';
    }
    const summary = document.getElementById('checkoutSummary');
    if (summary) {
      summary.innerHTML = '<p>Subtotal: ' + SleepHeavenPreview.money(subtotal) + '</p>' + (discountApplied && discount > 0 ? '<p>Discount 5 percent: ' + SleepHeavenPreview.money(discount) + '</p><p>Total: ' + SleepHeavenPreview.money(total) + '</p>' : '');
    }
  }

  function renderCart() {
    cartButton.textContent = 'Cart (' + SleepHeavenPreview.cartCount(cart) + ')';
    if (!cart.length) {
      cartItems.innerHTML = '<p>Your cart is empty.</p>';
    } else {
      cartItems.innerHTML = cart.map((item, index) => '<div class="cartItem"><h4>' + escapeHtml(item.name) + '</h4><div class="cartMeta">Variant: ' + escapeHtml(item.variant) + (item.colour ? '<br>Colour: ' + escapeHtml(item.colour) : '') + '<br>Price: ' + SleepHeavenPreview.money(item.price * item.quantity) + '</div><div class="cartControls"><button class="qtyButton" type="button" data-cart-minus="' + index + '">Less</button><span class="qtyValue">' + item.quantity + '</span><button class="qtyButton" type="button" data-cart-plus="' + index + '">More</button><button class="removeButton" type="button" data-cart-remove="' + index + '">Remove</button></div></div>').join('');
    }
    renderTotals();
    cartItems.querySelectorAll('[data-cart-minus]').forEach(button => button.addEventListener('click', () => { const item = cart[Number(button.dataset.cartMinus)]; const next = Math.max(1, item.quantity - 1); if (next !== item.quantity) { item.quantity = next; markCartChanged(); } renderCart(); }));
    cartItems.querySelectorAll('[data-cart-plus]').forEach(button => button.addEventListener('click', () => { cart[Number(button.dataset.cartPlus)].quantity += 1; markCartChanged(); renderCart(); }));
    cartItems.querySelectorAll('[data-cart-remove]').forEach(button => button.addEventListener('click', () => { const removed = cart.splice(Number(button.dataset.cartRemove), 1)[0]; lastRemovedItem = removed; lastRemovedAt = Date.now(); markCartChanged(); renderCart(); }));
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
    if (action === 'offer') {
      const variant = product.variants && product.variants.length ? product.variants[Number(card.dataset.variantIndex || 0)].label : '';
      openOffer(product, variant);
    }
  }

  function prefillCheckoutFromLead() {
    try {
      const raw = sessionStorage.getItem('sleepHeavenLead');
      if (!raw) return;
      const lead = JSON.parse(raw);
      const split = SleepHeavenPreview.splitLeadName(lead.name);
      if (split.firstName) checkoutForm.elements.firstName.value = split.firstName;
      if (split.lastName) checkoutForm.elements.lastName.value = split.lastName;
      if (lead.phone) checkoutForm.elements.phone.value = lead.phone;
    } catch (error) {}
  }

  function closeLead() { closeModal(leadModal); }

  document.getElementById('leadClose').addEventListener('click', closeLead);
  document.getElementById('leadSkip').addEventListener('click', closeLead);
  document.getElementById('leadForm').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const lead = { name: String(data.get('leadName') || '').trim(), phone: String(data.get('leadPhone') || '').trim() };
    try { sessionStorage.setItem('sleepHeavenLead', JSON.stringify(lead)); } catch (error) {}
    prefillCheckoutFromLead();
    closeLead();
  });

  function dismissAbandoned() {
    abandonedShownFor = abandonedReason === 'removed' ? lastRemovedAt : lastCartChangeAt;
    closeModal(abandonedModal);
  }

  function checkAbandonedCart() {
    const result = SleepHeavenPreview.shouldShowAbandonedCart({ cartCount: SleepHeavenPreview.cartCount(cart), lastCartChangeAt, lastRemovedAt, lastRemovedItem, shownFor: abandonedShownFor, orderPlaced }, Date.now());
    if (!result.show) return;
    abandonedReason = result.reason;
    const message = document.getElementById('abandonedMessage');
    if (result.reason === 'removed' && lastRemovedItem) {
      message.textContent = 'Hi, we noticed you removed ' + lastRemovedItem.name + ' from your cart. Add it back and complete your order now to get 5 percent off.';
    } else {
      message.textContent = 'Hi, we noticed you left items in your cart. Complete your order now and get 5 percent off.';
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
  arrivalsTrack.addEventListener('click', handleCardClick);
  popularRow.addEventListener('click', handleCardClick);
  categoryTiles.addEventListener('click', event => {
    const tile = event.target.closest('[data-category]');
    if (tile) selectCategory(tile.dataset.category, true);
  });
  arrivalsPrev.addEventListener('click', () => { arrivalsIndex = SleepHeavenPreview.clampCarouselIndex(arrivalsIndex - 1, SleepHeavenPreview.selectArrivalProducts(products).length); updateArrivals(); });
  arrivalsNext.addEventListener('click', () => { arrivalsIndex = SleepHeavenPreview.clampCarouselIndex(arrivalsIndex + 1, SleepHeavenPreview.selectArrivalProducts(products).length); updateArrivals(); });
  arrivalsViewport.addEventListener('pointerdown', event => { arrivalsStartX = event.clientX; });
  arrivalsViewport.addEventListener('pointerup', event => {
    if (arrivalsStartX === null) return;
    const delta = event.clientX - arrivalsStartX;
    arrivalsStartX = null;
    if (Math.abs(delta) < 40) return;
    arrivalsIndex = SleepHeavenPreview.clampCarouselIndex(arrivalsIndex + (delta < 0 ? 1 : -1), SleepHeavenPreview.selectArrivalProducts(products).length);
    updateArrivals();
  });
  window.addEventListener('resize', updateArrivals);
  document.getElementById('heroPrev').addEventListener('click', () => { showHeroProduct(SleepHeavenPreview.nextIndex(heroIndex, SleepHeavenPreview.selectHeroProducts(products).length, -1), true); startHeroRotation(); });
  document.getElementById('heroNext').addEventListener('click', () => { showHeroProduct(SleepHeavenPreview.nextIndex(heroIndex, SleepHeavenPreview.selectHeroProducts(products).length, 1), true); startHeroRotation(); });
  heroDots.addEventListener('click', event => {
    const dot = event.target.closest('[data-hero-index]');
    if (!dot) return;
    showHeroProduct(Number(dot.dataset.heroIndex), true);
    startHeroRotation();
  });
  heroShowcase.addEventListener('mouseenter', () => { heroPaused = true; stopHeroRotation(); });
  heroShowcase.addEventListener('mouseleave', () => { heroPaused = false; startHeroRotation(); });
  heroShowcase.addEventListener('focusin', () => { heroPaused = true; stopHeroRotation(); });
  heroShowcase.addEventListener('focusout', event => { if (!heroShowcase.contains(event.relatedTarget)) { heroPaused = false; startHeroRotation(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopHeroRotation(); else startHeroRotation(); });

  document.getElementById('checkoutForm').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const form = { firstName: data.get('firstName'), lastName: data.get('lastName'), phone: data.get('phone'), email: data.get('email'), street: data.get('street'), city: data.get('city'), province: data.get('province'), postalCode: data.get('postalCode'), notes: data.get('notes') };
    orderPlaced = true;
    window.open(SleepHeavenPreview.whatsappUrl(SleepHeavenPreview.buildOrderMessage(cart, form, discountApplied)), '_blank');
  });

  document.getElementById('offerForm').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const form = { desiredPrice: data.get('desiredPrice'), quantity: data.get('quantity'), city: data.get('city'), phone: data.get('phone') };
    window.open(SleepHeavenPreview.whatsappUrl(SleepHeavenPreview.buildOfferMessage(offerProduct.product, offerProduct.variant, form)), '_blank');
  });

  const helpAnswers = {
    Mattresses: 'Mattress entries are shown near the top with pictures, size choices and CAD prices. Choose a mattress, choose a size, then add it to your cart or make an offer.',
    Prices: 'Prices are in CAD and are per piece. Some catalogue products say Price on request. For those products, use Ask for a quote.',
    Delivery: 'GTA delivery is free today from 6PM to 10PM. Shipping is available across Canada. Outside the GTA, delivery charges may apply and are confirmed after the order.',
    'How to order': 'Add priced items to your cart. Open checkout and complete the form. WhatsApp will open with your order ready. Tap send in WhatsApp. Sleep Heaven will contact you to confirm your order and delivery slot.'
  };
  document.getElementById('helpButton').addEventListener('click', () => document.getElementById('helpPanel').classList.toggle('open'));
  document.querySelectorAll('[data-help]').forEach(button => button.addEventListener('click', () => { document.getElementById('helpAnswer').textContent = helpAnswers[button.dataset.help]; }));

  if (typeof SITE_IMAGES !== 'undefined' && SITE_IMAGES.bedroom) document.getElementById('whyImage').src = SITE_IMAGES.bedroom;
  document.getElementById('whatsappContact').href = SleepHeavenPreview.whatsappUrl('Hello Sleep Heaven. I would like product help.');

  renderHero();
  renderFilters();
  renderCategoryTiles();
  renderMattresses();
  renderArrivals();
  renderPopularPicks();
  renderPriceList();
  renderProducts();
  renderCart();
  observeReveals(document);
  prefillCheckoutFromLead();
  openModal(leadModal);
  setInterval(checkAbandonedCart, 1000);
  scheduleIdleLoad();
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && !allChunksLoaded) loadNextChunk();
    }, { rootMargin: '500px' });
    observer.observe(document.getElementById('loadWrap'));
  }
}
