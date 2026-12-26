/* Homepage logic: featured cards, search, footer helpers. */
(function () {
  "use strict";

  function cardHTML(p) {
    return `
      <article class="place-card fade-in">
        <div class="card-media">
          <img src="${p.hero || p.photos[0]}" alt="${ES.esc(p.name)}" loading="lazy"
               onerror="this.onerror=null;this.src='assets/img/placeholder.svg';">
          ${p.featured ? `<span class="badge" data-i18n="places.featuredBadge">Featured</span>` : ""}
          <span class="badge badge--state">${ES.esc(p.state)}</span>
        </div>
        <div class="card-body">
          <h3>${ES.esc(p.name)}</h3>
          <p class="card-state">${ES.esc(p.state)}</p>
          <p class="card-tagline">${ES.esc(p.tagline)}</p>
          <div class="card-chips">
            ${(p.tags || []).slice(0, 3).map((tag) => `<span class="chip chip--tag">${ES.esc(tag)}</span>`).join("")}
          </div>
          <div class="card-actions">
            <span class="chip">${ES.esc(p.bestTime || "")}</span>
            <a class="btn btn-primary" href="place.html?id=${p.id}" data-i18n="places.viewPlace">View place</a>
          </div>
        </div>
      </article>`;
  }

  async function renderFeatured() {
    const grid = document.getElementById("featured-grid");
    const places = await ES.loadPlaces();
    const featured = places.filter((p) => p.featured).slice(0, 6);
    grid.innerHTML = featured.map(cardHTML).join("");

    // quick stats under the search bar
    const meta = document.getElementById("search-meta");
    if (meta) {
      const states = new Set(places.map((p) => p.state));
      meta.innerHTML = `<strong>${places.length}</strong> places &middot; <strong>${states.size}</strong> states`;
    }
  }

  function initSearch() {
    const form = document.getElementById("home-search");
    const input = document.getElementById("home-search-input");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = input.value.trim();
      window.location.href = "places.html?q=" + encodeURIComponent(q);
    });
  }

  function renderFooter() {
    const statesBox = document.getElementById("footer-states");
    const langsBox = document.getElementById("footer-langs");
    if (!statesBox) return;
    ES.loadPlaces().then((places) => {
      const states = [...new Set(places.map((p) => p.state))].sort();
      statesBox.innerHTML = states.map((s) =>
        `<li><a href="places.html?state=${encodeURIComponent(s)}">${ES.esc(s)}</a></li>`).join("");
    });
    langsBox.innerHTML = [
      ["en", "English"], ["hi", "Hindi"], ["ta", "Tamil"], ["te", "Telugu"],
      ["kn", "Kannada"], ["ml", "Malayalam"]
    ].map(([code, label]) => `<li><a href="#" data-lang="${code}">${label}</a></li>`).join("");
    langsBox.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        ES.setLang(a.getAttribute("data-lang"));
      });
    });
  }

  async function boot() {
    await ES.init({ active: "home" });
    ES.requireAuth();
    renderFooter();
    initSearch();
    renderFeatured();
  }

  boot();
})();
