/**
 * motion.js — Sleep Heaven UI animations & hero logic
 * Uses GSAP, ScrollTrigger, Lenis (loaded from CDN before this file).
 * Respects prefers-reduced-motion throughout.
 * No product data, cart, or checkout logic is modified here.
 */

(function () {
  'use strict';

  /* ── Reduced motion check ──────────────────────── */
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Wait for GSAP + Lenis to be ready ─────────── */
  var libWaitStart = Date.now();
  function waitForLibs(cb) {
    if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
      cb();
    } else if (Date.now() - libWaitStart > 6000) {
      // CDN blocked / offline: show everything without animation
      document.documentElement.classList.add('motion-failed');
    } else {
      setTimeout(function () { waitForLibs(cb); }, 50);
    }
  }

  waitForLibs(function () {
    /* ── Register ScrollTrigger ─────────────────── */
    gsap.registerPlugin(ScrollTrigger);

    /* ── Lenis smooth scroll ────────────────────── */
    var lenis;
    if (!reduced && typeof Lenis !== 'undefined') {
      lenis = new Lenis({ lerp: 0.14, wheelMultiplier: 1.1 });
      window.__lenis = lenis;
      // One single animation loop (GSAP's ticker drives Lenis)
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
      // Connect Lenis to ScrollTrigger
      lenis.on('scroll', ScrollTrigger.update);
    }

    // Smooth-scroll helper (works with or without Lenis)
    function scrollToEl(el, offset) {
      if (!el) return;
      if (lenis) lenis.scrollTo(el, { offset: offset || -72, duration: 1.1 });
      else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // In-page links (#products, #about, ...) go through Lenis
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute('href');
      if (!id || id.length < 2) return;
      var target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      var tabTarget = window.SHTabs ? window.SHTabs.reveal(id) : null;   // catalogue tabs: open the right one first
      scrollToEl(tabTarget || target);
      history.replaceState(null, '', id);
    });

    /* ═══════════════════════════════════════════════
       CUSTOM CURSOR
    ═══════════════════════════════════════════════ */
    var cursor    = document.getElementById('cursor');
    var cursorRing = document.getElementById('cursorRing');
    var isTouchDevice = window.matchMedia('(hover: none)').matches;

    if (cursor && !isTouchDevice) {
      var mx = 0, my = 0;
      var cx = 0, cy = 0;
      var cursorRunning = false;

      // Move with the GPU 'translate' property (no layout), and only
      // run the loop while the mouse is actually moving.
      function animateCursor() {
        cx += (mx - cx) * 0.25;
        cy += (my - cy) * 0.25;
        cursor.style.translate = cx + 'px ' + cy + 'px';
        cursorRing.style.translate = mx + 'px ' + my + 'px';
        if (Math.abs(mx - cx) > 0.3 || Math.abs(my - cy) > 0.3) {
          requestAnimationFrame(animateCursor);
        } else {
          cursorRunning = false;
        }
      }

      document.addEventListener('mousemove', function (e) {
        mx = e.clientX; my = e.clientY;
        if (!cursorRunning) { cursorRunning = true; requestAnimationFrame(animateCursor); }
      }, { passive: true });

      // Switch to "product" cursor over cards
      document.addEventListener('mouseover', function (e) {
        var t = e.target.closest('.arrivalCard, .lovedCard, .card');
        if (t) document.body.classList.add('cursor--product');
        else   document.body.classList.remove('cursor--product');
      });
    }

    /* ═══════════════════════════════════════════════
       HEADER — transparent → solid on scroll
    ═══════════════════════════════════════════════ */
    var header = document.getElementById('siteHeader');
    if (header) {
      header.classList.add('transparent');
      ScrollTrigger.create({
        start: 'top -80',
        onEnter:      function () { header.classList.replace('transparent','solid'); },
        onLeaveBack:  function () { header.classList.replace('solid','transparent'); }
      });
    }

    /* ═══════════════════════════════════════════════
       HEADER SEARCH — scroll to native search input
    ═══════════════════════════════════════════════ */
    var headerSearchBtn = document.getElementById('headerSearch');
    var searchInput = document.getElementById('searchInput');
    if (headerSearchBtn && searchInput) {
      headerSearchBtn.addEventListener('click', function () {
        if (lenis) lenis.scrollTo(searchInput, { offset: -Math.round(window.innerHeight / 2) + 40, duration: 1 });
        else searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(function () { searchInput.focus(); }, 400);
      });
    }

    /* ═══════════════════════════════════════════════
       HERO — build thumbnail rail & switcher
    ═══════════════════════════════════════════════ */
    var heroImg      = document.getElementById('heroImage');
    var heroName     = document.getElementById('heroProductName');
    var heroPrice    = document.getElementById('heroProductPrice');
    var heroRail     = document.getElementById('heroThumbRail');
    var heroWrap     = document.getElementById('heroProductWrap');

    // Pick up to 5 featured products from the loaded products array
    var featuredProducts = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : [])
      .filter(function (p) { return p.featured || p.image; })
      .slice(0, 5);

    function resolveImg(product) {
      if (!product || !product.image) return '';
      if (typeof PRODUCT_IMAGES !== 'undefined' && PRODUCT_IMAGES[product.image])
        return PRODUCT_IMAGES[product.image];
      return product.image;
    }

    var HERO_CUTOUTS = {
      'Queen Size Mattress': 'images/hero-queen-mattress.webp',
      'Metal Bed Frame': 'images/hero-metal-frame.webp',
      'Wooden Bed Frame': 'images/hero-wooden-frame.webp',
      'Box Spring Foundation': 'images/hero-box-spring.webp'
    };

    function heroImgSrc(product) {
      if (product && HERO_CUTOUTS[product.name]) return HERO_CUTOUTS[product.name];
      return resolveImg(product);
    }

    function firstPrice(product) {
      if (product.variants && product.variants.length) {
        return SleepHeavenPreview.money(product.variants[0].price);
      }
      return product.priceOnRequest ? 'Price on request' : '—';
    }

    var activeFeaturedIndex = 0;

    function setHeroProduct(index, animate) {
      var product = featuredProducts[index];
      if (!product) return;

      var imgSrc = heroImgSrc(product);
      if (!imgSrc && heroImg.src) return; // keep current

      activeFeaturedIndex = index;
      if (heroWrap) heroWrap.classList.toggle('isCutout', !!HERO_CUTOUTS[product.name]);

      // Update thumbnails
      var thumbs = heroRail.querySelectorAll('.heroThumb');
      thumbs.forEach(function (t, i) { t.classList.toggle('active', i === index); });

      if (animate && !reduced) {
        gsap.to(heroWrap, {
          opacity: 0, y: 20, duration: .25, ease: 'power2.in',
          onComplete: function () {
            if (imgSrc) heroImg.src = imgSrc;
            heroImg.alt = product.name || 'Featured product';
            heroName.textContent  = product.name || '—';
            heroPrice.textContent = firstPrice(product);
            gsap.to(heroWrap, { opacity: 1, y: 0, duration: .45, ease: 'power2.out' });
          }
        });
      } else {
        if (imgSrc) heroImg.src = imgSrc;
        heroImg.alt = product.name || 'Featured product';
        heroName.textContent  = product.name || '—';
        heroPrice.textContent = firstPrice(product);
        if (heroWrap) { heroWrap.style.opacity = '1'; heroWrap.style.transform = ''; }
      }
    }

    // Build thumbnail rail
    if (heroRail && featuredProducts.length) {
      featuredProducts.forEach(function (product, i) {
        var img = document.createElement('img');
        img.className = 'heroThumb' + (i === 0 ? ' active' : '');
        img.src = resolveImg(product) || '';
        img.alt = product.name || 'Product ' + (i + 1);
        img.width = 72; img.height = 72;
        img.loading = 'lazy'; img.decoding = 'async';
        img.setAttribute('role', 'option');
        img.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
        img.setAttribute('tabindex', '0');
        img.addEventListener('click', function () { setHeroProduct(i, true); });
        img.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setHeroProduct(i, true); }
        });
        heroRail.appendChild(img);
      });
      setHeroProduct(0, false);
    }

    /* ── Hero load animation ──────────────────────── */
    if (!reduced) {
      var heroLine2 = document.getElementById('heroLine2');
      var heroCream = document.getElementById('heroCream');

      var heroTl = gsap.timeline({ delay: .2 });
      if (heroLine2) {
        heroTl.to(heroLine2, {
          letterSpacing: '0em', opacity: 1,
          duration: 1.1, ease: 'power4.out'
        }, 0);
      }
      if (heroWrap) {
        heroTl.to(heroWrap, {
          opacity: 1, y: 0, duration: .9, ease: 'power3.out'
        }, 0.2);
      }
      if (heroCream) {
        heroTl.to(heroCream, {
          transform: 'translateX(0)', duration: .8, ease: 'power3.out'
        }, 0.1);
      }

      /* Hero product parallax on scroll */
      if (heroWrap) {
        ScrollTrigger.create({
          trigger: '#heroSection',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onUpdate: function (self) {
            gsap.set(heroWrap, { y: self.progress * -60 });
          }
        });
      }
    } else {
      // No animation — just show everything
      var heroLine2 = document.getElementById('heroLine2');
      if (heroLine2) { heroLine2.style.letterSpacing = '0'; heroLine2.style.opacity = '1'; }
      if (heroWrap) { heroWrap.style.opacity = '1'; heroWrap.style.transform = ''; }
      var heroCream = document.getElementById('heroCream');
      if (heroCream) heroCream.style.transform = '';
    }

    /* ═══════════════════════════════════════════════
       MARQUEE — populate from placeholders
    ═══════════════════════════════════════════════ */
    var marqueeEl = document.getElementById('heroMarquee');
    if (marqueeEl && typeof SH_MARQUEE_CLAIMS !== 'undefined') {
      // Double for seamless loop
      var allClaims = SH_MARQUEE_CLAIMS.concat(SH_MARQUEE_CLAIMS);
      allClaims.forEach(function (claim) {
        var span = document.createElement('span');
        span.className = 'heroMarqueeItem';
        span.textContent = claim;
        marqueeEl.appendChild(span);
      });
    }

    /* ═══════════════════════════════════════════════
       LATEST ARRIVALS — populate 4 featured products
    ═══════════════════════════════════════════════ */
    var arrivalsTrack = document.getElementById('arrivalsTrack');
    var progressBar   = document.getElementById('arrivalsProgressBar');

    var arrivalProducts = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : [])
      .filter(function (p) { return p.featured && resolveImg(p); })
      .slice(0, 4);

    if (!arrivalProducts.length) {
      // Fall back to any products with images
      arrivalProducts = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : [])
        .filter(function (p) { return resolveImg(p); })
        .slice(0, 4);
    }

    if (arrivalsTrack && arrivalProducts.length) {
      arrivalProducts.forEach(function (product) {
        var card = document.createElement('div');
        card.className = 'arrivalCard';
        card.setAttribute('role', 'listitem');

        var imgSrc = resolveImg(product);
        var priceStr = product.priceOnRequest ? 'Price on request'
          : (product.variants && product.variants.length ? SleepHeavenPreview.money(product.variants[0].price) : '—');

        card.innerHTML =
          '<div class="arrivalImgWrap">' +
            '<img class="arrivalImg" src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(product.name) + '" loading="lazy" decoding="async" width="260" height="300">' +
          '</div>' +
          '<div class="arrivalCardBody">' +
            '<div class="arrivalName">' + escapeHtml(product.name) + '</div>' +
            '<div class="arrivalPrice">' +
              '<span class="arrivalPriceVal">' + escapeHtml(priceStr) + '</span>' +
            '</div>' +
          '</div>';

        // Add-to-cart button (only for non-priceOnRequest with variants)
        if (!product.priceOnRequest && product.variants && product.variants.length) {
          var btn = document.createElement('button');
          btn.className = 'arrivalAddBtn';
          btn.type = 'button';
          btn.setAttribute('data-arrival-add', product.id);
          btn.innerHTML = '<span>ADD TO CART</span><span aria-hidden="true">+</span>';
          card.querySelector('.arrivalCardBody').appendChild(btn);
        }

        arrivalsTrack.appendChild(card);
      });

      /* ── Scroll-scrub scale on arrivals ─────────── */
      if (!reduced) {
        var arrImgs = arrivalsTrack.querySelectorAll('.arrivalImg');
        arrImgs.forEach(function (img) {
          ScrollTrigger.create({
            trigger: img,
            start: 'top 85%',
            end: 'top 20%',
            scrub: true,
            onUpdate: function (self) {
              var s = 1.15 - self.progress * 0.15;
              gsap.set(img, { scale: s });
            }
          });
        });

        /* Stagger entrance */
        var aCards = arrivalsTrack.querySelectorAll('.arrivalCard');
        gsap.set(aCards, { opacity: 0, y: 50 });
        ScrollTrigger.create({
          trigger: arrivalsTrack,
          start: 'top 75%',
          onEnter: function () {
            gsap.to(aCards, {
              opacity: 1, y: 0,
              stagger: 0.12, duration: 0.8,
              ease: 'power3.out'
            });
          },
          once: true
        });
      }

      /* ── Drag / horizontal scroll ───────────────── */
      (function setupDrag(track, bar) {
        var isDragging = false;
        var startX = 0;
        var scrollLeft = 0;

        // Enable overflow scroll for dragging
        track.style.overflowX = 'auto';
        track.style.scrollbarWidth = 'none';
        track.style.msOverflowStyle = 'none';

        function updateBar() {
          if (!bar) return;
          var maxScroll = track.scrollWidth - track.clientWidth;
          if (maxScroll <= 0) { bar.style.width = '100%'; return; }
          var pct = (track.scrollLeft / maxScroll) * 75 + 25;
          bar.style.width = pct + '%';
        }

        track.addEventListener('mousedown', function (e) {
          isDragging = true;
          startX = e.pageX - track.offsetLeft;
          scrollLeft = track.scrollLeft;
          track.style.cursor = 'grabbing';
        });
        document.addEventListener('mousemove', function (e) {
          if (!isDragging) return;
          e.preventDefault();
          var x = e.pageX - track.offsetLeft;
          var walk = (x - startX) * 1.5;
          track.scrollLeft = scrollLeft - walk;
          updateBar();
        });
        document.addEventListener('mouseup', function () {
          isDragging = false;
          track.style.cursor = 'grab';
        });
        track.addEventListener('scroll', updateBar);
        updateBar();
      })(arrivalsTrack, progressBar);

      /* ── Arrivals add-to-cart ──────────────────── */
      arrivalsTrack.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-arrival-add]');
        if (!btn) return;
        var pid = btn.getAttribute('data-arrival-add');
        var allProds = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : []);
        var product = allProds.find(function (p) { return p.id === pid; });
        if (!product || !product.variants || !product.variants.length) return;

        var variant = product.variants[0];
        // fly animation first, then add
        flyToCart(btn);
        // Access cart from app.js scope (defined on window via var in IIFE with document check)
        var cartRef = window._sh_cart || (window._sh_cart = null);
        // The cart array lives in app.js's closure — trigger via the existing addButton path
        // We simulate a card click on the first real card for this product in productGrid
        var realCard = document.querySelector('[data-product-id="' + pid + '"]');
        if (realCard) {
          var addBtn = realCard.querySelector('.addButton');
          if (addBtn) {
            // Silently click but prevent the cart drawer from opening
            var origOpen = window.openCart;
            window.openCart = function () {}; // suppress drawer open
            addBtn.click();
            window.openCart = origOpen;
            return;
          }
        }
        // Fallback: direct cart manipulation if card not rendered yet
        if (typeof cart !== 'undefined') {
          var item = { productId: product.id, name: product.name, variant: variant.label, colour: '', price: variant.price, quantity: 1 };
          var existing = cart.find(function (x) { return x.productId === item.productId && x.variant === item.variant && x.colour === item.colour; });
          if (existing) existing.quantity += 1; else cart.push(item);
          if (typeof markCartChanged === 'function') markCartChanged();
          if (typeof renderCart === 'function') renderCart();
        }
        bumpBadge();
      });

      /* ── Touch swipe progress update on mobile ─── */
      arrivalsTrack.addEventListener('touchmove', function () {
        if (!progressBar) return;
        var maxScroll = arrivalsTrack.scrollWidth - arrivalsTrack.clientWidth;
        if (maxScroll <= 0) return;
        var pct = 25 + (arrivalsTrack.scrollLeft / maxScroll) * 75;
        progressBar.style.width = pct + '%';
      }, { passive: true });
    }

    /* ═══════════════════════════════════════════════
       MOST-LOVED CARDS — populate 3 "best seller" products
    ═══════════════════════════════════════════════ */
    var lovedCards = document.getElementById('mostLovedCards');

    var lovedProducts = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : [])
      .filter(function (p) { return resolveImg(p); });
    // show different products from "Latest arrivals" (which uses the first four)
    lovedProducts = lovedProducts.length >= 7 ? lovedProducts.slice(4, 7) : lovedProducts.slice(0, 3);

    if (lovedCards && lovedProducts.length) {
      lovedProducts.forEach(function (product, i) {
        var imgSrc = resolveImg(product);
        var priceStr = product.priceOnRequest ? 'Price on request'
          : (product.variants && product.variants.length ? SleepHeavenPreview.money(product.variants[0].price) : '—');

        var card = document.createElement('div');
        card.className = 'lovedCard';
        card.setAttribute('tabindex', '0');
        card.setAttribute('role', 'link');
        card.setAttribute('aria-label', product.name);
        card.innerHTML =
          '<div class="lovedCardImgWrap">' +
            (i === 0 ? '<span class="lovedBestSeller">FEATURED</span>' : '') +
            '<img class="lovedCardImg" src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(product.name) + '" loading="lazy" decoding="async" width="460" height="600">' +
            '<div class="lovedCardOverlay" aria-hidden="true"></div>' +
            '<div class="lovedCardLabel">' +
              '<span class="lovedCardName">' + escapeHtml(product.name) + '</span>' +
              '<span class="lovedCardPrice">' + escapeHtml(priceStr) + '</span>' +
            '</div>' +
          '</div>';

        // Click scrolls to product grid with that product visible
        card.addEventListener('click', function () {
          var products = document.getElementById('products');
          if (products) scrollToEl(products);
        });
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') card.click();
        });

        lovedCards.appendChild(card);
      });

      /* Staggered reveal on scroll */
      if (!reduced) {
        var lovedItems = lovedCards.querySelectorAll('.lovedCard');
        gsap.set(lovedItems, { opacity: 0, y: 60 });
        ScrollTrigger.create({
          trigger: lovedCards,
          start: 'top 75%',
          onEnter: function () {
            gsap.to(lovedItems, {
              opacity: 1, y: 0,
              stagger: 0.15, duration: 0.9,
              ease: 'power3.out'
            });
          },
          once: true
        });
      }
    }

    /* ═══════════════════════════════════════════════
       STATEMENT SECTION — scroll-scrub image expansion
    ═══════════════════════════════════════════════ */
    var statImg = document.getElementById('statementImg');
    var whyImg  = document.getElementById('whyImage');

    // Use bedroom image for statement if available
    if (statImg && typeof SITE_IMAGES !== 'undefined' && SITE_IMAGES.bedroom) {
      statImg.src = SITE_IMAGES.bedroom;
    } else if (statImg && whyImg && whyImg.src) {
      statImg.src = whyImg.src;
    } else if (statImg && heroImg && heroImg.src) {
      statImg.src = heroImg.src;
    }

    if (statImg && !reduced) {
      var statText = document.getElementById('statementText');
      ScrollTrigger.create({
        trigger: '#statement',
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: function (self) {
          var p = self.progress;
          // Image is always full-size; we only reveal more of it (cheap, no layout)
          statImg.style.clipPath = 'inset(' + (25 * (1 - p)).toFixed(2) + '% ' + (30 * (1 - p)).toFixed(2) + '%)';
          // fade text in after 60% progress
          if (statText) {
            var textOpacity = p > 0.5 ? Math.min(1, (p - 0.5) * 4) : 0;
            gsap.set(statText, { opacity: textOpacity });
          }
        }
      });
    } else if (statImg && reduced) {
      statImg.style.clipPath = 'none';
      var statText = document.getElementById('statementText');
      if (statText) statText.style.opacity = '1';
    }

    /* ═══════════════════════════════════════════════
       TESTIMONIALS — build cards + carousel
    ═══════════════════════════════════════════════ */
    var tCardsEl    = document.getElementById('testimonialCards');
    var tCarousel   = document.getElementById('testimonialCarousel');
    var tTrack      = document.getElementById('carouselTrack');
    var tDots       = document.getElementById('carouselDots');
    var tClose      = document.getElementById('carouselClose');
    var carouselIdx = 0;

    var testimonials = (typeof SH_TESTIMONIALS !== 'undefined') ? SH_TESTIMONIALS : [];

    if (tCardsEl && testimonials.length) {
      testimonials.forEach(function (t, i) {
        var card = document.createElement('div');
        card.className = 'tCard';
        card.setAttribute('tabindex', '0');
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', 'Read review by ' + t.name);
        card.innerHTML =
          '<p class="tCardQuote">"' + escapeHtml(t.quote) + '"</p>' +
          '<span class="tCardName">' + escapeHtml(t.name) + '</span>' +
          '<span class="tCardRole">' + escapeHtml(t.role) + ' · ' + escapeHtml(t.city) + '</span>';

        card.addEventListener('click', function () { openCarousel(i); });
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCarousel(i); }
        });
        tCardsEl.appendChild(card);
      });

      /* Staggered reveal */
      if (!reduced) {
        var tCardItems = tCardsEl.querySelectorAll('.tCard');
        gsap.set(tCardItems, { opacity: 0, y: 40 });
        ScrollTrigger.create({
          trigger: tCardsEl,
          start: 'top 80%',
          onEnter: function () {
            gsap.to(tCardItems, {
              opacity: 1, y: 0,
              stagger: 0.15, duration: 0.7,
              ease: 'power3.out'
            });
          },
          once: true
        });
      }
    }

    if (tTrack && testimonials.length) {
      testimonials.forEach(function (t) {
        var slide = document.createElement('div');
        slide.className = 'carouselSlide';
        slide.innerHTML =
          '<span class="carouselBigQ" aria-hidden="true">"</span>' +
          '<p class="carouselQuote">' + escapeHtml(t.quote) + '</p>' +
          '<span class="carouselName">' + escapeHtml(t.name) + '</span>' +
          '<span class="carouselRole">' + escapeHtml(t.role) + ' · ' + escapeHtml(t.city) + '</span>';
        tTrack.appendChild(slide);
      });

      testimonials.forEach(function (_, i) {
        var dot = document.createElement('button');
        dot.className = 'carouselDot' + (i === 0 ? ' active' : '');
        dot.type = 'button';
        dot.setAttribute('aria-label', 'Go to review ' + (i + 1));
        dot.addEventListener('click', function () { goCarousel(i); });
        tDots.appendChild(dot);
      });
    }

    function goCarousel(idx) {
      var slides = tTrack ? tTrack.querySelectorAll('.carouselSlide') : [];
      var dots   = tDots  ? tDots.querySelectorAll('.carouselDot')    : [];
      slides.forEach(function (s) { s.classList.remove('active'); });
      dots.forEach(function (d)   { d.classList.remove('active'); });
      carouselIdx = ((idx % slides.length) + slides.length) % slides.length;
      if (slides[carouselIdx]) slides[carouselIdx].classList.add('active');
      if (dots[carouselIdx])   dots[carouselIdx].classList.add('active');
    }

    function openCarousel(startIdx) {
      if (!tCarousel) return;
      tCarousel.hidden = false;
      goCarousel(startIdx || 0);
      tCarousel.focus();
    }

    if (tClose) {
      tClose.addEventListener('click', function () {
        if (tCarousel) tCarousel.hidden = true;
      });
    }
    if (tCarousel) {
      tCarousel.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') tCarousel.hidden = true;
        if (e.key === 'ArrowRight') goCarousel(carouselIdx + 1);
        if (e.key === 'ArrowLeft')  goCarousel(carouselIdx - 1);
      });

      // Swipe support
      var touchStartX = 0;
      tCarousel.addEventListener('touchstart', function (e) { touchStartX = e.touches[0].clientX; }, { passive: true });
      tCarousel.addEventListener('touchend', function (e) {
        var delta = touchStartX - e.changedTouches[0].clientX;
        if (Math.abs(delta) > 40) goCarousel(delta > 0 ? carouselIdx + 1 : carouselIdx - 1);
      });
    }

    /* ═══════════════════════════════════════════════
       CTA SECTION — populate background image + curtain effect
    ═══════════════════════════════════════════════ */
    var ctaBg = document.getElementById('ctaBg');
    if (ctaBg) {
      if (typeof SITE_IMAGES !== 'undefined' && SITE_IMAGES.bedroom) {
        ctaBg.src = SITE_IMAGES.bedroom;
      } else if (statImg && statImg.src) {
        ctaBg.src = statImg.src;
      }
    }

    /* CTA slides over statement section (curtain/stacking) */
    if (!reduced) {
      var ctaSection = document.getElementById('cta');
      if (ctaSection) {
        gsap.set(ctaSection, { y: 60, opacity: 0 });
        ScrollTrigger.create({
          trigger: ctaSection,
          start: 'top 85%',
          onEnter: function () {
            gsap.to(ctaSection, { y: 0, opacity: 1, duration: 0.9, ease: 'power3.out' });
          },
          once: true
        });
      }

      /* CTA card entrance */
      var ctaCard = document.querySelector('.ctaCard');
      if (ctaCard) {
        gsap.set(ctaCard, { y: 40, opacity: 0 });
        ScrollTrigger.create({
          trigger: ctaCard,
          start: 'top 80%',
          onEnter: function () {
            gsap.to(ctaCard, { y: 0, opacity: 1, duration: 0.8, delay: 0.15, ease: 'power3.out' });
          },
          once: true
        });
      }
    }

    /* ═══════════════════════════════════════════════
       FOOTER — thumbnail + wordmark reveal
    ═══════════════════════════════════════════════ */
    var footerThumb = document.getElementById('footerThumb');
    if (footerThumb && heroImg && heroImg.src) {
      footerThumb.src = heroImg.src;
    }

    /* Footer reveal (fixed behind, uncovered on scroll) */
    if (!reduced) {
      var siteFooter = document.getElementById('siteFooter');
      if (siteFooter) {
        var wordmark = siteFooter.querySelector('.footerWordmark');
        gsap.set(siteFooter, { opacity: 0 });
        ScrollTrigger.create({
          trigger: siteFooter,
          start: 'top 90%',
          onEnter: function () {
            gsap.to(siteFooter, { opacity: 1, duration: 0.6, ease: 'power2.out' });
          },
          once: true
        });
        if (wordmark) {
          gsap.set(wordmark, { opacity: 0, y: 30 });
          ScrollTrigger.create({
            trigger: wordmark,
            start: 'top 85%',
            onEnter: function () {
              gsap.to(wordmark, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' });
            },
            once: true
          });
        }
      }
    }

    /* ═══════════════════════════════════════════════
       CART BADGE — bump on add
    ═══════════════════════════════════════════════ */
    var cartBadgeEl = document.getElementById('cartBadge');

    // Intercept cart button update text → also update badge
    var origRenderCart = typeof renderCart === 'function' ? renderCart : null;

    function updateBadgeCount() {
      if (!cartBadgeEl) return;
      // app.js owns the cart; it publishes the count on window.SHCartCount (the old code read a private variable and reset the badge to 0)
      var count = typeof window.SHCartCount === 'number' ? window.SHCartCount : (parseInt(cartBadgeEl.textContent, 10) || 0);
      cartBadgeEl.textContent = count;
      // Keep the original cartButton text in sync
      var cb = document.getElementById('cartButton');
      if (cb) cb.setAttribute('aria-label', 'Open cart (' + count + ' items)');
    }

    // Patch renderCart to also update badge
    if (typeof window !== 'undefined') {
      var _origRender = window.renderCart;
      if (typeof _origRender === 'function') {
        window.renderCart = function () {
          _origRender.apply(this, arguments);
          updateBadgeCount();
        };
      }
    }
    updateBadgeCount();

    function bumpBadge() {
      updateBadgeCount();
      if (cartBadgeEl) {
        cartBadgeEl.classList.remove('bump');
        void cartBadgeEl.offsetWidth; // reflow
        cartBadgeEl.classList.add('bump');
        setTimeout(function () { cartBadgeEl.classList.remove('bump'); }, 300);
      }
    }

    /* ── Fly-to-cart animation ──────────────────── */
    var flyDot = document.getElementById('flyDot');
    var cartIconBtn = document.getElementById('cartButton') || document.querySelector('.cartIconBtn');

    function flyToCart(srcEl) {
      // Preferred: the product photo flies into the cart (extras.js)
      if (window.SHFly && !reduced) { window.SHFly.cart(srcEl, bumpBadge); return; }
      if (!flyDot || !cartIconBtn || reduced) {
        bumpBadge(); return;
      }
      var srcRect  = srcEl.getBoundingClientRect();
      var destRect = cartIconBtn.getBoundingClientRect();

      var startX = srcRect.left + srcRect.width / 2;
      var startY = srcRect.top  + srcRect.height / 2;
      var endX   = destRect.left + destRect.width / 2;
      var endY   = destRect.top  + destRect.height / 2;

      flyDot.style.left    = startX + 'px';
      flyDot.style.top     = startY + 'px';
      flyDot.style.opacity = '1';
      flyDot.style.transform = 'translate(-50%,-50%) scale(1)';

      gsap.to(flyDot, {
        left: endX, top: endY,
        scale: 0.3, opacity: 0,
        duration: .55, ease: 'power3.in',
        onComplete: function () {
          flyDot.style.opacity = '0';
          bumpBadge();
        }
      });
    }

    // Also intercept the main addButton clicks for fly animation
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.addButton');
      if (!btn) return;
      flyToCart(btn);
      // Let the original handleCardClick run; just bump after
      setTimeout(bumpBadge, 20);
    });

    /* ═══════════════════════════════════════════════
       UTILITY
    ═══════════════════════════════════════════════ */
    function escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, function (ch) {
        return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch];
      });
    }

    /* ═══════════════════════════════════════════════
       PHASE 4 — Section heading reveals + mobile hero cycle
    ═══════════════════════════════════════════════ */
    if (!reduced) {
      /* All condensed section headings slide up on enter */
      document.querySelectorAll('.sectionCondensed').forEach(function (el) {
        gsap.set(el, { opacity: 0, y: 30 });
        ScrollTrigger.create({
          trigger: el,
          start: 'top 85%',
          onEnter: function () {
            gsap.to(el, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' });
          },
          once: true
        });
      });

      /* Smaller items: why list, info boxes */
      document.querySelectorAll('.whyList div, .infoBox').forEach(function (el) {
        gsap.set(el, { opacity: 0, y: 20 });
        ScrollTrigger.create({
          trigger: el,
          start: 'top 88%',
          onEnter: function () {
            gsap.to(el, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' });
          },
          once: true
        });
      });
    }

    /* Hero product auto-cycles on mobile (no thumb rail visible) */
    if (featuredProducts.length > 1) {
      var isMobile = window.matchMedia('(max-width: 768px)').matches;
      if (isMobile) {
        var cycleIdx = 0;
        setInterval(function () {
          cycleIdx = (cycleIdx + 1) % featuredProducts.length;
          setHeroProduct(cycleIdx, true);
        }, 4000);
      }
    }

  }); // end waitForLibs

})();
