const SleepHeavenPreview = (() => {
  const WHATSAPP_NUMBER = '923700572988';
  const ABANDONED_DELAY_MS = 10 * 60 * 1000;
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

  return { WHATSAPP_NUMBER, ABANDONED_DELAY_MS, money, filterProducts, calculateSubtotal, cartCount, calculateDiscount, calculateTotal, shouldShowAbandonedCart, splitLeadName, buildOrderMessage, buildOfferMessage, whatsappUrl };
})();

if (typeof module !== 'undefined') { module.exports = SleepHeavenPreview; }

if (typeof document !== 'undefined') {
  const products = PRODUCTS;
  let activeCategory = 'All';
  let cart = [];
  let offerProduct = null;
  let discountApplied = false;
  let lastCartChangeAt = null;
  let lastRemovedItem = null;
  let lastRemovedAt = null;
  let abandonedShownFor = null;
  let abandonedReason = '';
  let orderPlaced = false;
  const grid = document.getElementById('productGrid');
  const resultLine = document.getElementById('resultLine');
  const searchInput = document.getElementById('searchInput');
  const cartDrawer = document.getElementById('cartDrawer');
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

  function categories() {
    const order = ['All','Featured basic range','Mattresses','Bed Frames','Box Springs','Beds','Bedrooms','Bunkbeds','Upholstery','Dining','Chairs','Coffee Tables','Accessories','Rosemount','Other'];
    const present = new Set(products.map(p => p.category));
    return order.filter(c => c === 'All' || c === 'Featured basic range' || present.has(c));
  }

  function renderFilters() {
    const box = document.getElementById('filters');
    box.innerHTML = '';
    categories().forEach(category => {
      const button = document.createElement('button');
      button.className = 'filterButton' + (category === activeCategory ? ' active' : '');
      button.textContent = category;
      button.addEventListener('click', () => { activeCategory = category; renderFilters(); renderProducts(); });
      box.appendChild(button);
    });
  }

  function variantOptions(product) {
    return product.variants.map((variant, index) => '<option value="' + index + '">' + escapeHtml(variant.label) + ' · ' + SleepHeavenPreview.money(variant.price) + '</option>').join('');
  }

  function cardHtml(product) {
    const image = product.image ? '<img loading="lazy" src="' + escapeHtml(product.image) + '" alt="' + escapeHtml(product.name) + '">' : '<div class="pictureSoon">Picture coming soon<span>' + escapeHtml(product.category) + ' picture area</span></div>';
    const firstPrice = product.variants.length ? product.variants[0].price : null;
    const price = product.priceOnRequest ? '<div class="por">Price on request</div>' : '<div class="price" data-price>' + SleepHeavenPreview.money(firstPrice) + '</div>';
    const variant = product.variants.length ? '<label>Size or variant<select data-variant>' + variantOptions(product) + '</select></label>' : '';
    const colour = product.colours && product.colours.length ? '<label>Colour<select data-colour>' + product.colours.map(c => '<option>' + escapeHtml(c) + '</option>').join('') + '</select></label>' : '';
    const qty = product.priceOnRequest ? '' : '<div><label>Quantity</label><div class="qtyRow"><button class="qtyButton" type="button" data-qty-minus>Less</button><span class="qtyValue" data-qty>1</span><button class="qtyButton" type="button" data-qty-plus>More</button></div></div>';
    const add = product.priceOnRequest ? '' : '<button class="addButton" type="button" data-add>Add to cart</button>';
    const offerText = product.priceOnRequest ? 'Ask for a quote' : 'Make an offer';
    const details = product.details && product.details.length ? '<details><summary>Details</summary><ul>' + product.details.map(d => '<li>' + escapeHtml(d) + '</li>').join('') + '</ul></details>' : '';
    return '<article class="card" data-product-id="' + escapeHtml(product.id) + '"><div class="cardImage">' + image + '</div><div class="cardBody">' +
      (product.featured ? '<span class="badge">Featured basic range</span>' : '') +
      '<div class="category">' + escapeHtml(product.category) + '</div><h3>' + escapeHtml(product.name) + '</h3>' + price + variant + colour + qty + details +
      '<div class="cardActions">' + add + '<button class="offerButton" type="button" data-offer>' + offerText + '</button></div></div></article>';
  }

  function renderProducts() {
    const visible = SleepHeavenPreview.filterProducts(products, activeCategory, searchInput.value);
    grid.innerHTML = visible.map(cardHtml).join('');
    resultLine.textContent = visible.length + ' products shown.';
    grid.querySelectorAll('.card').forEach(card => {
      const product = products.find(p => p.id === card.dataset.productId);
      const variantSelect = card.querySelector('[data-variant]');
      const priceBox = card.querySelector('[data-price]');
      const qtyBox = card.querySelector('[data-qty]');
      if (variantSelect && priceBox) {
        variantSelect.addEventListener('change', () => { priceBox.textContent = SleepHeavenPreview.money(product.variants[Number(variantSelect.value)].price); });
      }
      const minus = card.querySelector('[data-qty-minus]');
      const plus = card.querySelector('[data-qty-plus]');
      if (minus && qtyBox) minus.addEventListener('click', () => { qtyBox.textContent = Math.max(1, Number(qtyBox.textContent) - 1); });
      if (plus && qtyBox) plus.addEventListener('click', () => { qtyBox.textContent = Number(qtyBox.textContent) + 1; });
      const add = card.querySelector('[data-add]');
      if (add) add.addEventListener('click', () => {
        const variant = product.variants[Number(variantSelect.value)];
        const colourSelect = card.querySelector('[data-colour]');
        const item = { productId: product.id, name: product.name, variant: variant.label, colour: colourSelect ? colourSelect.value : '', price: variant.price, quantity: Number(qtyBox.textContent) };
        const existing = cart.find(x => x.productId === item.productId && x.variant === item.variant && x.colour === item.colour);
        if (existing) existing.quantity += item.quantity; else cart.push(item);
        markCartChanged();
        renderCart(); openCart();
      });
      card.querySelector('[data-offer]').addEventListener('click', () => openOffer(product, variantSelect ? product.variants[Number(variantSelect.value)].label : ''));
    });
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

  function openCart() { cartDrawer.classList.add('open'); }
  function closeCart() { cartDrawer.classList.remove('open'); }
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
    abandonedShownFor = lastCartChangeAt;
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
  document.getElementById('checkoutButton').addEventListener('click', () => {
    if (!cart.length) { alert('Your cart is empty.'); return; }
    prefillCheckoutFromLead();
    renderTotals();
    closeCart(); openModal(checkoutModal);
  });
  document.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', () => closeModal(button.closest('.modalBack'))));
  searchInput.addEventListener('input', renderProducts);
  document.querySelectorAll('[data-category-link]').forEach(link => link.addEventListener('click', () => { activeCategory = link.dataset.categoryLink; renderFilters(); renderProducts(); }));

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
    Mattresses: 'Mattress entries show size choices and CAD prices. Choose a mattress, choose a size, then add it to your cart or make an offer.',
    Prices: 'Prices are in CAD and are per piece. Some catalogue products say Price on request. For those products, use Ask for a quote.',
    Delivery: 'GTA delivery is free today from 6PM to 10PM. Shipping is available across Canada. Outside the GTA, delivery charges may apply and are confirmed after the order.',
    'How to order': 'Add priced items to your cart. Open checkout and complete the form. WhatsApp will open with your order ready. Tap send in WhatsApp. Sleep Heaven will contact you to confirm your order and delivery slot.'
  };
  document.getElementById('helpButton').addEventListener('click', () => document.getElementById('helpPanel').classList.toggle('open'));
  document.querySelectorAll('[data-help]').forEach(button => button.addEventListener('click', () => { document.getElementById('helpAnswer').textContent = helpAnswers[button.dataset.help]; }));

  renderFilters();
  renderProducts();
  renderCart();
  prefillCheckoutFromLead();
  openModal(leadModal);
  setInterval(checkAbandonedCart, 1000);
}
