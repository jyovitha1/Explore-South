/**
 * Explore South - Core app module
 * Shared: config, i18n, data loading, header, helpers, PWA registration.
 */
(function () {
  "use strict";

  const CONFIG = window.ES_CONFIG || { weather: {}, maps: {} };
  const LANG_KEY = "exploreSouth.lang";
  const USER_KEY = "exploreSouth.user";
  const TOKEN_KEY = "exploreSouth.token";

  const REVIEW_PREFIX = "exploreSouth.reviews.";

  /* ---------- native storage (Capacitor Preferences, localStorage fallback) ---------- */
  const _prefs = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Preferences);
  async function getPref(key) {
    if (_prefs) { try { const r = await _prefs.getValue({key}); return (r && r.value) || ""; } catch(e) {} }
    return localStorage.getItem(key) || "";
  }
  async function setPref(key, val) {
    if (_prefs) { try { await _prefs.setValue({key, value: val}); return; } catch(e) {} }
    localStorage.setItem(key, val);
  }
  async function removePref(key) {
    if (_prefs) { try { await _prefs.remove({key}); return; } catch(e) {} }
    localStorage.removeItem(key);
  }

  let lang = "en";
  let cachedUser = null;
  let translations = {};
  let places = [];
  let placesLoaded = false;

  /* ---------- tiny helpers ---------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------- i18n ---------- */
  function t(key, vars) {
    let str = (translations[lang] && translations[lang][key]) || (translations.en && translations.en[key]) || key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        str = str.replace(new RegExp("\\{" + k + "\\}", "g"), vars[k]);
      });
    }
    return str;
  }

  async function setLang(code) {
    lang = code;
    await setPref(LANG_KEY, code);
    document.documentElement.lang = code;
    applyTranslations();
    applyGoogleLanguage(code);
  }

  function currentLang() {
    return lang;
  }

  function applyTranslations() {
    document.documentElement.lang = lang;
    $$("[data-i18n]").forEach((el) => { el.textContent = t(el.getAttribute("data-i18n")); });
    $$("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.getAttribute("data-i18n-html")); });
    $$("[data-i18n-placeholder]").forEach((el) => {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
    });
    $$("[data-i18n-title]").forEach((el) => {
      el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
    });
    if (window.ESOnLangChange) window.ESOnLangChange(lang);
  }

  /* ---------- data loading ---------- */
  async function loadPlaces() {
    if (placesLoaded) return places;
    const res = await fetch("data/places.json");
    const json = await res.json();
    places = json.places || [];
    placesLoaded = true;
    return places;
  }

  async function loadTranslations() {
    if (translations.en) return translations;
    const res = await fetch("data/translations.json");
    translations = await res.json();
    return translations;
  }

  function getPlaces() {
    return places;
  }

  function getPlace(id) {
    return places.find((p) => p.id === id);
  }

  /* ---------- auth (backend API with localStorage fallback) ---------- */
  function getUser() { return cachedUser; }
  async function setUser(u) { cachedUser = u; await setPref(USER_KEY, u ? JSON.stringify(u) : ""); }

  async function apiFetch(path, options) {
    options = options || {};
    const headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
    const token = await getPref(TOKEN_KEY) || null;
    if (token) headers.Authorization = "Bearer " + token;
    const res = await fetch(path, Object.assign({}, options, { headers }));
    if (!res.ok) {
      let msg = "Request failed";
      try { const j = await res.json(); msg = j.error || msg; } catch (e) {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json();
  }

  async function login(email) {
    email = (email || "").trim();
    try {
      const r = await apiFetch("/api/auth/email", { method: "POST", body: JSON.stringify({ email }) });
      await setPref(TOKEN_KEY, r.token);
      await setUser(r.user);
      return r.user;
    } catch (e) {
      const user = { email, name: email ? email.split("@")[0] : "Guest", guest: !email };
      await setUser(user);
      return user;
    }
  }

  async function loginGuest(name) {
    try {
      const r = await apiFetch("/api/auth/guest", { method: "POST", body: JSON.stringify({ name: name || "Guest" }) });
      await setPref(TOKEN_KEY, r.token);
      await setUser(r.user);
      return r.user;
    } catch (e) {
      const user = { email: "", name: name || "Guest", guest: true };
      await setUser(user);
      return user;
    }
  }

  async function logout() {
    try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch (e) {}
    await removePref(TOKEN_KEY);
    await removePref(USER_KEY);
    cachedUser = null;
  }

  function requireAuth() {
    if (!getUser()) {
      window.location.href = "index.html";
      return false;
    }
    return true;
  }

  /* ---------- header ---------- */
  function renderHeader(active) {
    const host = $("#site-header");
    if (!host) return;
    const user = getUser() || { name: "Guest" };
    const initial = (user.name || "G").trim().charAt(0).toUpperCase();

    const langSelect = [
      ["en", "English"], ["hi", "Hindi"], ["ta", "Tamil"], ["te", "Telugu"],
      ["kn", "Kannada"], ["ml", "Malayalam"]
    ].map(([code, label]) =>
      `<option value="${code}" ${code === lang ? "selected" : ""}>${label}</option>`
    ).join("");

    host.innerHTML = `
      <div class="container">
        <a class="brand" href="home.html">
          <img src="assets/img/icon.svg" alt="Explore South">
          <span>Explore South<small>like a local</small></span>
        </a>
        <nav class="main-nav" aria-label="Main navigation">
          <a href="home.html" data-i18n="nav.home" class="${active === "home" ? "active" : ""}">Home</a>
          <a href="places.html" data-i18n="nav.places" class="${active === "places" ? "active" : ""}">Browse Places</a>
          <a href="language.html" data-i18n="nav.language" class="${active === "language" ? "active" : ""}">Language</a>
        </nav>
        <div class="nav-user">
          <span class="avatar" title="${esc(user.name)}">${esc(initial)}</span>
          <select class="lang-select" aria-label="Language" title="Language" style="padding:6px 10px;border-radius:999px;border:2px solid var(--cream-deep);background:var(--white);font-size:.82rem;font-family:var(--font-sans);color:var(--ink);">
            ${langSelect}
          </select>
          <button class="logout" data-i18n="nav.logout">Logout</button>
        </div>
      </div>`;

    $(".lang-select", host).addEventListener("change", (e) => setLang(e.target.value));
    $(".logout", host).addEventListener("click", logout);
  }

  /* ---------- search ---------- */
  function searchPlaces(query) {
    const q = (query || "").trim().toLowerCase();
    if (!q) return places;
    return places.filter((p) => {
      const hay = [p.name, p.localName, p.state, p.region, p.tagline, p.overview]
        .concat(p.tags || [])
        .concat((p.food || "") + " " + (p.temples || ""))
        .join(" ").toLowerCase();
      return q.split(/\s+/).every((w) => hay.includes(w));
    });
  }

  function stars(rating) {
    const full = Math.round(rating);
    let out = "";
    for (let i = 1; i <= 5; i++) out += `<span class="${i <= full ? "" : "dim"}">★</span>`;
    return `<span class="stars">${out}</span>`;
  }

  /* Light markdown-ish renderer: "- " => bullets, newline => paragraphs */
  function renderText(text) {
    if (!text) return "";
    const lines = String(text).split(/\r?\n/);
    const html = [];
    let list = [];
    const flush = () => {
      if (list.length) {
        html.push("<ul>" + list.map((li) => `<li>${esc(li)}</li>`).join("") + "</ul>");
        list = [];
      }
    };
    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) { flush(); return; }
      if (trimmed.startsWith("- ")) { list.push(trimmed.slice(2)); }
      else { flush(); html.push(`<p>${esc(trimmed)}</p>`); }
    });
    flush();
    return html.join("");
  }

  function monthName(m) {
    try {
      return new Intl.DateTimeFormat(lang || "en", { month: "long" }).format(new Date(2026, m - 1, 1));
    } catch (e) {
      return ["January", "February", "March", "April", "May", "June", "July",
        "August", "September", "October", "November", "December"][m - 1];
    }
  }

  function monthShort(m) {
    try {
      return new Intl.DateTimeFormat(lang || "en", { month: "short" }).format(new Date(2026, m - 1, 1));
    } catch (e) {
      return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
    }
  }

  /* ---------- reviews (backend API with localStorage fallback) ---------- */
  async function getReviews(placeId) {
    const seed = (getPlace(placeId) || {}).reviews || [];
    try {
      const r = await apiFetch("/api/places/" + encodeURIComponent(placeId) + "/reviews");
      const user = r.reviews || [];
      const merged = user.slice();
      merged.push.apply(merged, seed.filter((s) => !user.some((u) => u.name === s.name && u.text === s.text)));
      return merged;
    } catch (e) {
      let saved = [];
      try { const s = await getPref(REVIEW_PREFIX + placeId); saved = s ? JSON.parse(s) : []; } catch (e2) {}
      return saved.concat(seed.filter((r) => !saved.some((s) => s._seed && s._seed === (r.name + r.text))));
    }
  }

  async function addReview(placeId, review) {
    try {
      return await apiFetch("/api/places/" + encodeURIComponent(placeId) + "/reviews", { method: "POST", body: JSON.stringify(review) });
    } catch (e) {
      const key = REVIEW_PREFIX + placeId;
      let saved = [];
      try { const s = await getPref(key); saved = s ? JSON.parse(s) : []; } catch (e2) {}
      saved.push(Object.assign({ _user: true, date: new Date().toISOString().slice(0, 10) }, review));
      await setPref(key, JSON.stringify(saved));
      return { ok: true, local: true };
    }
  }

  /* ---------- PWA ---------- */
  function registerSW() {
    if (window.Capacitor) return;
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (e) => {
        if (e.data && e.data.type === "NEW_VERSION") {
          caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => location.reload());
        }
      });
    }
  }

  function addInstallButton() {
    const host = $("#site-header .nav-user");
    if (!host || $(".pwa-install", host)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pwa-install";
    button.textContent = "Install";
    button.addEventListener("click", async () => {
      const prompt = window.ESInstallPrompt;
      if (!prompt) return;
      prompt.prompt();
      await prompt.userChoice;
      window.ESInstallPrompt = null;
      button.remove();
    });
    const logout = $(".logout", host);
    host.insertBefore(button, logout);
  }

  function installPrompt() {
    if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) return;

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      window.ESInstallPrompt = e;
      addInstallButton();
    });
    window.addEventListener("appinstalled", () => {
      window.ESInstallPrompt = null;
      $(".pwa-install", document) && $(".pwa-install", document).remove();
    });

    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIOS) {
      const host = $("#site-header .nav-user");
      if (!host || $(".pwa-install", host)) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pwa-install";
      button.textContent = "Install";
      button.addEventListener("click", () => {
        alert('To install Explore South: tap the Share button, then choose "Add to Home Screen".');
      });
      host.insertBefore(button, $(".logout", host));
    }
  }

  /* ---------- full-page machine translation fallback ----------
   * Static UI strings are localized in translations.json. Place/route-specific
   * content in places.json is translated on the page so that it is not left in
   * English when a supported language is selected. This requires network access
   * to Google Translate.
   */
  function applyGoogleLanguage(code) {
    const translateCode = code === "en" ? "en" : code;
    const apply = () => {
      const select = document.querySelector(".goog-te-combo");
      if (!select) return;
      if (select.value !== translateCode) {
        select.value = translateCode;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    };

    if (window.google && window.google.translate) {
      apply();
      window.setTimeout(apply, 500);
      window.setTimeout(apply, 1500);
      return;
    }

    if (!document.getElementById("google_translate_element")) {
      const host = document.createElement("div");
      host.id = "google_translate_element";
      host.setAttribute("aria-hidden", "true");
      host.style.cssText = "position:fixed;left:-9999px;top:0;";
      document.body.appendChild(host);

      window.googleTranslateElementInit = function () {
        if (!window.google || !window.google.translate) return;
        new window.google.translate.TranslateElement({
          pageLanguage: "en",
          includedLanguages: "en,hi,ta,te,kn,ml",
          autoDisplay: false
        }, "google_translate_element");
        window.setTimeout(apply, 500);
        window.setTimeout(apply, 1500);
      };

      const script = document.createElement("script");
      script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
      script.async = true;
      document.head.appendChild(script);
    }
  }

  /* ---------- boot ---------- */
  async function init({ active } = {}) {
    lang = await getPref(LANG_KEY) || "en";
    const u = await getPref(USER_KEY);
    cachedUser = u ? JSON.parse(u) : null;
    await loadTranslations();
    renderHeader(active);
    applyTranslations();
    applyGoogleLanguage(lang);
    installPrompt();
    registerSW();
  }

  window.ES = {
    CONFIG, t, setLang, currentLang, applyTranslations,
    loadPlaces, loadTranslations, getPlaces, getPlace,
    getUser, login, loginGuest, logout, requireAuth, renderHeader, init, apiFetch,
    searchPlaces, stars, renderText, monthName, monthShort,
    getReviews, addReview, esc,
    $, $$
  };
})();
