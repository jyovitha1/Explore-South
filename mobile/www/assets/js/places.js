/* Browse Places: filtering, search, cards. */
(function () {
  "use strict";

  const state = {
    q: new URLSearchParams(location.search).get("q") || "",
    filterState: new URLSearchParams(location.search).get("state") || "all",
    tag: "all",
    allTags: []
  };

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
            ${(p.tags || []).slice(0, 4).map((tag) => `<span class="chip chip--tag">${ES.esc(tag)}</span>`).join("")}
          </div>
          <div class="card-actions">
            <span class="chip">${ES.esc(p.bestTime || "")}</span>
            <a class="btn btn-primary" href="place.html?id=${p.id}" data-i18n="places.viewPlace">View place</a>
          </div>
        </div>
      </article>`;
  }

  function visibleTags(places) {
    const scoped = state.filterState === "all"
      ? places
      : places.filter((p) => p.state === state.filterState);
    return [...new Set(scoped.flatMap((p) => p.tags || []))].sort();
  }

  function renderTags(places) {
    const tags = visibleTags(places);
    state.allTags = tags;
    if (state.tag !== "all" && !tags.includes(state.tag)) state.tag = "all";
    const tagSel = document.getElementById("tag-filter");
    tagSel.innerHTML =
      `<option value="all" data-i18n="places.allTags">All vibes</option>` +
      tags.map((t) => `<option value="${ES.esc(t)}">${ES.esc(t)}</option>`).join("");
    tagSel.value = state.tag;

    const pills = document.getElementById("tag-pills");
    pills.innerHTML = tags.map((tag) =>
      `<button class="tag-pill ${tag === state.tag ? "active" : ""}" data-tag="${ES.esc(tag)}">${ES.esc(tag)}</button>`).join("");
    pills.querySelectorAll(".tag-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tag = btn.getAttribute("data-tag") === state.tag ? "all" : btn.getAttribute("data-tag");
        const sel = document.getElementById("tag-filter");
        sel.value = state.tag;
        pills.querySelectorAll(".tag-pill").forEach((b) => b.classList.toggle("active", b === btn && btn.getAttribute("data-tag") === state.tag));
        render();
      });
    });
  }

  function renderFilters(places) {
    const states = [...new Set(places.map((p) => p.state))].sort();
    const statesSel = document.getElementById("state-filter");
    statesSel.innerHTML =
      `<option value="all" data-i18n="places.allStates">All states</option>` +
      states.map((s) => `<option value="${ES.esc(s)}">${ES.esc(s)}</option>`).join("");
    statesSel.value = state.filterState;
    renderTags(places);
  }

  function render() {
    const grid = document.getElementById("places-grid");
    let list = ES.getPlaces();

    if (state.q) list = list.filter((p) => ES.searchPlaces(state.q).includes(p));
    if (state.filterState !== "all") list = list.filter((p) => p.state === state.filterState);
    if (state.tag !== "all") list = list.filter((p) => (p.tags || []).includes(state.tag));

    const count = document.getElementById("result-count");
    count.textContent = ES.t("places.count", { n: list.length });

    if (!list.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
        <div class="emoji">🔍</div><p data-i18n="places.noResults">No places match your search.</p></div>`;
    } else {
      grid.innerHTML = list.map(cardHTML).join("");
    }
    ES.applyTranslations();
  }

  function initEvents() {
    const search = document.getElementById("place-search");
    search.value = state.q;
    search.addEventListener("input", () => { state.q = search.value.trim(); render(); });

    document.getElementById("state-filter").addEventListener("change", (e) => {
      state.filterState = e.target.value;
      renderTags(ES.getPlaces());
      render();
    });
    document.getElementById("tag-filter").addEventListener("change", (e) => {
      state.tag = e.target.value;
      document.querySelectorAll(".tag-pill").forEach((b) => b.classList.toggle("active", b.getAttribute("data-tag") === state.tag));
      render();
    });
  }

  async function boot() {
    await ES.init({ active: "places" });
    ES.requireAuth();
    const places = await ES.loadPlaces();
    renderFilters(places);
    initEvents();
    render();
    renderFooter();
  }

  function renderFooter() {
    const statesBox = document.getElementById("footer-states");
    const langsBox = document.getElementById("footer-langs");
    if (!statesBox) return;
    const states = [...new Set(ES.getPlaces().map((p) => p.state))].sort();
    statesBox.innerHTML = states.map((s) =>
      `<li><a href="places.html?state=${encodeURIComponent(s)}">${ES.esc(s)}</a></li>`).join("");
    langsBox.innerHTML = [
      ["en", "English"], ["hi", "Hindi"], ["ta", "Tamil"], ["te", "Telugu"],
      ["kn", "Kannada"], ["ml", "Malayalam"]
    ].map(([code, label]) => `<li><a href="#" data-lang="${code}">${label}</a></li>`).join("");
    langsBox.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", (e) => { e.preventDefault(); ES.setLang(a.getAttribute("data-lang")); });
    });
  }

  boot();
})();
