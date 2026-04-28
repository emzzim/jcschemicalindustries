/* =====================================================
   JCS Admin Dashboard — Firebase CRUD
   =====================================================
   Handles:
     - Auth gate (Firebase Auth email/password)
     - Products CRUD (Firestore collection "products")
     - Activities CRUD (Firestore collection "activities")
     - Image upload + cleanup (Cloud Storage)
     - Simple client-side table filtering
   ===================================================== */

import { auth, db, storage } from "./firebase-config.js";
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    updatePassword,
    reauthenticateWithCredential,
    EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    collection, doc,
    addDoc, updateDoc, deleteDoc, setDoc,
    getDoc, getDocs,
    query, orderBy, where, limit,
    onSnapshot,
    serverTimestamp, Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
    ref, uploadBytes, getDownloadURL, deleteObject
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

/* =====================================================
   CATEGORY TREE  (mirrors public script.js)
   ===================================================== */
const CATEGORY_TREE = [
    {
        id: "vitamins-and-minerals", label: "Vitamins and Minerals", children: [
            { id: "vitamins-and-minerals-premixes",       label: "Premixes" },
            { id: "vitamins-and-minerals-powders",        label: "Water Soluble Powders" },
            { id: "vitamins-and-minerals-oral-solutions", label: "Oral Solutions" }
        ]
    },
    {
        id: "antibiotics", label: "Antibiotics", children: [
            { id: "antibiotics-premixes",       label: "Premixes" },
            { id: "antibiotics-powders",        label: "Water Soluble Powders" },
            { id: "antibiotics-oral-solutions", label: "Oral Solutions" }
        ]
    },
    {
        id: "antiparasitics", label: "Anti-Parasitics", children: [
            { id: "antiparasitics-premixes",       label: "Premixes" },
            { id: "antiparasitics-powders",        label: "Water Soluble Powders" },
            { id: "antiparasitics-oral-solutions", label: "Oral Solutions" }
        ]
    },
    {
        id: "anti-inflammatory", label: "Anti-Inflammatory", children: [
            { id: "anti-inflammatory-premixes",       label: "Premixes" },
            { id: "anti-inflammatory-powders",        label: "Water Soluble Powders" },
            { id: "anti-inflammatory-oral-solutions", label: "Oral Solutions" }
        ]
    },
    {
        id: "feed-additives", label: "Feed Additives", children: [
            { id: "feed-additives-growth-modifiers", label: "Growth Modifiers" },
            { id: "feed-additives-flavors",          label: "Flavors" },
            { id: "feed-additives-toxin-binders",    label: "Toxin Binders" },
            { id: "feed-additives-preservatives",    label: "Preservatives" },
            { id: "feed-additives-acidifiers",       label: "Acidifiers" }
        ]
    },
    { id: "basemixes",           label: "Basemixes",           children: [] },
    { id: "lactose-supplements", label: "Lactose Supplements", children: [] },
    { id: "rehydrating-agents",  label: "Rehydrating Agents",  children: [] },
    { id: "disinfectants",       label: "Disinfectants",       children: [] }
];

/* =====================================================
   STATE
   ===================================================== */
let allProducts   = [];   // cached for filtering
let allActivities = [];
let allFacilities = [];
let currentRole   = "editor";  // "owner" | "editor"

const DEFAULT_VALUES = [
    { title: "God-fearing",          description: "JCS stands for Jesus Christ Savior. We strive to do things for the greater glory of God, from Whom all good things come from." },
    { title: "Commitment",           description: "We make true to our promise and be accountable. We shall demonstrate responsibility to society and the environment." },
    { title: "Integrity",            description: "We do what is right. We believe in profit with honor. We say what we mean and we mean what we say." },
    { title: "Family",               description: "We help our people succeed. We believe in treating each other with respect. We cultivate a culture that recognizes the individuality and contributions of each of our employees, helping them to become productive and responsible members of society." },
    { title: "Social Responsibility", description: "We do our part in building the nation—both indirectly and directly. Our products help ensure sustainability in the country's agriculture. We strive to give back to the community, take part in philanthropic causes, and provide social value. We make a positive impact in the world that we live in." }
];

const DEFAULT_ABOUT = {
    story: [
        "JCS\u2019s core businesses are the manufacture and distribution of locally blended animal health and nutrition products, and the trade of imported products.",
        "It was in 1996 when JCS Chemical Industries Inc. was formed. Its primary products were cosmetics, household and industrial cleaning agents and similar products. JCS also caters to clients requiring custom-made products to suit their needs and specifications. Veterinary and animal nutrition technical supports are valuable services that JCS offers to its patrons nationwide.",
        "Equipped with experience from years of running GSD Marketing, an affiliate company, the owners had a glimpse of a more lucrative undertaking for JCS. At the helm of both companies and no stranger from the ins and outs of the animal industry, Dr. Jerry C. Valdez, DVM carefully shifted JCS to manufacture and distribute local counterparts of the saleable yet pricey branded imported feed additives like antibiotics, soluble powders, oral solutions and disinfectants for swine and poultry operations."
    ],
    mission: "We commit to provide the animal industry with innovative, quality, consistent health and nutrition products for animals for human consumption enabling our customers to raise their livestock in a cost-effective and sustainable manner. We commit to produce animal-safe and reliable animal care products that complement its animal health and nutrition line in providing animals\u2014agricultural and pet, alike\u2014with sanitizing and hygienic solutions.",
    vision: "To be one of the top companies in the manufacture and toll-manufacture of products for animal health, animal nutrition, and animal care. We shall be driven by highly competent, dynamic and innovative people who are committed to provide world class quality products and technical services using efficient and effective processes that are custom-tailored to the ever changing demands of our customers."
};

const DEFAULT_CONTACT = {
    address: "12th Floor, Suite 1206 Antel Global Corporate Center, Julia Vargas Avenue, Ortigas Center, Pasig City, Philippines",
    phones: ["(632) 8687-4052", "(632) 8687-9029", "(632) 8687-9042"],
    email: "info@jcschem.com",
    hoursLabel: "Head Office",
    hoursText: "Monday to Friday | 8:00 AM - 5:00 PM"
};

/* =====================================================
   THEME (Light / Dark) — persisted in localStorage
   ===================================================== */
const THEME_KEY = "jcs_admin_theme";
(function initThemeEarly() {
    try {
        const saved = localStorage.getItem(THEME_KEY);
        const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
        const useDark = saved ? saved === "dark" : !!prefersDark;
        if (useDark) document.body.classList.add("dark-theme");
    } catch (_) { /* localStorage blocked — ignore */ }
})();

function syncThemeToggleUI() {
    const btn = document.getElementById("themeToggle");
    if (!btn) return;
    const isDark = document.body.classList.contains("dark-theme");
    btn.setAttribute("aria-checked", String(isDark));
    btn.classList.toggle("is-dark", isDark);
}

function wireThemeToggle() {
    const btn = document.getElementById("themeToggle");
    if (!btn || btn.dataset.wired === "1") return;
    btn.dataset.wired = "1";
    syncThemeToggleUI();
    btn.addEventListener("click", () => {
        const isDark = document.body.classList.toggle("dark-theme");
        try { localStorage.setItem(THEME_KEY, isDark ? "dark" : "light"); } catch (_) {}
        syncThemeToggleUI();
        // Re-render dashboard chart so its colors track the new theme.
        if (typeof loadDashboardOverview === "function" && document.getElementById("panel-dashboard")?.classList.contains("active")) {
            loadDashboardOverview();
        }
    });
}
// Wire as soon as the DOM is ready so the login screen's sidebar (post-login) works.
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireThemeToggle, { once: true });
} else {
    wireThemeToggle();
}

/* =====================================================
   AUTH GATE
   ===================================================== */
onAuthStateChanged(auth, async user => {
    if (user) {
        try {
            const adminSnap = await getDoc(doc(db, "admins", user.uid));
            currentRole = adminSnap.exists() ? (adminSnap.data().role || "editor") : "editor";
        } catch (_) {
            currentRole = "editor";
        }
        document.body.classList.add("logged-in");
        document.body.dataset.role = currentRole;
        const emailEl = document.getElementById("currentUserEmail");
        if (emailEl) emailEl.textContent = `${user.email || ""} (${currentRole})`;
        const avatarEl = document.getElementById("userAvatar");
        if (avatarEl) avatarEl.textContent = (user.email || "?").charAt(0).toUpperCase();
        initDashboard();
    } else {
        document.body.classList.remove("logged-in");
        delete document.body.dataset.role;
    }
});

document.getElementById("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = document.getElementById("loginErr");
    errEl.textContent = "";
    try {
        await signInWithEmailAndPassword(
            auth,
            document.getElementById("email").value.trim(),
            document.getElementById("password").value
        );
    } catch (err) {
        errEl.textContent = friendlyAuthError(err);
    }
});

document.getElementById("logoutBtn").addEventListener("click", () => signOut(auth));

function friendlyAuthError(err) {
    const code = err?.code || "";
    if (code.includes("invalid-credential") || code.includes("wrong-password") ||
        code.includes("user-not-found")) return "Invalid email or password.";
    if (code.includes("too-many-requests")) return "Too many attempts. Try again later.";
    if (code.includes("network")) return "Network error. Check your connection.";
    return err?.message || "Sign-in failed.";
}

/* =====================================================
   BOOT (runs once after login)
   ===================================================== */
let initialized = false;
function initDashboard() {
    if (initialized) return;
    initialized = true;

    // Tabs
    document.querySelectorAll(".ad-tab-btn").forEach(btn =>
        btn.addEventListener("click", () => {
            document.querySelectorAll(".ad-tab-btn, .ad-panel")
                .forEach(el => el.classList.remove("active"));
            btn.classList.add("active");
            const tabId = btn.dataset.tab;
            const panel = document.getElementById(`panel-${tabId}`);
            if (panel) panel.classList.add("active");

            const topbarTitle = document.getElementById("topbarTitle");
            if (topbarTitle) {
                const labelEl = btn.querySelector(".ad-tab-label");
                topbarTitle.textContent = labelEl ? labelEl.textContent.trim() : tabId;
            }

            // Lazy loaders for dashboard-only panels
            if (tabId === "dashboard") loadDashboardOverview();
            if (tabId === "settings") populateSettingsPanel();

            // Close mobile drawer after pick
            closeMobileSidebar();
        })
    );

    wireThemeToggle();
    wireMobileSidebar();
    wireDashboard();
    wireSettingsPanel();

    populateProductCategorySelect();
    wireProductForm();
    wireActivityForm();
    wireFacilityForm();

    document.getElementById("productsTbody")
        .addEventListener("click", onProductRowClick);
    document.getElementById("activitiesTbody")
        .addEventListener("click", onActivityRowClick);
    document.getElementById("facilitiesTbody")
        .addEventListener("click", onFacilityRowClick);

    document.getElementById("productSearchInput")
        .addEventListener("input", e => {
            productPage = 1;
            const filtered = filterProducts(e.target.value);
            paginateAndRender(filtered, productPage, PAGE_SIZE, renderProductsTable, "productsPagination", p => productPage = p, () => filterProducts(e.target.value));
        });
    document.getElementById("activitySearchInput")
        .addEventListener("input", e => {
            activityPage = 1;
            const filtered = filterActivities(e.target.value);
            paginateAndRender(filtered, activityPage, PAGE_SIZE, renderActivitiesTable, "activitiesPagination", p => activityPage = p, () => filterActivities(e.target.value));
        });
    document.getElementById("facilitySearchInput")
        .addEventListener("input", e => {
            facilityPage = 1;
            const filtered = filterFacilities(e.target.value);
            paginateAndRender(filtered, facilityPage, PAGE_SIZE, renderFacilitiesTable, "facilitiesPagination", p => facilityPage = p, () => filterFacilities(e.target.value));
        });
    document.getElementById("inboxSearchInput")
        .addEventListener("input", e => {
            inboxPage = 1;
            const filtered = filterMessages(e.target.value);
            paginateAndRender(filtered, inboxPage, PAGE_SIZE, renderInboxTable, "inboxPagination", p => inboxPage = p, () => filterMessages(e.target.value));
        });

    document.getElementById("inboxTbody")
        .addEventListener("click", onInboxRowClick);
    wireMessageDialog();

    wireHomepageForm();
    wireAboutForm();
    wireContactInfoForm();
    wireAuditPanel();

    loadProducts();
    loadActivities();
    loadFacilities();
    loadMessages();
    loadHomepageSettings();
    loadAboutContent();
    loadContactInfo();
    loadAuditLog();
    subscribeUnreadCount();
}

/* =====================================================
   PRODUCTS — LOAD & RENDER
   ===================================================== */
async function loadProducts() {
    const tbody = document.getElementById("productsTbody");
    tbody.innerHTML = `<tr><td colspan="7" class="empty">Loading…</td></tr>`;
    try {
        const snap = await getDocs(
            query(collection(db, "products"), orderBy("name"))
        );
        allProducts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        productPage = 1;
        paginateAndRender(allProducts, productPage, PAGE_SIZE, renderProductsTable, "productsPagination", p => productPage = p, () => allProducts);
    } catch (err) {
        console.error("loadProducts failed", err);
        tbody.innerHTML = `<tr><td colspan="7" class="empty">Failed to load: ${escapeHtml(err.message)}</td></tr>`;
    }
}

function filterProducts(term) {
    const t = term.trim().toLowerCase();
    if (!t) return allProducts;
    return allProducts.filter(p =>
        (p.name || "").toLowerCase().includes(t) ||
        (p.category || "").toLowerCase().includes(t) ||
        (p.subcat || "").toLowerCase().includes(t) ||
        (p.form || "").toLowerCase().includes(t) ||
        (p.type || "").toLowerCase().includes(t)
    );
}

function renderProductsTable(rows) {
    const tbody = document.getElementById("productsTbody");
    if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty">No products yet. Click "+ New Product" to add one.</td></tr>`;
        return;
    }
    tbody.innerHTML = rows.map(p => `
        <tr>
            <td>${p.imageUrl
                ? `<img src="${escapeAttr(p.imageUrl)}" class="thumb" alt="">`
                : `<div class="thumb-placeholder">—</div>`}
            </td>
            <td>${escapeHtml(p.name || "")}</td>
            <td>${escapeHtml(labelForCategory(p.category))}</td>
            <td>${escapeHtml(labelForSubcat(p.category, p.subcat))}</td>
            <td>${escapeHtml(p.form || "—")}</td>
            <td>${escapeHtml(p.type || "—")}</td>
            <td class="row-actions">
                <button data-edit-prod="${p.id}">Edit</button>
                <button data-del-prod="${p.id}" class="danger">Delete</button>
            </td>
        </tr>
    `).join("");
}

async function onProductRowClick(e) {
    const editId = e.target.dataset.editProd;
    const delId  = e.target.dataset.delProd;
    if (editId) return openProductDialog(editId);
    if (delId) {
        const p = allProducts.find(x => x.id === delId);
        const ok = await confirmDelete(`Delete "${p?.name || "this product"}"? This cannot be undone.`);
        if (!ok) return;
        try {
            if (p?.imagePath) {
                try { await deleteObject(ref(storage, p.imagePath)); } catch (_) { /* may not exist */ }
            }
            await deleteDoc(doc(db, "products", delId));
            await logAudit("delete", "product", delId, { name: p?.name });
            toast("Product deleted");
            loadProducts();
        } catch (err) {
            toast("Delete failed: " + err.message, true);
        }
    }
}

/* =====================================================
   PRODUCTS — FORM
   ===================================================== */
function openProductDialog(id) {
    const dlg  = document.getElementById("productDialog");
    const form = document.getElementById("productForm");
    form.reset();
    const preview = document.getElementById("prodPreview");
    preview.hidden = true;
    preview.src = "";
    form.elements.recordId.value = id || "";
    document.getElementById("productDialogTitle").textContent =
        id ? "Edit Product" : "New Product";

    if (id) {
        const p = allProducts.find(x => x.id === id);
        if (p) {
            form.name.value        = p.name || "";
            form.category.value    = p.category || "";
            populateProductSubcatOptions(p.category);
            form.subcat.value      = p.subcat || "";
            form.type.value        = p.type || "";
            form.description.value = p.description || "";
            form.form.value        = p.form || "Powder";
            form.indication.value  = p.indication || "";
            form.storage.value     = p.storage || "";
            form.packaging.value   = p.packaging || "";
            if (p.imageUrl) {
                preview.src = p.imageUrl;
                preview.hidden = false;
            }
        }
    } else {
        populateProductSubcatOptions("");
    }

    form.resetDirty?.();
    dlg.showModal();
}

function wireProductForm() {
    const dlg  = document.getElementById("productDialog");
    const form = document.getElementById("productForm");
    const submitBtn = document.getElementById("productSubmit");

    attachDirtyGuard(form, dlg);
    document.getElementById("newProductBtn").addEventListener("click", () => openProductDialog());
    document.getElementById("productCancel").addEventListener("click", () => dlg.tryClose());
    dlg.addEventListener("cancel", e => { e.preventDefault(); dlg.tryClose(); });

    document.getElementById("prodCategorySel").addEventListener("change", e => {
        populateProductSubcatOptions(e.target.value);
    });

    // Preview chosen image
    document.getElementById("prodImageInput").addEventListener("change", e => {
        const file = e.target.files?.[0];
        const preview = document.getElementById("prodPreview");
        if (file) {
            preview.src = URL.createObjectURL(file);
            preview.hidden = false;
        }
    });

    form.addEventListener("submit", async e => {
        e.preventDefault();
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";

        try {
            const fd = new FormData(form);
            const id = fd.get("recordId");

            const data = {
                name:        (fd.get("name") || "").toString().trim(),
                category:    fd.get("category") || "",
                subcat:      fd.get("subcat") || null,
                type:        (fd.get("type") || "").toString().trim(),
                description: (fd.get("description") || "").toString().trim(),
                form:        fd.get("form") || "",
                indication:  (fd.get("indication") || "").toString().trim(),
                storage:     (fd.get("storage") || "").toString().trim(),
                packaging:   (fd.get("packaging") || "").toString().trim(),
                updatedAt:   serverTimestamp()
            };

            const rawFile = fd.get("imageFile");
            if (rawFile && rawFile.size > 0) {
                const file = await compressImage(rawFile);
                if (id) {
                    const existing = allProducts.find(x => x.id === id);
                    if (existing?.imagePath) {
                        try { await deleteObject(ref(storage, existing.imagePath)); } catch (_) {}
                    }
                }
                const path = `products/${Date.now()}_${sanitizeFilename(file.name)}`;
                const sref = ref(storage, path);
                await uploadBytes(sref, file);
                data.imageUrl  = await getDownloadURL(sref);
                data.imagePath = path;
            }

            if (id) {
                await updateDoc(doc(db, "products", id), data);
                await logAudit("update", "product", id, { name: data.name });
                toast("Product updated");
            } else {
                data.createdAt = serverTimestamp();
                const newDoc = await addDoc(collection(db, "products"), data);
                await logAudit("create", "product", newDoc.id, { name: data.name });
                toast("Product created");
            }

            form.resetDirty?.();
            dlg.close();
            loadProducts();
        } catch (err) {
            console.error(err);
            toast("Save failed: " + err.message, true);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "Save";
        }
    });
}

function populateProductCategorySelect() {
    const sel = document.getElementById("prodCategorySel");
    sel.innerHTML =
        `<option value="" disabled selected>Choose…</option>` +
        CATEGORY_TREE.map(c =>
            `<option value="${c.id}">${escapeHtml(c.label)}</option>`
        ).join("");
}

function populateProductSubcatOptions(catId) {
    const sel = document.getElementById("prodSubcatSel");
    const node = CATEGORY_TREE.find(c => c.id === catId);
    if (!node || !node.children.length) {
        sel.innerHTML = `<option value="">(none)</option>`;
        return;
    }
    sel.innerHTML =
        `<option value="">(none)</option>` +
        node.children.map(s =>
            `<option value="${s.id}">${escapeHtml(s.label)}</option>`
        ).join("");
}

function labelForCategory(catId) {
    const node = CATEGORY_TREE.find(c => c.id === catId);
    return node ? node.label : (catId || "—");
}

function labelForSubcat(catId, subcatId) {
    if (!subcatId) return "—";
    const node = CATEGORY_TREE.find(c => c.id === catId);
    if (!node) return subcatId;
    const child = node.children.find(c => c.id === subcatId);
    return child ? child.label : subcatId;
}

/* =====================================================
   ACTIVITIES — LOAD & RENDER
   ===================================================== */
async function loadActivities() {
    const tbody = document.getElementById("activitiesTbody");
    tbody.innerHTML = `<tr><td colspan="6" class="empty">Loading…</td></tr>`;
    try {
        const snap = await getDocs(
            query(collection(db, "activities"), orderBy("date", "desc"))
        );
        allActivities = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        activityPage = 1;
        paginateAndRender(allActivities, activityPage, PAGE_SIZE, renderActivitiesTable, "activitiesPagination", p => activityPage = p, () => allActivities);
    } catch (err) {
        console.error("loadActivities failed", err);
        tbody.innerHTML = `<tr><td colspan="6" class="empty">Failed to load: ${escapeHtml(err.message)}</td></tr>`;
    }
}

function filterActivities(term) {
    const t = term.trim().toLowerCase();
    if (!t) return allActivities;
    return allActivities.filter(a =>
        (a.title || "").toLowerCase().includes(t) ||
        (a.category || "").toLowerCase().includes(t) ||
        (a.location || "").toLowerCase().includes(t)
    );
}

function renderActivitiesTable(rows) {
    const tbody = document.getElementById("activitiesTbody");
    if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty">No activities yet. Click "+ New Activity" to add one.</td></tr>`;
        return;
    }
    tbody.innerHTML = rows.map(a => {
        const dateStr = a.dateLabel
            || (a.date?.toDate ? a.date.toDate().toLocaleDateString() : "");
        return `
            <tr>
                <td>${a.imageUrl
                    ? `<img src="${escapeAttr(a.imageUrl)}" class="thumb" alt="">`
                    : `<div class="thumb-placeholder">—</div>`}
                </td>
                <td>${escapeHtml(a.title || "")}</td>
                <td>${escapeHtml(a.category || "")}</td>
                <td>${escapeHtml(dateStr)}</td>
                <td>${escapeHtml(a.location || "—")}</td>
                <td class="row-actions">
                    <button data-edit-act="${a.id}">Edit</button>
                    <button data-del-act="${a.id}" class="danger">Delete</button>
                </td>
            </tr>
        `;
    }).join("");
}

async function onActivityRowClick(e) {
    const editId = e.target.dataset.editAct;
    const delId  = e.target.dataset.delAct;
    if (editId) return openActivityDialog(editId);
    if (delId) {
        const a = allActivities.find(x => x.id === delId);
        const ok = await confirmDelete(`Delete "${a?.title || "this activity"}"? This cannot be undone.`);
        if (!ok) return;
        try {
            if (a?.imagePath) {
                try { await deleteObject(ref(storage, a.imagePath)); } catch (_) {}
            }
            await deleteDoc(doc(db, "activities", delId));
            await logAudit("delete", "activity", delId, { title: a?.title });
            toast("Activity deleted");
            loadActivities();
        } catch (err) {
            toast("Delete failed: " + err.message, true);
        }
    }
}

/* =====================================================
   ACTIVITIES — FORM
   ===================================================== */
function openActivityDialog(id) {
    const dlg  = document.getElementById("activityDialog");
    const form = document.getElementById("activityForm");
    form.reset();
    const preview = document.getElementById("actPreview");
    preview.hidden = true;
    preview.src = "";
    form.elements.recordId.value = id || "";
    document.getElementById("activityDialogTitle").textContent =
        id ? "Edit Activity" : "New Activity";

    if (id) {
        const a = allActivities.find(x => x.id === id);
        if (a) {
            form.title.value     = a.title || "";
            form.category.value  = a.category || "Corporate";
            if (a.date?.toDate) {
                form.date.value = a.date.toDate().toISOString().slice(0, 10);
            }
            form.dateLabel.value = a.dateLabel || "";
            form.location.value  = a.location || "";
            form.excerpt.value   = a.excerpt || "";
            form.body.value      = a.body || "";
            if (a.imageUrl) {
                preview.src = a.imageUrl;
                preview.hidden = false;
            }
        }
    }
    form.resetDirty?.();
    dlg.showModal();
}

function wireActivityForm() {
    const dlg  = document.getElementById("activityDialog");
    const form = document.getElementById("activityForm");
    const submitBtn = document.getElementById("activitySubmit");

    attachDirtyGuard(form, dlg);
    document.getElementById("newActivityBtn").addEventListener("click", () => openActivityDialog());
    document.getElementById("activityCancel").addEventListener("click", () => dlg.tryClose());
    dlg.addEventListener("cancel", e => { e.preventDefault(); dlg.tryClose(); });

    document.getElementById("actImageInput").addEventListener("change", e => {
        const file = e.target.files?.[0];
        const preview = document.getElementById("actPreview");
        if (file) {
            preview.src = URL.createObjectURL(file);
            preview.hidden = false;
        }
    });

    form.addEventListener("submit", async e => {
        e.preventDefault();
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";

        try {
            const fd = new FormData(form);
            const id = fd.get("recordId");
            const dateInput = fd.get("date");

            const data = {
                title:     (fd.get("title") || "").toString().trim(),
                category:  fd.get("category") || "",
                date:      dateInput ? Timestamp.fromDate(new Date(dateInput)) : null,
                dateLabel: (fd.get("dateLabel") || "").toString().trim()
                           || (dateInput
                               ? new Date(dateInput).toLocaleDateString("en-US",
                                   { year: "numeric", month: "long", day: "numeric" })
                               : ""),
                location:  (fd.get("location") || "").toString().trim(),
                excerpt:   (fd.get("excerpt") || "").toString().trim(),
                body:      (fd.get("body") || "").toString(),
                updatedAt: serverTimestamp()
            };

            const rawFile = fd.get("imageFile");
            if (rawFile && rawFile.size > 0) {
                const file = await compressImage(rawFile);
                if (id) {
                    const existing = allActivities.find(x => x.id === id);
                    if (existing?.imagePath) {
                        try { await deleteObject(ref(storage, existing.imagePath)); } catch (_) {}
                    }
                }
                const path = `activities/${Date.now()}_${sanitizeFilename(file.name)}`;
                const sref = ref(storage, path);
                await uploadBytes(sref, file);
                data.imageUrl  = await getDownloadURL(sref);
                data.imagePath = path;
            }

            if (id) {
                await updateDoc(doc(db, "activities", id), data);
                await logAudit("update", "activity", id, { title: data.title });
                toast("Activity updated");
            } else {
                data.createdAt = serverTimestamp();
                const newDoc = await addDoc(collection(db, "activities"), data);
                await logAudit("create", "activity", newDoc.id, { title: data.title });
                toast("Activity created");
            }

            form.resetDirty?.();
            dlg.close();
            loadActivities();
        } catch (err) {
            console.error(err);
            toast("Save failed: " + err.message, true);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "Save";
        }
    });
}

/* =====================================================
   FACILITIES — LOAD & RENDER
   ===================================================== */
async function loadFacilities() {
    const tbody = document.getElementById("facilitiesTbody");
    tbody.innerHTML = `<tr><td colspan="5" class="empty">Loading…</td></tr>`;
    try {
        const snap = await getDocs(
            query(collection(db, "facilities"), orderBy("order"))
        );
        allFacilities = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        facilityPage = 1;
        paginateAndRender(allFacilities, facilityPage, PAGE_SIZE, renderFacilitiesTable, "facilitiesPagination", p => facilityPage = p, () => allFacilities);
    } catch (err) {
        console.error("loadFacilities failed", err);
        tbody.innerHTML = `<tr><td colspan="5" class="empty">Failed to load: ${escapeHtml(err.message)}</td></tr>`;
    }
}

function filterFacilities(term) {
    const t = term.trim().toLowerCase();
    if (!t) return allFacilities;
    return allFacilities.filter(f =>
        (f.title || "").toLowerCase().includes(t) ||
        (f.description || "").toLowerCase().includes(t)
    );
}

function renderFacilitiesTable(rows) {
    const tbody = document.getElementById("facilitiesTbody");
    if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty">No facility images yet. Click "+ New Facility Image" to add one.</td></tr>`;
        return;
    }
    tbody.innerHTML = rows.map(f => `
        <tr>
            <td>${f.imageUrl
                ? `<img src="${escapeAttr(f.imageUrl)}" class="thumb" alt="">`
                : `<div class="thumb-placeholder">—</div>`}
            </td>
            <td>${escapeHtml(f.title || "")}</td>
            <td style="color:#555;font-size:.85rem">${escapeHtml((f.description || "").slice(0, 100))}${(f.description || "").length > 100 ? "…" : ""}</td>
            <td>${Number(f.order ?? 0)}</td>
            <td class="row-actions">
                <button data-edit-fac="${f.id}">Edit</button>
                <button data-del-fac="${f.id}" class="danger">Delete</button>
            </td>
        </tr>
    `).join("");
}

async function onFacilityRowClick(e) {
    const editId = e.target.dataset.editFac;
    const delId  = e.target.dataset.delFac;
    if (editId) return openFacilityDialog(editId);
    if (delId) {
        const f = allFacilities.find(x => x.id === delId);
        const ok = await confirmDelete(`Delete "${f?.title || "this image"}"? This cannot be undone.`);
        if (!ok) return;
        try {
            if (f?.imagePath) {
                try { await deleteObject(ref(storage, f.imagePath)); } catch (_) {}
            }
            await deleteDoc(doc(db, "facilities", delId));
            await logAudit("delete", "facility", delId, { title: f?.title });
            toast("Facility image deleted");
            loadFacilities();
        } catch (err) {
            toast("Delete failed: " + err.message, true);
        }
    }
}

function openFacilityDialog(id) {
    const dlg  = document.getElementById("facilityDialog");
    const form = document.getElementById("facilityForm");
    form.reset();
    const preview = document.getElementById("facPreview");
    preview.hidden = true;
    preview.src = "";
    form.elements.recordId.value = id || "";
    document.getElementById("facilityDialogTitle").textContent =
        id ? "Edit Facility Image" : "New Facility Image";

    if (id) {
        const f = allFacilities.find(x => x.id === id);
        if (f) {
            form.title.value       = f.title || "";
            form.description.value = f.description || "";
            form.order.value       = f.order ?? 0;
            if (f.imageUrl) {
                preview.src = f.imageUrl;
                preview.hidden = false;
            }
        }
    } else {
        form.order.value = allFacilities.length;
    }
    form.resetDirty?.();
    dlg.showModal();
}

function wireFacilityForm() {
    const dlg  = document.getElementById("facilityDialog");
    const form = document.getElementById("facilityForm");
    const submitBtn = document.getElementById("facilitySubmit");

    attachDirtyGuard(form, dlg);
    document.getElementById("newFacilityBtn").addEventListener("click", () => openFacilityDialog());
    document.getElementById("facilityCancel").addEventListener("click", () => dlg.tryClose());
    dlg.addEventListener("cancel", e => { e.preventDefault(); dlg.tryClose(); });

    document.getElementById("facImageInput").addEventListener("change", e => {
        const file = e.target.files?.[0];
        const preview = document.getElementById("facPreview");
        if (file) {
            preview.src = URL.createObjectURL(file);
            preview.hidden = false;
        }
    });

    form.addEventListener("submit", async e => {
        e.preventDefault();
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving…";

        try {
            const fd = new FormData(form);
            const id = fd.get("recordId");

            const data = {
                title:       (fd.get("title") || "").toString().trim(),
                description: (fd.get("description") || "").toString().trim(),
                order:       Number(fd.get("order") || 0),
                updatedAt:   serverTimestamp()
            };

            const rawFile = fd.get("imageFile");
            if (rawFile && rawFile.size > 0) {
                const file = await compressImage(rawFile);
                if (id) {
                    const existing = allFacilities.find(x => x.id === id);
                    if (existing?.imagePath) {
                        try { await deleteObject(ref(storage, existing.imagePath)); } catch (_) {}
                    }
                }
                const path = `facilities/${Date.now()}_${sanitizeFilename(file.name)}`;
                const sref = ref(storage, path);
                await uploadBytes(sref, file);
                data.imageUrl  = await getDownloadURL(sref);
                data.imagePath = path;
            }

            if (id) {
                await updateDoc(doc(db, "facilities", id), data);
                await logAudit("update", "facility", id, { title: data.title });
                toast("Facility image updated");
            } else {
                if (!data.imageUrl) {
                    toast("Please choose an image file.", true);
                    return;
                }
                data.createdAt = serverTimestamp();
                const newDoc = await addDoc(collection(db, "facilities"), data);
                await logAudit("create", "facility", newDoc.id, { title: data.title });
                toast("Facility image created");
            }

            form.resetDirty?.();
            dlg.close();
            loadFacilities();
        } catch (err) {
            console.error(err);
            toast("Save failed: " + err.message, true);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "Save";
        }
    });
}

/* =====================================================
   ABOUT PAGE CONTENT
   ===================================================== */
async function loadAboutContent() {
    try {
        const snap = await getDoc(doc(db, "site_content", "about"));
        const cfg = snap.exists() ? snap.data() : {};
        const form = document.getElementById("aboutForm");
        const story = Array.isArray(cfg.story) && cfg.story.length ? cfg.story : DEFAULT_ABOUT.story;
        form.story1.value = story[0] || "";
        form.story2.value = story[1] || "";
        form.story3.value = story[2] || "";
        form.missionText.value = cfg.mission || DEFAULT_ABOUT.mission;
        form.visionText.value  = cfg.vision  || DEFAULT_ABOUT.vision;
        renderValuesEditor(Array.isArray(cfg.values) && cfg.values.length ? cfg.values : DEFAULT_VALUES);
    } catch (err) {
        console.error("loadAboutContent:", err);
        toast("Failed to load About content", true);
    }
}

function renderValuesEditor(values) {
    const container = document.getElementById("valuesEditor");
    const filled = [0, 1, 2, 3, 4].map(i => values[i] || DEFAULT_VALUES[i] || { title: "", description: "" });
    container.innerHTML = filled.map((v, i) => `
        <div style="border:1px solid var(--ad-border);border-radius:6px;padding:.8rem 1rem;margin-bottom:.8rem;background:#fafafa">
            <label>Value ${i + 1} Title
                <input data-value-title="${i}" value="${escapeAttr(v.title || "")}">
            </label>
            <label>Value ${i + 1} Description
                <textarea data-value-desc="${i}" rows="3">${escapeHtml(v.description || "")}</textarea>
            </label>
        </div>
    `).join("");
}

function wireAboutForm() {
    document.getElementById("saveAboutBtn").addEventListener("click", async () => {
        const form = document.getElementById("aboutForm");
        const btn = document.getElementById("saveAboutBtn");
        btn.disabled = true;
        btn.textContent = "Saving…";
        try {
            const story = [form.story1.value, form.story2.value, form.story3.value]
                .map(s => s.trim()).filter(Boolean);
            const values = [0, 1, 2, 3, 4].map(i => ({
                title:       (document.querySelector(`[data-value-title="${i}"]`)?.value || "").trim(),
                description: (document.querySelector(`[data-value-desc="${i}"]`)?.value || "").trim()
            }));
            await setDoc(doc(db, "site_content", "about"), {
                story,
                mission: form.missionText.value.trim(),
                vision:  form.visionText.value.trim(),
                values,
                updatedAt: serverTimestamp()
            }, { merge: true });
            await logAudit("update", "about", "about", { storyParagraphs: story.length });
            toast("About page saved");
        } catch (err) {
            console.error(err);
            toast("Save failed: " + err.message, true);
        } finally {
            btn.disabled = false;
            btn.textContent = "Save Changes";
        }
    });
}

/* =====================================================
   CONTACT INFO
   ===================================================== */
async function loadContactInfo() {
    try {
        const snap = await getDoc(doc(db, "site_content", "contact"));
        const cfg = snap.exists() ? snap.data() : {};
        const form = document.getElementById("contactForm");
        form.address.value    = cfg.address || DEFAULT_CONTACT.address;
        const phones = Array.isArray(cfg.phones) && cfg.phones.length ? cfg.phones : DEFAULT_CONTACT.phones;
        form.phone1.value     = phones[0] || "";
        form.phone2.value     = phones[1] || "";
        form.phone3.value     = phones[2] || "";
        form.email.value      = cfg.email || DEFAULT_CONTACT.email;
        form.hoursLabel.value = cfg.hoursLabel || DEFAULT_CONTACT.hoursLabel;
        form.hoursText.value  = cfg.hoursText  || DEFAULT_CONTACT.hoursText;
    } catch (err) {
        console.error("loadContactInfo:", err);
        toast("Failed to load Contact info", true);
    }
}

function wireContactInfoForm() {
    document.getElementById("saveContactBtn").addEventListener("click", async () => {
        const form = document.getElementById("contactForm");
        const btn = document.getElementById("saveContactBtn");
        btn.disabled = true;
        btn.textContent = "Saving…";
        try {
            const phones = [form.phone1.value, form.phone2.value, form.phone3.value]
                .map(s => s.trim()).filter(Boolean);
            await setDoc(doc(db, "site_content", "contact"), {
                address:    form.address.value.trim(),
                phones,
                email:      form.email.value.trim(),
                hoursLabel: form.hoursLabel.value.trim(),
                hoursText:  form.hoursText.value.trim(),
                updatedAt:  serverTimestamp()
            }, { merge: true });
            await logAudit("update", "contact", "contact", { phones: phones.length });
            toast("Contact info saved");
        } catch (err) {
            console.error(err);
            toast("Save failed: " + err.message, true);
        } finally {
            btn.disabled = false;
            btn.textContent = "Save Changes";
        }
    });
}

/* =====================================================
   INBOX — LOAD, RENDER, DETAIL
   ===================================================== */
let allMessages = [];

async function loadMessages() {
    const tbody = document.getElementById("inboxTbody");
    tbody.innerHTML = `<tr><td colspan="6" class="empty">Loading…</td></tr>`;
    try {
        const snap = await getDocs(
            query(collection(db, "contact_messages"), orderBy("sentAt", "desc"))
        );
        allMessages = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        inboxPage = 1;
        paginateAndRender(allMessages, inboxPage, PAGE_SIZE, renderInboxTable, "inboxPagination", p => inboxPage = p, () => allMessages);
    } catch (err) {
        console.error("loadMessages:", err);
        tbody.innerHTML = `<tr><td colspan="6" class="empty">Failed to load messages.</td></tr>`;
    }
}

function renderInboxTable(msgs) {
    const tbody = document.getElementById("inboxTbody");
    if (!msgs.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty">No messages yet.</td></tr>`;
        return;
    }
    tbody.innerHTML = msgs.map(m => {
        const date = m.sentAt?.toDate ? m.sentAt.toDate().toLocaleDateString() : "—";
        const cls = m.read ? "" : " unread";
        return `<tr class="msg-row${cls}" data-id="${m.id}">
            <td><span class="${m.read ? "" : "unread-dot"}"></span></td>
            <td>${escapeHtml(m.name)}</td>
            <td>${escapeHtml(m.subject)}</td>
            <td>${escapeHtml(m.category)}</td>
            <td>${date}</td>
            <td class="row-actions">
                <button class="view-msg">View</button>
                <button class="danger delete-msg">Delete</button>
            </td>
        </tr>`;
    }).join("");
}

function filterMessages(term) {
    const t = term.toLowerCase().trim();
    if (!t) return allMessages;
    return allMessages.filter(m =>
        (m.name || "").toLowerCase().includes(t) ||
        (m.email || "").toLowerCase().includes(t) ||
        (m.subject || "").toLowerCase().includes(t) ||
        (m.category || "").toLowerCase().includes(t)
    );
}

function subscribeUnreadCount() {
    const q = query(
        collection(db, "contact_messages"),
        where("read", "==", false)
    );
    onSnapshot(q, snap => {
        const badge = document.getElementById("inboxBadge");
        const count = snap.size;
        if (count > 0) {
            badge.textContent = count > 99 ? "99+" : count;
            badge.style.display = "inline-flex";
        } else {
            badge.style.display = "none";
        }
    }, err => console.error("Unread badge subscription:", err));
}

async function onInboxRowClick(e) {
    const btn = e.target.closest("button");
    const row = e.target.closest("tr[data-id]");
    if (!btn || !row) return;
    const id = row.dataset.id;
    const msg = allMessages.find(m => m.id === id);
    if (!msg) return;

    if (btn.classList.contains("view-msg")) {
        openMessageDialog(msg);
    } else if (btn.classList.contains("delete-msg")) {
        const ok = await confirmDelete(`Delete message from "${msg.name}"?`);
        if (!ok) return;
        try {
            await deleteDoc(doc(db, "contact_messages", id));
            await logAudit("delete", "message", id, { from: msg.name, subject: msg.subject });
            toast("Message deleted");
            loadMessages();
        } catch (err) {
            toast("Delete failed: " + err.message, true);
        }
    }
}

async function openMessageDialog(msg) {
    const dlg = document.getElementById("messageDialog");
    document.getElementById("messageDialogTitle").textContent = msg.subject || "(no subject)";
    document.getElementById("msgFrom").textContent = msg.name || "—";
    document.getElementById("msgEmail").textContent = msg.email || "—";
    document.getElementById("msgPhone").textContent = msg.phone || "—";
    document.getElementById("msgCategory").textContent = msg.category || "—";
    document.getElementById("msgBody").textContent = msg.message || "";
    const date = msg.sentAt?.toDate ? msg.sentAt.toDate().toLocaleString() : "—";
    document.getElementById("msgDate").textContent = date;

    dlg.dataset.msgId = msg.id;
    dlg.dataset.msgEmail = msg.email || "";
    dlg.showModal();

    if (!msg.read) {
        try {
            await updateDoc(doc(db, "contact_messages", msg.id), { read: true });
            msg.read = true;
            renderInboxTable(allMessages);
        } catch (err) {
            console.error("Mark read failed:", err);
        }
    }
}

function wireMessageDialog() {
    const dlg = document.getElementById("messageDialog");
    document.getElementById("msgCloseBtn").addEventListener("click", () => dlg.close());
    document.getElementById("msgReplyBtn").addEventListener("click", () => {
        const email = dlg.dataset.msgEmail;
        if (email) {
            window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`, "_blank");
        }
    });
    document.getElementById("msgDeleteBtn").addEventListener("click", async () => {
        const id = dlg.dataset.msgId;
        const ok = await confirmDelete("Delete this message?");
        if (!ok) return;
        try {
            await deleteDoc(doc(db, "contact_messages", id));
            await logAudit("delete", "message", id);
            toast("Message deleted");
            dlg.close();
            loadMessages();
        } catch (err) {
            toast("Delete failed: " + err.message, true);
        }
    });
}

/* =====================================================
   AUDIT LOG
   ===================================================== */
let allAuditEntries = [];
let auditPage = 1;

async function loadAuditLog() {
    const tbody = document.getElementById("auditTbody");
    tbody.innerHTML = `<tr><td colspan="5" class="empty">Loading…</td></tr>`;
    try {
        const snap = await getDocs(
            query(collection(db, "audit_log"), orderBy("at", "desc"), limit(500))
        );
        allAuditEntries = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        auditPage = 1;
        paginateAndRender(allAuditEntries, auditPage, PAGE_SIZE, renderAuditTable, "auditPagination", p => auditPage = p, () => allAuditEntries);
    } catch (err) {
        console.error("loadAuditLog:", err);
        tbody.innerHTML = `<tr><td colspan="5" class="empty">Failed to load: ${escapeHtml(err.message)}</td></tr>`;
    }
}

function filterAudit(term) {
    const t = term.toLowerCase().trim();
    if (!t) return allAuditEntries;
    return allAuditEntries.filter(e =>
        (e.action || "").toLowerCase().includes(t) ||
        (e.entity || "").toLowerCase().includes(t) ||
        (e.actorEmail || "").toLowerCase().includes(t) ||
        JSON.stringify(e.details || {}).toLowerCase().includes(t)
    );
}

function renderAuditTable(rows) {
    const tbody = document.getElementById("auditTbody");
    if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="empty">No audit entries yet.</td></tr>`;
        return;
    }
    tbody.innerHTML = rows.map(e => {
        const when = e.at?.toDate ? e.at.toDate().toLocaleString() : "—";
        const detailStr = e.details
            ? Object.entries(e.details).map(([k, v]) => `${k}: ${v}`).join(", ")
            : "";
        const actionColor = { create: "#27ae60", update: "#2980b9", delete: "#c0392b" }[e.action] || "#666";
        return `<tr>
            <td style="font-size:.82rem;color:#666;white-space:nowrap">${escapeHtml(when)}</td>
            <td>${escapeHtml(e.actorEmail || "—")}</td>
            <td><span style="color:${actionColor};font-weight:600;text-transform:uppercase;font-size:.78rem">${escapeHtml(e.action || "")}</span></td>
            <td>${escapeHtml(e.entity || "")}</td>
            <td style="color:#555">${escapeHtml(detailStr)}</td>
        </tr>`;
    }).join("");
}

function wireAuditPanel() {
    document.getElementById("refreshAuditBtn").addEventListener("click", loadAuditLog);
    document.getElementById("auditSearchInput").addEventListener("input", e => {
        auditPage = 1;
        const filtered = filterAudit(e.target.value);
        paginateAndRender(filtered, auditPage, PAGE_SIZE, renderAuditTable, "auditPagination", p => auditPage = p, () => filterAudit(e.target.value));
    });
}

async function logAudit(action, entity, entityId, details = {}) {
    try {
        const user = auth.currentUser;
        await addDoc(collection(db, "audit_log"), {
            action,                     // "create" | "update" | "delete"
            entity,                     // "product" | "activity" | "message" | "homepage"
            entityId: entityId || null,
            details,                    // e.g. { name: "Amotral 20%" }
            actorEmail: user?.email || "unknown",
            actorUid: user?.uid || null,
            at: serverTimestamp()
        });
    } catch (err) {
        console.error("Audit log write failed:", err);
    }
}

/* =====================================================
   HOMEPAGE SETTINGS
   ===================================================== */
async function loadHomepageSettings() {
    try {
        const snap = await getDoc(doc(db, "site_config", "homepage"));
        const cfg = snap.exists() ? snap.data() : {};
        const form = document.getElementById("homepageForm");
        form.heroTitle.value = cfg.heroTitle || "";
        form.heroSubtext.value = cfg.heroSubtext || "";
        renderFeaturedPicker(cfg.featuredProductIds || []);
    } catch (err) {
        console.error("loadHomepageSettings:", err);
        toast("Failed to load homepage settings", true);
    }
}

function renderFeaturedPicker(selectedIds) {
    const picker = document.getElementById("featuredPicker");
    const waitProducts = () => {
        if (!allProducts.length) {
            setTimeout(waitProducts, 200);
            return;
        }
        const selSet = new Set(selectedIds);
        picker.innerHTML = allProducts.map(p => {
            const checked = selSet.has(p.id);
            const img = p.imageUrl
                ? `<img src="${escapeAttr(p.imageUrl)}" alt="">`
                : `<div class="ad-feat-placeholder"></div>`;
            return `<label class="ad-feat-item${checked ? " checked" : ""}">
                <input type="checkbox" value="${p.id}" ${checked ? "checked" : ""}>
                ${img}
                <span>${escapeHtml(p.name)}</span>
            </label>`;
        }).join("");
        picker.querySelectorAll("input[type=checkbox]").forEach(cb =>
            cb.addEventListener("change", () => cb.closest("label").classList.toggle("checked", cb.checked))
        );
    };
    waitProducts();
}

function wireHomepageForm() {
    document.getElementById("saveHomepageBtn").addEventListener("click", async () => {
        const form = document.getElementById("homepageForm");
        const btn = document.getElementById("saveHomepageBtn");
        btn.disabled = true;
        btn.textContent = "Saving…";
        try {
            const featuredIds = Array.from(
                document.querySelectorAll("#featuredPicker input[type=checkbox]:checked")
            ).map(cb => cb.value).slice(0, 6);

            await setDoc(doc(db, "site_config", "homepage"), {
                heroTitle: form.heroTitle.value.trim(),
                heroSubtext: form.heroSubtext.value.trim(),
                featuredProductIds: featuredIds,
                updatedAt: serverTimestamp()
            }, { merge: true });

            await logAudit("update", "homepage", "homepage", { featuredCount: featuredIds.length });
            toast("Homepage settings saved");
        } catch (err) {
            console.error(err);
            toast("Save failed: " + err.message, true);
        } finally {
            btn.disabled = false;
            btn.textContent = "Save Changes";
        }
    });
}

/* =====================================================
   HELPERS
   ===================================================== */
const PAGE_SIZE = 15;
let productPage = 1, activityPage = 1, inboxPage = 1, facilityPage = 1;

function paginateAndRender(allRows, page, pageSize, renderFn, paginationElId, setPageFn, allRowsGetter) {
    const total = allRows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (page > totalPages) page = totalPages;
    const start = (page - 1) * pageSize;
    const slice = allRows.slice(start, start + pageSize);
    renderFn(slice);

    const pagEl = document.getElementById(paginationElId);
    if (totalPages <= 1) { pagEl.innerHTML = ""; return; }
    let html = `<button ${page <= 1 ? "disabled" : ""} data-pg="${page - 1}">‹</button>`;
    for (let i = 1; i <= totalPages; i++) {
        html += `<button class="${i === page ? "active" : ""}" data-pg="${i}">${i}</button>`;
    }
    html += `<button ${page >= totalPages ? "disabled" : ""} data-pg="${page + 1}">›</button>`;
    html += `<span class="ad-page-info">${total} total</span>`;
    pagEl.innerHTML = html;
    pagEl.onclick = e => {
        const btn = e.target.closest("button[data-pg]");
        if (!btn || btn.disabled) return;
        setPageFn(Number(btn.dataset.pg));
        paginateAndRender(allRowsGetter(), Number(btn.dataset.pg), pageSize, renderFn, paginationElId, setPageFn, allRowsGetter);
    };
}

function confirmDelete(msg) {
    return new Promise(resolve => {
        const dlg = document.getElementById("confirmDeleteDialog");
        document.getElementById("confirmDeleteMsg").textContent = msg;
        const ok = document.getElementById("confirmDeleteOk");
        const cancel = document.getElementById("confirmDeleteCancel");
        function cleanup(result) {
            ok.removeEventListener("click", onOk);
            cancel.removeEventListener("click", onCancel);
            dlg.removeEventListener("close", onClose);
            dlg.close();
            resolve(result);
        }
        function onOk() { cleanup(true); }
        function onCancel() { cleanup(false); }
        function onClose() { cleanup(false); }
        ok.addEventListener("click", onOk);
        cancel.addEventListener("click", onCancel);
        dlg.addEventListener("close", onClose);
        dlg.showModal();
    });
}

function attachDirtyGuard(form, dlg) {
    let dirty = false;
    form.addEventListener("input", () => { dirty = true; });
    form.addEventListener("change", () => { dirty = true; });
    form.resetDirty = () => { dirty = false; };
    dlg.tryClose = async () => {
        if (!dirty) { dlg.close(); return; }
        const ok = await confirmDelete("You have unsaved changes. Discard them?");
        if (ok) { dirty = false; dlg.close(); }
    };
}

async function compressImage(file, maxWidth = 1200, quality = 0.8) {
    if (!file.type.startsWith("image/") || file.size < 200 * 1024) return file;
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            let w = img.width, h = img.height;
            if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
            const canvas = document.createElement("canvas");
            canvas.width = w; canvas.height = h;
            canvas.getContext("2d").drawImage(img, 0, 0, w, h);
            canvas.toBlob(blob => {
                resolve(blob && blob.size < file.size
                    ? new File([blob], file.name, { type: "image/jpeg" })
                    : file);
            }, "image/jpeg", quality);
        };
        img.onerror = () => resolve(file);
        img.src = URL.createObjectURL(file);
    });
}

function sanitizeFilename(name) {
    return (name || "file")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 80);
}

function escapeHtml(s = "") {
    return String(s).replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
}

function escapeAttr(s = "") {
    return String(s).replace(/"/g, "&quot;");
}

let toastTimer = null;
function toast(msg, isError = false) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.toggle("error", !!isError);
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

/* =====================================================
   MOBILE SIDEBAR (hamburger + backdrop)
   ===================================================== */
function openMobileSidebar() {
    document.getElementById("adminSidebar")?.classList.add("open");
    document.getElementById("sidebarBackdrop")?.classList.add("show");
}
function closeMobileSidebar() {
    document.getElementById("adminSidebar")?.classList.remove("open");
    document.getElementById("sidebarBackdrop")?.classList.remove("show");
}
function wireMobileSidebar() {
    const burger = document.getElementById("sidebarHamburger");
    const backdrop = document.getElementById("sidebarBackdrop");
    if (burger && !burger.dataset.wired) {
        burger.dataset.wired = "1";
        burger.addEventListener("click", () => {
            const sb = document.getElementById("adminSidebar");
            if (sb?.classList.contains("open")) closeMobileSidebar();
            else openMobileSidebar();
        });
    }
    if (backdrop && !backdrop.dataset.wired) {
        backdrop.dataset.wired = "1";
        backdrop.addEventListener("click", closeMobileSidebar);
    }
}

/* =====================================================
   DASHBOARD (Overview) — metric cards + Chart.js
   ===================================================== */
let dashChart = null;
let dashLoadedOnce = false;

function wireDashboard() {
    // Greeting + date (fixed on init)
    const greet = document.getElementById("dashGreeting");
    const dateEl = document.getElementById("dashDate");
    if (greet) {
        const hr = new Date().getHours();
        const part = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
        const name = (auth.currentUser?.email || "").split("@")[0];
        greet.textContent = name ? `${part}, ${name}` : `${part}`;
    }
    if (dateEl) {
        dateEl.textContent = new Date().toLocaleDateString(undefined, {
            weekday: "long", year: "numeric", month: "long", day: "numeric"
        });
    }
    // First load (default tab)
    loadDashboardOverview();
}

async function loadDashboardOverview() {
    // Use cached arrays when available; otherwise fetch lightly.
    try {
        const [prodSnap, actSnap, facSnap, unreadSnap] = await Promise.all([
            allProducts.length   ? null : getDocs(collection(db, "products")),
            allActivities.length ? null : getDocs(collection(db, "activities")),
            allFacilities.length ? null : getDocs(collection(db, "facilities")),
            getDocs(query(collection(db, "contact_messages"), where("read", "==", false)))
        ]);

        const products = allProducts.length   ? allProducts   : prodSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const activities = allActivities.length ? allActivities : actSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const facilities = allFacilities.length ? allFacilities : facSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        const unreadCount = unreadSnap.size;

        setMetric("metricProducts", products.length);
        setMetric("metricActivities", activities.length);
        setMetric("metricUnread", unreadCount);
        setMetric("metricFacilities", facilities.length);

        renderCategoryChart(products);
        renderRecentActivityList(activities);
        dashLoadedOnce = true;
    } catch (err) {
        console.error("Dashboard load failed:", err);
        if (!dashLoadedOnce) {
            ["metricProducts", "metricActivities", "metricUnread", "metricFacilities"]
                .forEach(id => setMetric(id, "—"));
        }
    }
}

function setMetric(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function renderCategoryChart(products) {
    const canvas = document.getElementById("chartByCategory");
    if (!canvas || typeof Chart === "undefined") return;

    // Aggregate counts by top-level category (fallback to "Other")
    const counts = {};
    for (const p of products) {
        const key = labelForCategory(p.category) || "Other";
        counts[key] = (counts[key] || 0) + 1;
    }
    const labels = Object.keys(counts);
    const values = labels.map(k => counts[k]);

    const palette = ["#E3141B", "#F6A623", "#1C9A77", "#2F7FD1", "#8E4EC6", "#D14A9E", "#4A90E2", "#FFC857", "#6BCB77", "#9AA0A6"];
    const bg = labels.map((_, i) => palette[i % palette.length]);

    if (dashChart) dashChart.destroy();

    if (!labels.length) {
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#9ca3af";
        ctx.font = "14px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("No products yet", canvas.width / 2, canvas.height / 2);
        return;
    }

    const textColor = getComputedStyle(document.body).getPropertyValue("--ad-text").trim() || "#1f2937";

    dashChart = new Chart(canvas.getContext("2d"), {
        type: "doughnut",
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: bg,
                borderWidth: 2,
                borderColor: getComputedStyle(document.body).getPropertyValue("--ad-surface").trim() || "#fff"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "62%",
            plugins: {
                legend: {
                    position: "bottom",
                    labels: { color: textColor, boxWidth: 12, padding: 12, font: { size: 12 } }
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const total = values.reduce((a, b) => a + b, 0);
                            const pct = total ? Math.round((ctx.parsed / total) * 100) : 0;
                            return ` ${ctx.label}: ${ctx.parsed} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });
}

function renderRecentActivityList(activities) {
    const container = document.getElementById("dashActivityList");
    if (!container) return;
    const items = [...activities]
        .sort((a, b) => {
            const av = a.date?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0;
            const bv = b.date?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
            return bv - av;
        })
        .slice(0, 6);

    if (!items.length) {
        container.innerHTML = `<p style="color:var(--ad-muted);font-size:.88rem;margin:.5rem 0;">No recent activity.</p>`;
        return;
    }

    container.innerHTML = items.map(a => {
        const title = escapeHtml(a.title || "(Untitled)");
        const when = a.date?.toDate ? a.date.toDate().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";
        const loc  = escapeHtml(a.location || "");
        return `
            <div class="ad-activity-item">
                <div class="ad-activity-title">${title}</div>
                <div class="ad-activity-meta">${when}${loc ? " &middot; " + loc : ""}</div>
            </div>
        `;
    }).join("");
}

/* =====================================================
   SETTINGS PANEL — account info + password change
   ===================================================== */
function populateSettingsPanel() {
    const user = auth.currentUser;
    const emailEl = document.getElementById("settingsEmail");
    const roleEl  = document.getElementById("settingsRole");
    const uidEl   = document.getElementById("settingsUid");
    if (emailEl) emailEl.textContent = user?.email || "—";
    if (roleEl)  roleEl.textContent  = currentRole || "editor";
    if (uidEl)   uidEl.textContent   = user?.uid || "—";
}

function wireSettingsPanel() {
    const form = document.getElementById("passwordForm");
    if (!form || form.dataset.wired === "1") return;
    form.dataset.wired = "1";

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const currentPw = document.getElementById("currentPassword").value;
        const newPw     = document.getElementById("newPassword").value;
        const confirmPw = document.getElementById("confirmPassword").value;

        if (newPw.length < 8) {
            toast("New password must be at least 8 characters.", true);
            return;
        }
        if (newPw !== confirmPw) {
            toast("New password and confirmation don't match.", true);
            return;
        }
        if (newPw === currentPw) {
            toast("New password must be different from the current one.", true);
            return;
        }

        const submitBtn = document.getElementById("passwordSubmit");
        const spinner = submitBtn?.querySelector(".ad-spinner");
        const labelEl = submitBtn?.querySelector(".ad-btn-label");
        if (submitBtn) submitBtn.disabled = true;
        if (spinner) spinner.hidden = false;
        if (labelEl) labelEl.textContent = "Updating…";

        try {
            const user = auth.currentUser;
            if (!user || !user.email) throw new Error("Not signed in.");
            const cred = EmailAuthProvider.credential(user.email, currentPw);
            await reauthenticateWithCredential(user, cred);
            await updatePassword(user, newPw);
            try { await logAudit("update", "account", user.uid, { field: "password" }); } catch (_) {}
            toast("Password updated successfully.");
            form.reset();
        } catch (err) {
            console.error("Password update failed:", err);
            toast(friendlyAuthError(err) || "Could not update password.", true);
        } finally {
            if (submitBtn) submitBtn.disabled = false;
            if (spinner) spinner.hidden = true;
            if (labelEl) labelEl.textContent = "Update password";
        }
    });
}
