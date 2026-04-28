/* =====================================================
   JCS Chemical Industries — Main Script  v5
   Premium Interactive Layer
   ===================================================== */

/* ── Footer component loader ────────────────────────── */
(function loadFooter() {
    const inject = () => {
        const slot = document.getElementById("footer-placeholder");
        if (!slot) return;
        fetch("footer.html")
            .then(res => res.ok ? res.text() : Promise.reject(new Error("HTTP " + res.status)))
            .then(html => { slot.outerHTML = html; })
            .catch(err => console.error("Footer load failed:", err));
    };
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", inject);
    } else {
        inject();
    }
})();

/* ── Navbar Toggle ──────────────────────────────────── */
const navToggle = document.getElementById('navToggle');
const navMenu   = document.getElementById('navMenu');

if (navToggle && navMenu) {
    navToggle.addEventListener('click', () => {
        navMenu.classList.toggle('active');
        navToggle.classList.toggle('active');
    });
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth > 768) return;
            navMenu.classList.remove('active');
            navToggle.classList.remove('active');
        });
    });
    document.addEventListener('click', e => {
        if (!navToggle.contains(e.target) && !navMenu.contains(e.target)) {
            navMenu.classList.remove('active');
            navToggle.classList.remove('active');
        }
    });
}

/* ── Active nav link ────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.nav-link').forEach(link => {
        const href = link.getAttribute('href');
        if (href && href.split('#')[0] === currentPage) link.classList.add('active');
    });
});

/* ── Navbar scroll shadow ─────────────────────────── */
window.addEventListener('scroll', () => {
    const navbar = document.querySelector('.navbar');
    if (navbar) navbar.classList.toggle('scrolled', window.scrollY > 50);
}, { passive: true });

/* ─────────────────────────────────────────────────────
   PARALLAX ENGINE
   Smooth, performant parallax for hero and page-headers
   Uses requestAnimationFrame for jank-free motion.
   ───────────────────────────────────────────────────── */
(function initParallax() {
    const HERO_SPEED      = 0.35;   // 0 = none, 1 = full scroll
    const HEADER_SPEED    = 0.28;
    let rafId = null;
    let lastScrollY = window.scrollY;
    let ticking = false;

    function applyParallax() {
        const sy = window.scrollY;

        // Hero video parallax
        const vid = document.getElementById('heroVideo');
        if (vid) {
            // Only parallax while hero is visible
            const heroEl = vid.closest('.hero');
            if (heroEl) {
                const heroH = heroEl.offsetHeight;
                if (sy < heroH) {
                    vid.style.transform = `translateY(${sy * HERO_SPEED}px) scale(1.06)`;
                }
            }
        }

        // Hero content subtle counter-parallax (feels floaty)
        const heroContent = document.querySelector('.hero-content');
        if (heroContent) {
            heroContent.style.transform = `translateY(${sy * -0.12}px)`;
        }

        // Page-header image parallax (inner pages)
        const headerImg = document.querySelector('.page-header-image');
        if (headerImg) {
            const headerEl = headerImg.closest('.page-header');
            if (headerEl) {
                const rect = headerEl.getBoundingClientRect();
                if (rect.bottom > 0 && rect.top < window.innerHeight) {
                    const offset = (sy - headerEl.offsetTop) * HEADER_SPEED;
                    headerImg.style.transform = `translateY(${offset}px) scale(1.05)`;
                }
            }
        }

        ticking = false;
    }

    window.addEventListener('scroll', () => {
        if (!ticking) {
            requestAnimationFrame(applyParallax);
            ticking = true;
        }
    }, { passive: true });

    // Run once on load
    applyParallax();
})();

/* ─────────────────────────────────────────────────────
   INTERSECTION OBSERVER — Unified Scroll Reveal System
   Handles: .reveal, .reveal-left, .reveal-right,
            .reveal-scale, .reveal-stagger, .animate-on-scroll
   ───────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
    const REVEAL_CLASSES = [
        '.reveal',
        '.reveal-left',
        '.reveal-right',
        '.reveal-scale',
        '.fade-in',
        '.animate-on-scroll',
    ];

    const obs = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                obs.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.08,
        rootMargin: '0px 0px -40px 0px',
    });

    const staggerObs = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                staggerObs.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.06,
        rootMargin: '0px 0px -30px 0px',
    });

    // Observe individual reveal elements
    document.querySelectorAll(REVEAL_CLASSES.join(', ')).forEach(el => obs.observe(el));

    // Observe stagger containers
    document.querySelectorAll('.reveal-stagger').forEach(el => staggerObs.observe(el));
});

/* ─────────────────────────────────────────────────────
   GALLERY MODAL
   ───────────────────────────────────────────────────── */
function openImageModal(element) {
    const modal    = document.getElementById('imageModal');
    const modalImg = document.getElementById('modalImage');
    const img      = element.querySelector('img');
    if (modal && modalImg && img) {
        modal.style.display = 'flex';
        modalImg.src = img.src;
    }
}
function closeImageModal() {
    const modal = document.getElementById('imageModal');
    if (modal) modal.style.display = 'none';
}
window.addEventListener('click', e => {
    const imageModal = document.getElementById('imageModal');
    if (imageModal && e.target === imageModal) imageModal.style.display = 'none';
});

/* ── Keyboard accessibility for modal ── */
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        closeImageModal();
    }
});

/* ─────────────────────────────────────────────────────
   CONTACT FORM (Firestore-backed)
   ───────────────────────────────────────────────────── */
const CONTACT_RATE_KEY    = "jcs_contact_ts";
const CONTACT_RATE_MAX    = 3;
const CONTACT_RATE_WINDOW = 10 * 60 * 1000;

function isRateLimited() {
    try {
        const stamps = JSON.parse(localStorage.getItem(CONTACT_RATE_KEY) || "[]");
        const recent = stamps.filter(t => Date.now() - t < CONTACT_RATE_WINDOW);
        return recent.length >= CONTACT_RATE_MAX;
    } catch (_) { return false; }
}
function recordSubmission() {
    try {
        const stamps = JSON.parse(localStorage.getItem(CONTACT_RATE_KEY) || "[]");
        stamps.push(Date.now());
        const recent = stamps.filter(t => Date.now() - t < CONTACT_RATE_WINDOW);
        localStorage.setItem(CONTACT_RATE_KEY, JSON.stringify(recent));
    } catch (_) {}
}

document.addEventListener('DOMContentLoaded', () => {
    const form     = document.getElementById('contactForm');
    const feedback = document.getElementById('formFeedback');
    if (!form || !feedback) return;

    form.addEventListener('submit', async e => {
        e.preventDefault();
        feedback.style.display = 'none';

        if (isRateLimited()) {
            feedback.textContent = 'You have sent too many messages. Please try again later.';
            feedback.className = 'form-feedback error';
            feedback.style.display = 'block';
            return;
        }

        const btn = form.querySelector('button[type="submit"]');
        btn.disabled = true;
        btn.textContent = 'Sending…';

        try {
            const { db } = await import("./firebase-config.js");
            const { collection, addDoc, serverTimestamp } = await import(
                "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"
            );
            await addDoc(collection(db, "contact_messages"), {
                name:     form.name.value.trim(),
                email:    form.email.value.trim(),
                phone:    form.phone.value.trim(),
                subject:  form.subject.value.trim(),
                category: form.category.value,
                message:  form.message.value.trim(),
                read:     false,
                sentAt:   serverTimestamp()
            });
            recordSubmission();
            feedback.textContent = 'Thank you! We will contact you soon.';
            feedback.className = 'form-feedback success';
            feedback.style.display = 'block';
            form.reset();
        } catch (err) {
            console.error('Contact form error:', err);
            feedback.textContent = 'An error occurred. Please try again.';
            feedback.className = 'form-feedback error';
            feedback.style.display = 'block';
        } finally {
            btn.disabled = false;
            btn.textContent = 'Send Message';
        }
    });
});

/* ─────────────────────────────────────────────────────
   HERO VIDEO — loop with minimum duration
   ───────────────────────────────────────────────────── */
(function () {
    const MIN   = 7;
    const video = document.getElementById('heroVideo');
    if (!video) return;

    function replay() {
        setTimeout(() => {
            try {
                video.currentTime = 0;
                const p = video.play();
                if (p && p.catch) p.catch(() => {});
            } catch (e) {}
        }, Math.max(0, (MIN - (isFinite(video.duration) ? video.duration : 0)) * 1000));
    }

    function attach() {
        video.loop = false;
        video.addEventListener('ended', replay);
        setInterval(() => {
            if (isFinite(video.duration) && video.duration > 0 &&
                video.duration - video.currentTime <= 0.25) replay();
        }, 400);
    }

    if (isFinite(video.duration) && video.duration > 0) attach();
    else video.addEventListener('loadedmetadata', attach);
})();

/* ─────────────────────────────────────────────────────
   MAGNETIC BUTTON EFFECT
   Subtle magnet pull on primary CTAs for premium feel
   ───────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
    const MAGNETIC_STRENGTH = 0.28;

    document.querySelectorAll('.btn-primary, .btn-outline').forEach(btn => {
        btn.addEventListener('mousemove', e => {
            const rect   = btn.getBoundingClientRect();
            const cx     = rect.left + rect.width  / 2;
            const cy     = rect.top  + rect.height / 2;
            const dx     = (e.clientX - cx) * MAGNETIC_STRENGTH;
            const dy     = (e.clientY - cy) * MAGNETIC_STRENGTH;
            btn.style.transform = `translate(${dx}px, ${dy}px) translateY(-3px)`;
        });

        btn.addEventListener('mouseleave', () => {
            btn.style.transform = '';
        });
    });
});

/* ─────────────────────────────────────────────────────
   SECTION ENTRANCE — Feature cards count-up numbers
   ───────────────────────────────────────────────────── */
(function initCountUp() {
    const numberEls = document.querySelectorAll('[data-count]');
    if (!numberEls.length) return;

    const countObs = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            const el     = entry.target;
            const target = parseInt(el.dataset.count, 10);
            const dur    = 1400;
            const start  = performance.now();

            function step(now) {
                const elapsed = now - start;
                const progress = Math.min(elapsed / dur, 1);
                // Ease out cubic
                const eased = 1 - Math.pow(1 - progress, 3);
                el.textContent = Math.round(eased * target).toLocaleString();
                if (progress < 1) requestAnimationFrame(step);
                else el.textContent = target.toLocaleString() + (el.dataset.suffix || '');
            }

            requestAnimationFrame(step);
            countObs.unobserve(el);
        });
    }, { threshold: 0.5 });

    numberEls.forEach(el => countObs.observe(el));
})();

/* ─────────────────────────────────────────────────────
   PRODUCT DATA (loaded from Firestore)

   BUG FIXES (v5.1):
   ─────────────────
   1. SUBCAT NORMALISATION
      admin.js stores subcat as the full prefixed child ID,
      e.g. "vitamins-and-minerals-premixes".
      renderAllCategories() strips the prefix and compares
      p.subcat === "premixes" — always false, so no products
      ever appeared in subcategory sections.
      Fix: normaliseSubcat() strips the category prefix on
      load so p.subcat is always the bare suffix ("premixes").
      Both the full-ID form and the bare form are handled, so
      legacy migrated data and admin-written data both work.

   2. STALE CACHE HIDES NEW IMAGES
      The 1-hour localStorage cache meant a newly uploaded
      image URL would not appear on the public page for up
      to 60 minutes.
      Fix: PRODUCT_CACHE_VERSION is appended to the cache key.
      Bumping this constant busts all client caches immediately.
      TTL is also reduced to 15 minutes so image updates are
      visible within a quarter-hour without a manual reload.

   3. EMPTY IMAGE GRACEFUL FALLBACK
      p.image is guaranteed to be either a non-empty URL string
      or null (never ""). buildFlipCard() checks for null/falsy
      and renders an SVG data-URI placeholder — no broken-image
      icons and no dependency on third-party placeholder services.
   ───────────────────────────────────────────────────── */
let productData = [];

/*
 * Bump this string whenever a schema or format change requires
 * all clients to discard their cached product data immediately.
 * Current format: v2 (subcat bare-suffix normalisation)
 */
const PRODUCT_CACHE_VERSION = "v2";
const PRODUCT_CACHE_KEY     = `jcs_products_cache_${PRODUCT_CACHE_VERSION}`;
const CACHE_TTL_MS          = 15 * 60 * 1000; // 15 minutes

/*
 * normaliseSubcat — converts the full prefixed subcat ID that
 * admin.js writes (e.g. "vitamins-and-minerals-premixes") into
 * the bare suffix that the render/filter functions expect
 * ("premixes").  If the stored value is already bare, or null,
 * it is returned unchanged.
 *
 * Why this exists: admin.js uses the child's full `id` property
 * as the <option value> in the subcat <select>, so that full ID
 * (e.g. "vitamins-and-minerals-premixes") ends up in Firestore.
 * The public render functions were written expecting only the
 * suffix ("premixes").  Rather than change both sides, we
 * normalise on the read path so legacy and future data always
 * land in the same format at the JS layer.
 */
function normaliseSubcat(rawSubcat, categoryId) {
    if (!rawSubcat) return null;
    const prefix = categoryId + '-';
    // If stored as full ID, strip the prefix: "vitamins-and-minerals-premixes" → "premixes"
    if (rawSubcat.startsWith(prefix)) {
        return rawSubcat.slice(prefix.length);
    }
    // Already bare suffix ("premixes") or unrelated value — return as-is
    return rawSubcat;
}

/*
 * Evict any caches written under old version keys so they don't
 * accumulate in localStorage.  Safe to call multiple times.
 */
function evictOldProductCaches() {
    const OLD_KEYS = ["jcs_products_cache", "jcs_products_cache_v1"];
    OLD_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (_) {} });
}

window.loadProductDataFromFirestore = async function () {
    evictOldProductCaches();

    // ── Try cache first ──────────────────────────────────────────────
    try {
        const raw    = localStorage.getItem(PRODUCT_CACHE_KEY);
        const cached = raw ? JSON.parse(raw) : null;
        if (cached && (Date.now() - cached.ts) < CACHE_TTL_MS) {
            console.info(`[JCS] products: serving ${cached.data.length} items from cache (age ${Math.round((Date.now() - cached.ts) / 1000)}s)`);
            productData = cached.data;
            return productData;
        }
    } catch (cacheErr) {
        console.warn("[JCS] products: cache read error, will fetch fresh —", cacheErr);
    }

    // ── Fetch from Firestore ─────────────────────────────────────────
    console.info("[JCS] products: fetching from Firestore…");

    const { db } = await import("./firebase-config.js");
    const { collection, getDocs, query, orderBy } =
        await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");

    const snap = await getDocs(query(collection(db, "products"), orderBy("name")));

    productData = snap.docs.map(d => {
        const raw = d.data();
        const catId = raw.category || "";

        /*
         * BUG FIX 1 — normalise subcat so it is always a bare suffix.
         * Both admin.js data ("vitamins-and-minerals-premixes") and
         * migrated data ("premixes") are handled correctly.
         */
        const subcat = normaliseSubcat(raw.subcat || null, catId);

        /*
         * BUG FIX 3 — store null (not "") when no image URL is present.
         * buildFlipCard() tests for truthiness, so null triggers the
         * SVG placeholder path and never writes src="" on the <img>.
         */
        const image = (raw.imageUrl && raw.imageUrl.trim()) ? raw.imageUrl.trim() : null;

        return {
            id:          d.id,
            name:        raw.name        || "",
            category:    catId,
            subcat,                              // normalised bare suffix
            type:        raw.type        || "",
            description: raw.description || "",
            form:        raw.form        || "",
            indication:  raw.indication  || "",
            storage:     raw.storage     || "",
            packaging:   raw.packaging   || "",
            image,                               // null or valid URL string
        };
    });

    console.info(`[JCS] products: fetched ${productData.length} items from Firestore`);

    // ── Persist to cache ─────────────────────────────────────────────
    try {
        localStorage.setItem(
            PRODUCT_CACHE_KEY,
            JSON.stringify({ ts: Date.now(), data: productData })
        );
    } catch (storageErr) {
        console.warn("[JCS] products: cache write failed (quota?) —", storageErr);
    }

    return productData;
};

/* ─────────────────────────────────────────────────────
   CATEGORY TREE
   ───────────────────────────────────────────────────── */
const CATEGORY_TREE = [
    {
        id: 'vitamins-and-minerals', label: 'Vitamins and Minerals', children: [
            { id: 'vitamins-and-minerals-premixes',       label: 'Premixes' },
            { id: 'vitamins-and-minerals-powders',        label: 'Water Soluble Powders' },
            { id: 'vitamins-and-minerals-oral-solutions', label: 'Oral Solutions' },
        ]
    },
    {
        id: 'antibiotics', label: 'Antibiotics', children: [
            { id: 'antibiotics-premixes',       label: 'Premixes' },
            { id: 'antibiotics-powders',        label: 'Water Soluble Powders' },
            { id: 'antibiotics-oral-solutions', label: 'Oral Solutions' },
        ]
    },
    {
        id: 'antiparasitics', label: 'Anti-Parasitics', children: [
            { id: 'antiparasitics-premixes',       label: 'Premixes' },
            { id: 'antiparasitics-powders',        label: 'Water Soluble Powders' },
            { id: 'antiparasitics-oral-solutions', label: 'Oral Solutions' },
        ]
    },
    {
        id: 'anti-inflammatory', label: 'Anti-Inflammatory', children: [
            { id: 'anti-inflammatory-premixes',       label: 'Premixes' },
            { id: 'anti-inflammatory-powders',        label: 'Water Soluble Powders' },
            { id: 'anti-inflammatory-oral-solutions', label: 'Oral Solutions' },
        ]
    },
    {
        id: 'feed-additives', label: 'Feed Additives', children: [
            { id: 'feed-additives-growth-modifiers', label: 'Growth Modifiers' },
            { id: 'feed-additives-flavors',          label: 'Flavors' },
            { id: 'feed-additives-toxin-binders',    label: 'Toxin Binders' },
            { id: 'feed-additives-preservatives',    label: 'Preservatives' },
            { id: 'feed-additives-acidifiers',       label: 'Acidifiers' },
        ]
    },
    { id: 'basemixes',           label: 'Basemixes',           children: [] },
    { id: 'lactose-supplements', label: 'Lactose Supplements', children: [] },
    { id: 'rehydrating-agents',  label: 'Rehydrating Agents',  children: [] },
    { id: 'disinfectants',       label: 'Disinfectants',       children: [] },
];

function buildBadges(typeStr) {
    const t = typeStr.toLowerCase();
    const hasSwine   = t.includes('swine');
    const hasPoultry = t.includes('poultry');
    const hasFish    = t.includes('fish');
    let html = '';
    if (hasSwine && hasPoultry) {
        html += `<span class="animal-badge both">🐷🐔 Swine &amp; Poultry</span>`;
    } else if (hasSwine) {
        html += `<span class="animal-badge swine">🐷 Swine</span>`;
    } else if (hasPoultry) {
        html += `<span class="animal-badge poultry">🐔 Poultry</span>`;
    }
    if (hasFish) {
        html += `<span class="animal-badge both">🐟 Fish</span>`;
    }
    return html;
}

/* ─────────────────────────────────────────────────────
   PLACEHOLDER IMAGE (inline SVG — no third-party dependency)
   Rendered when a product has no imageUrl in Firestore.
   The SVG is a clean grey card icon that matches the site palette.
   ───────────────────────────────────────────────────── */
const PLACEHOLDER_SVG = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='280' height='220' viewBox='0 0 280 220'%3E%3Crect width='280' height='220' fill='%23f4f5f7'/%3E%3Crect x='90' y='55' width='100' height='80' rx='8' fill='%23e2e4e8'/%3E%3Ccircle cx='118' cy='82' r='10' fill='%23c8ccd4'/%3E%3Cpolygon points='90,135 130,95 160,120 185,100 210,135' fill='%23d0d3da'/%3E%3Crect x='80' y='155' width='120' height='10' rx='5' fill='%23d8dae0'/%3E%3Crect x='100' y='172' width='80' height='8' rx='4' fill='%23e2e4e8'/%3E%3C/svg%3E`;

/* ─────────────────────────────────────────────────────
   FLIP CARD BUILDER

   BUG FIX — image rendering:
   • p.image is now null (not "") when no URL is stored,
     so we never write src="" on the <img> element.
   • Fallback uses an inline SVG data-URI — no dependency
     on placeholder.com or any third-party service.
   • The onerror handler covers the case where a URL was
     stored but the file was later deleted from Storage.
   ───────────────────────────────────────────────────── */
function buildFlipCard(p) {
    const card = document.createElement('div');
    card.className = 'flip-card';
    card.dataset.id = p.id;

    /*
     * Image src resolution:
     *   • p.image is null  → use inline SVG placeholder directly
     *   • p.image is a URL → use it; on load error, fall back to SVG
     * We never write src="" because that triggers an unnecessary
     * network request to the current page URL.
     */
    const imgSrc  = p.image || PLACEHOLDER_SVG;
    const imgAttr = p.image
        ? `src="${imgSrc}" onerror="this.src='${PLACEHOLDER_SVG}';this.onerror=null;"`
        : `src="${PLACEHOLDER_SVG}"`;

    card.innerHTML = `
        <div class="flip-card-inner">
            <div class="flip-card-front">
                <div class="flip-front-badges">${buildBadges(p.type)}</div>
                <div class="flip-front-image">
                    <img ${imgAttr} alt="${p.name}" loading="lazy">
                </div>
                <div class="flip-front-body">
                    <h4>${p.name}</h4>
                    <p class="flip-front-type">${p.form || p.type}</p>
                </div>
                <span class="flip-tap-hint">Tap to preview →</span>
            </div>
            <div class="flip-card-back">
                <p class="flip-back-title">${p.name}</p>
                <div class="flip-back-row">
                    <span class="flip-back-label">Description</span>
                    <span class="flip-back-value">${p.description || '—'}</span>
                </div>
                <div class="flip-back-row">
                    <span class="flip-back-label">Pharmaceutical Form</span>
                    <span class="flip-back-value">${p.form || '—'}</span>
                </div>
                <button class="flip-view-details-btn" data-product-id="${p.id}">
                    View Full Details ↗
                </button>
            </div>
        </div>`;

    card.addEventListener('click', e => {
        if (e.target.closest('.flip-view-details-btn')) return;
        card.classList.toggle('flipped');
    });

    card.querySelector('.flip-view-details-btn').addEventListener('click', e => {
        e.stopPropagation();
        openProductModal(p.id);
    });

    return card;
}

/* ─────────────────────────────────────────────────────
   PRODUCT MODAL
   ───────────────────────────────────────────────────── */
function openProductModal(productId) {
    const p = productData.find(x => x.id === productId);
    if (!p) return;

    const modalImg = document.getElementById('modalImg');
    // BUG FIX — same null-safe logic as buildFlipCard
    modalImg.src            = p.image || PLACEHOLDER_SVG;
    modalImg.alt            = p.name;
    modalImg.onerror        = function () {
        this.src     = PLACEHOLDER_SVG;
        this.onerror = null; // prevent infinite loop
    };

    document.getElementById('modalType').textContent        = p.type;
    document.getElementById('modalProductName').textContent = p.name;
    document.getElementById('modaldescription').textContent = p.description || '—';
    document.getElementById('modalForm').textContent        = p.form        || '—';
    document.getElementById('modalIndication').textContent  = p.indication  || '—';
    document.getElementById('modalStorage').textContent     = p.storage     || '—';
    document.getElementById('modalPackaging').textContent   = p.packaging   || '—';

    document.getElementById('prdModal').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function closeProductModal() {
    const overlay = document.getElementById('prdModal');
    if (!overlay) return;
    const box = document.getElementById('prdModalBox');
    box.style.animation = 'modalBoxOut 0.18s ease forwards';
    setTimeout(() => {
        overlay.classList.remove('open');
        box.style.animation = '';
        document.body.style.overflow = '';
    }, 180);
}

// Inject out keyframe
(function () {
    const s = document.createElement('style');
    s.textContent = '@keyframes modalBoxOut{from{transform:scale(1);opacity:1}to{transform:scale(0.9) translateY(10px);opacity:0}}';
    document.head.appendChild(s);
})();

document.addEventListener('DOMContentLoaded', () => {
    const overlay  = document.getElementById('prdModal');
    const closeBtn = document.getElementById('prdModalClose');
    if (!overlay) return;
    overlay.addEventListener('click', e => { if (e.target === overlay) closeProductModal(); });
    if (closeBtn) closeBtn.addEventListener('click', closeProductModal);
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && overlay.classList.contains('open')) closeProductModal();
    });
});

/* ─────────────────────────────────────────────────────
   SIDEBAR BUILDER
   ───────────────────────────────────────────────────── */
function buildSidebar() {
    const nav = document.getElementById('sidebarNav');
    if (!nav) return;
    nav.innerHTML = '';

    CATEGORY_TREE.forEach(cat => {
        const totalCount = productData.filter(p => p.category === cat.id).length;
        if (totalCount === 0) return;

        const parentBtn = document.createElement('button');
        parentBtn.className = 'prd-nav-parent';
        parentBtn.dataset.catId = cat.id;
        parentBtn.innerHTML = `${cat.label} <span class="prd-nav-parent-count">${totalCount}</span>`;
        parentBtn.addEventListener('click', () => filterByCategory(cat.id, parentBtn));
        nav.appendChild(parentBtn);

        if (cat.children.length > 0) {
            const childrenWrap = document.createElement('div');
            childrenWrap.className = 'prd-nav-children';

            cat.children.forEach(child => {
                /*
                 * BUG FIX — subcat comparison.
                 * p.subcat is now the bare suffix ("premixes") thanks to
                 * normaliseSubcat() in loadProductDataFromFirestore.
                 * The bare suffix is also what we derive here by stripping
                 * the category prefix from child.id.
                 */
                const subcatSuffix = child.id.replace(cat.id + '-', '');
                const count = productData.filter(
                    p => p.category === cat.id && p.subcat === subcatSuffix
                ).length;
                if (count === 0) return;

                const childBtn = document.createElement('button');
                childBtn.className = 'prd-nav-child';
                childBtn.dataset.catId = child.id;
                childBtn.innerHTML = `${child.label} <span class="prd-nav-child-count">${count}</span>`;
                childBtn.addEventListener('click', () => filterByCategory(child.id, childBtn));
                childrenWrap.appendChild(childBtn);
            });

            nav.appendChild(childrenWrap);
        }
    });
}

/* ─────────────────────────────────────────────────────
   FILTER SYSTEM
   ───────────────────────────────────────────────────── */
let activeFilterId = null;

function filterByCategory(catId, clickedBtn) {
    activeFilterId = catId;

    let topCat = null, subcat = null;
    const topCatObj = CATEGORY_TREE.find(c => c.id === catId);
    if (topCatObj) {
        topCat = catId;
    } else {
        for (const cat of CATEGORY_TREE) {
            const child = cat.children.find(c => c.id === catId);
            if (child) {
                topCat = cat.id;
                subcat = child.id.replace(cat.id + '-', '');
                break;
            }
        }
    }
    if (!topCat) return;

    document.querySelectorAll('.prd-nav-parent, .prd-nav-child')
        .forEach(b => b.classList.remove('active'));
    if (clickedBtn) clickedBtn.classList.add('active');

    document.querySelectorAll('.prd-group').forEach(group => {
        const groupCat = group.id.replace('section-', '');
        if (groupCat !== topCat) { group.style.display = 'none'; return; }
        group.style.display = '';
        const subSections = group.querySelectorAll('.prd-subcat-section');
        if (subSections.length === 0) return;
        subSections.forEach(sub => {
            if (!subcat) {
                sub.style.display = '';
            } else {
                const subId = sub.id.replace('section-' + topCat + '-', '');
                sub.style.display = (subId === subcat) ? '' : 'none';
            }
        });
    });

    const label = buildActiveLabelText(catId);
    const mobileLabel = document.getElementById('mobileActiveLabel');
    if (mobileLabel) mobileLabel.textContent = label;

    const clearBtn = document.getElementById('clearFilterBtn');
    if (clearBtn) clearBtn.style.display = '';

    closeMobileSidebar();
}

function buildActiveLabelText(catId) {
    const topCatObj = CATEGORY_TREE.find(c => c.id === catId);
    if (topCatObj) return topCatObj.label;
    for (const cat of CATEGORY_TREE) {
        const child = cat.children.find(c => c.id === catId);
        if (child) return `${cat.label} › ${child.label}`;
    }
    return catId;
}

function clearFilter() {
    activeFilterId = null;
    document.querySelectorAll('.prd-nav-parent, .prd-nav-child').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.prd-group, .prd-subcat-section').forEach(el => el.style.display = '');
    const mobileLabel = document.getElementById('mobileActiveLabel');
    if (mobileLabel) mobileLabel.textContent = 'All Products';
    const clearBtn = document.getElementById('clearFilterBtn');
    if (clearBtn) clearBtn.style.display = 'none';
}

/* ─────────────────────────────────────────────────────
   RENDER — product hierarchy
   ───────────────────────────────────────────────────── */
function renderAllCategories(data) {
    const container = document.getElementById('productsHier');
    if (!container) return;
    container.innerHTML = '';
    container.style.display = '';
    document.getElementById('searchResults').style.display = 'none';

    CATEGORY_TREE.forEach(cat => {
        const catProducts = data.filter(p => p.category === cat.id);
        if (!catProducts.length) return;

        const group = document.createElement('div');
        group.className = 'prd-group';
        group.id = 'section-' + cat.id;

        const heading = document.createElement('h2');
        heading.className = 'prd-group-heading';
        heading.textContent = cat.label;
        group.appendChild(heading);

        if (cat.children.length > 0) {
            cat.children.forEach(child => {
                const subcatKey  = child.id.replace(cat.id + '-', '');
                const subProducts = catProducts.filter(p => p.subcat === subcatKey);
                if (!subProducts.length) return;

                const subSection = document.createElement('div');
                subSection.className = 'prd-subcat-section';
                subSection.id = 'section-' + child.id;

                const subHeading = document.createElement('p');
                subHeading.className = 'prd-subcat-heading';
                subHeading.textContent = child.label;
                subSection.appendChild(subHeading);

                const grid = document.createElement('div');
                grid.className = 'prd-cards-grid';
                subProducts.forEach(p => grid.appendChild(buildFlipCard(p)));
                subSection.appendChild(grid);
                group.appendChild(subSection);
            });
        } else {
            const grid = document.createElement('div');
            grid.className = 'prd-cards-grid';
            grid.style.marginTop = '1.2rem';
            catProducts.forEach(p => grid.appendChild(buildFlipCard(p)));
            group.appendChild(grid);
        }

        container.appendChild(group);
    });
}

/* ─────────────────────────────────────────────────────
   SEARCH
   ───────────────────────────────────────────────────── */
function runSearch(term) {
    const t         = term.trim().toLowerCase();
    const hierDiv   = document.getElementById('productsHier');
    const srWrap    = document.getElementById('searchResults');
    const srGrid    = document.getElementById('searchResultsGrid');
    const srTitle   = document.getElementById('searchResultsTitle');
    const srNone    = document.getElementById('searchNoResults');

    if (!t) {
        hierDiv.style.display = '';
        srWrap.style.display  = 'none';
        return;
    }

    const results = productData.filter(p =>
        p.name.toLowerCase().includes(t)        ||
        (p.indication  && p.indication.toLowerCase().includes(t))  ||
        (p.description && p.description.toLowerCase().includes(t)) ||
        p.type.toLowerCase().includes(t)
    );

    hierDiv.style.display = 'none';
    srWrap.style.display  = '';
    srTitle.textContent   = results.length
        ? `${results.length} result${results.length !== 1 ? 's' : ''} for "${term}"`
        : '';
    srGrid.innerHTML      = '';
    srNone.style.display  = results.length ? 'none' : '';
    results.forEach(p => srGrid.appendChild(buildFlipCard(p)));
}

/* ─────────────────────────────────────────────────────
   MOBILE SIDEBAR (products page)
   ───────────────────────────────────────────────────── */
function openMobileSidebar() {
    document.getElementById('prdSidebar')?.classList.add('open');
    document.getElementById('sidebarBackdrop')?.classList.add('visible');
    document.body.style.overflow = 'hidden';
}
function closeMobileSidebar() {
    document.getElementById('prdSidebar')?.classList.remove('open');
    document.getElementById('sidebarBackdrop')?.classList.remove('visible');
    document.body.style.overflow = '';
}

/* ─────────────────────────────────────────────────────
   INIT — products page
   ───────────────────────────────────────────────────── */
window.__jcsRenderProducts = function () {
    if (!document.getElementById('productsHier')) return;
    buildSidebar();
    renderAllCategories(productData);
};

document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('productsHier')) return;

    const hier = document.getElementById('productsHier');
    if (!productData.length) {
        hier.innerHTML = '<p style="padding:2rem;text-align:center;color:#888">Loading products…</p>';
    } else {
        window.__jcsRenderProducts();
    }

    const sidebarToggle = document.getElementById('sidebarToggle');
    const backdrop      = document.getElementById('sidebarBackdrop');
    if (sidebarToggle) sidebarToggle.addEventListener('click', openMobileSidebar);
    if (backdrop)      backdrop.addEventListener('click', closeMobileSidebar);

    /* Navbar dropdown filter links */
    document.querySelectorAll('.dropdown-l1 [data-filter], .dropdown-l2 [data-filter]')
        .forEach(link => {
            link.addEventListener('click', e => {
                e.preventDefault();
                const catId = link.dataset.filter;
                if (!catId) return;
                const sidebarBtn = document.querySelector(`[data-cat-id="${catId}"]`);
                filterByCategory(catId, sidebarBtn || null);
                if (window.innerWidth <= 768) {
                    document.getElementById('navMenu').classList.remove('active');
                    document.getElementById('navToggle').classList.remove('active');
                }
            });
        });

    /* Touch / tablet accordion dropdowns */
    const isTouch = window.matchMedia('(hover: none)').matches || window.innerWidth <= 900;
    if (isTouch) {
        const productsLink = document.querySelector('#productsNavItem > .nav-link');
        const productsDD   = document.getElementById('productsDropdown');
        if (productsLink && productsDD) {
            productsLink.addEventListener('click', e => {
                e.preventDefault();
                productsDD.classList.toggle('open');
            });
        }
        document.querySelectorAll('.dropdown-l1 .has-submenu > a').forEach(a => {
            a.addEventListener('click', e => {
                e.preventDefault();
                const l2 = a.nextElementSibling;
                if (l2) l2.classList.toggle('open');
            });
        });
    }

    /* Product search */
    const searchInput = document.getElementById('productSearch');
    if (searchInput) {
        let debounce;
        searchInput.addEventListener('input', e => {
            clearTimeout(debounce);
            debounce = setTimeout(() => runSearch(e.target.value), 260);
        });
    }
});
