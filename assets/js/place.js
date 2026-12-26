/* Place page template engine.
   Reads ?id= from the URL, pulls that row from /data/places.json and
   renders the entire page (hero, gallery, sections, date widget, map,
   safety, reviews) from the data table - no hardcoding per city. */
(function () {
  "use strict";

  const state = {
    place: null,
    galleryIndex: 0,
    reviewRating: 0,
    date: new Date().toISOString().slice(0, 10)
  };

  const SECTIONS = [
    ["overview", "place.overviewTitle"],
    ["temples", "place.templesTitle"],
    ["food", "place.foodTitle"],
    ["culture", "place.cultureTitle"],
    ["wellness", "place.wellnessTitle"],
    ["markets", "place.marketsTitle"],
    ["events", "place.eventsTitle"],
    ["hotels", "place.hotelsTitle"],
    ["travel", "place.travelTitle"],
    ["services", "place.servicesTitle"],
    ["safety", "place.safetyTitle"],
    ["map", "place.mapTitle"],
    ["reviews", "place.reviewsTitle"]
  ];

  function crowdLabel(level) {
    const map = {
      low: "place.widget.crowdLow",
      medium: "place.widget.crowdMedium",
      high: "place.widget.crowdHigh",
      "very high": "place.widget.crowdVeryHigh"
    };
    return ES.t(map[level] || "place.widget.crowdMedium");
  }

  function crowdPct(level) {
    return { low: 20, medium: 45, high: 70, "very high": 100 }[level] || 45;
  }

  function section(id, titleKey, body) {
    return `
      <section class="content-section section ${id === "reviews" ? "section--tint" : ""}" id="sec-${id}">
        <div class="container">
          <div class="ornament-head">
            <h2 data-i18n="${titleKey}"></h2>
            <span class="line"></span>
          </div>
          ${body}
        </div>
      </section>`;
  }

  /* ---------- hero ---------- */
  function heroHTML(p) {
    const tags = (p.tags || []).map((tag) => `<span class="chip">${ES.esc(tag)}</span>`).join("");
    return `
      <section class="place-hero">
        <img src="${p.hero || p.photos[0]}" alt="${ES.esc(p.name)}"
             onerror="this.onerror=null;this.src='assets/img/placeholder.svg';">
        <div class="hero-overlay">
          <div class="container hero-content">
            <a class="back-link" href="places.html">&#8592; <span data-i18n="place.back">All places</span></a>
            <h1>${ES.esc(p.name)}</h1>
            ${p.localName ? `<span class="local-name">${ES.esc(p.localName)}</span>` : ""}
            <p style="color:#f5ead2;max-width:720px;margin-top:8px;">${ES.esc(p.tagline)}</p>
            <div class="hero-meta">
              <span class="chip">${ES.t("place.stateLabel")}: ${ES.esc(p.state)}</span>
              <span class="chip">${ES.t("place.bestTime")}: ${ES.esc(p.bestTime || "")}</span>
              ${tags}
            </div>
          </div>
        </div>
      </section>`;
  }

  /* ---------- tabs ---------- */
  function tabsHTML(p) {
    const links = SECTIONS.filter(([id]) => sectionVisible(p, id))
      .map(([id]) => `<a href="#sec-${id}" data-i18n="${SECTIONS.find((s) => s[0] === id)[1]}">${id}</a>`)
      .join("");
    return `<nav class="place-tabs" aria-label="Sections"><div class="container">${links}</div></nav>`;
  }

  function sectionVisible(p, id) {
    switch (id) {
      case "overview": return true;
      case "events": return p.events && p.events.length;
      case "services": return !!(p.services && p.services.rentals && p.services.rentals.length);
      case "safety": return true;
      case "map": return !!(p.coords && p.coords.query);
      case "reviews": return true;
      default: return !!p[id];
    }
  }

  /* ---------- gallery + lightbox ---------- */
  function galleryHTML(p) {
    return `
      <div class="gallery" id="gallery">
        ${p.photos.map((src, i) => `
          <figure data-idx="${i}">
            <img src="${src}" alt="${ES.esc(p.name)} photo ${i + 1}" loading="lazy"
                 onerror="this.onerror=null;this.src='assets/img/placeholder.svg';">
          </figure>`).join("")}
      </div>`;
  }

  function initLightbox(p) {
    const lb = document.getElementById("lightbox");
    const img = document.getElementById("lb-img");
    const photos = p.photos;
    const show = () => {
      img.src = photos[state.galleryIndex];
      img.onerror = () => { img.src = "assets/img/placeholder.svg"; };
    };
    const open = (i) => { state.galleryIndex = i; show(); lb.classList.add("open"); };
    const close = () => lb.classList.remove("open");

    document.getElementById("gallery").querySelectorAll("figure").forEach((f) => {
      f.addEventListener("click", () => open(Number(f.getAttribute("data-idx"))));
    });
    document.getElementById("lb-close").addEventListener("click", close);
    document.getElementById("lb-prev").addEventListener("click", () => {
      state.galleryIndex = (state.galleryIndex - 1 + photos.length) % photos.length; show();
    });
    document.getElementById("lb-next").addEventListener("click", () => {
      state.galleryIndex = (state.galleryIndex + 1) % photos.length; show();
    });
    lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
    document.addEventListener("keydown", (e) => {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") { state.galleryIndex = (state.galleryIndex - 1 + photos.length) % photos.length; show(); }
      if (e.key === "ArrowRight") { state.galleryIndex = (state.galleryIndex + 1) % photos.length; show(); }
    });
  }

  /* ---------- visit date widget ---------- */
  function hashStr(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) >>> 0; }
    return h;
  }

  function sampleForecast(p, dateStr) {
    const d = new Date(dateStr + "T00:00:00");
    const month = d.getMonth() + 1;
    const clim = p.climate.find((c) => c.m === month) || { h: 30, l: 20, rain: 50, note: "" };
    const seed = hashStr(p.id + dateStr);
    const vary = (seed % 5) - 2;
    const high = clim.h + vary;
    const low = clim.l + ((seed >> 3) % 3) - 1;
    const cond = clim.rain > 150 ? "Heavy rain" : clim.rain > 60 ? "Showers" : clim.rain > 15 ? "Partly cloudy" : "Sunny";
    const rainChance = Math.min(90, Math.max(5, Math.round(clim.rain / 5)));
    return { high, low, condition: cond, rainChance, wind: 8 + (seed % 16) };
  }

  async function liveForecast(p) {
    try {
      const d = await ES.apiFetch(`/api/weather?lat=${p.coords.lat}&lng=${p.coords.lng}`);
      if (!d || !d.live) return null;
      return { high: d.high, low: d.low, condition: d.condition, rainChance: d.rainChance, wind: d.wind, live: true };
    } catch (e) { return null; }
  }

  function festivalsAround(p, month) {
    return (p.events || []).filter((ev) => ev.monthNum === month || ev.monthNum === 0);
  }

  async function renderWidget() {
    const p = state.place;
    const host = document.getElementById("visit-widget");
    if (!host) return;

    const d = new Date(state.date + "T00:00:00");
    const month = d.getMonth() + 1;
    const clim = p.climate.find((c) => c.m === month) || { h: 30, l: 20, rain: 50, crowd: "medium", note: "" };
    const fc = sampleForecast(p, state.date);
    const fests = festivalsAround(p, month);
    const crowd = clim.crowd || "medium";

    const forecast = await liveForecast(p);
    const display = forecast || fc;

    const festHTML = fests.length
      ? fests.map((f) => `<span class="fest-chip">&#10022; ${ES.esc(f.what)} ${f.month ? "(" + ES.esc(f.month) + ")" : ""} - ${ES.esc(f.note || "")}</span>`).join("")
      : `<p style="color:#cfe0d6;font-size:.9rem;" data-i18n="place.widget.festivalNone">No major festival around this date - expect lighter crowds.</p>`;

    const weatherCard = `
      <div class="widget-card">
        <h3 data-i18n="place.widget.forecast">Weather forecast</h3>
        <div class="weather-main">
          <span class="big temp">${Math.round(display.high)}&#176;</span>
          <div>
            <div class="cond">${ES.esc(display.condition)}</div>
            <div style="font-size:.8rem;color:#cfe0d6;">${forecast ? "live" : "seasonal sample"}</div>
          </div>
        </div>
        <div class="stat-row"><span data-i18n="place.widget.hi">High</span><span>${Math.round(display.high)}&#176;C</span></div>
        <div class="stat-row"><span data-i18n="place.widget.lo">Low</span><span>${Math.round(display.low)}&#176;C</span></div>
        <div class="stat-row"><span data-i18n="place.widget.rain">Rain chance</span><span>${display.rainChance}%</span></div>
        <div class="stat-row"><span data-i18n="place.widget.wind">Wind</span><span>${display.wind} km/h</span></div>
      </div>`;

    const seasonalCard = `
      <div class="widget-card">
        <h3 data-i18n="place.widget.seasonal">Seasonal outlook</h3>
        <div class="stat-row"><span data-i18n="place.widget.avgHi">Avg high</span><span>${clim.h}&#176;C</span></div>
        <div class="stat-row"><span data-i18n="place.widget.avgLo">Avg low</span><span>${clim.l}&#176;C</span></div>
        <div class="stat-row"><span data-i18n="place.widget.monthRain">Monthly rain</span><span>${clim.rain} mm</span></div>
        <p style="font-size:.88rem;color:#cfe0d6;margin-top:10px;">${ES.esc(clim.note || "")}</p>
        <p style="font-size:.84rem;margin-top:8px;"><strong style="color:var(--gold-light);">${ES.t("place.bestTime")}:</strong> ${ES.esc(p.bestTime || "")}</p>
      </div>`;

    const crowdCard = `
      <div class="widget-card">
        <h3 data-i18n="place.widget.crowd">Crowds & traffic</h3>
        <p class="crowd-level">${crowdLabel(crowd)} ${p.featured ? "&#9733;" : ""}</p>
        <div class="crowd-meter">
          <div class="bar"><i style="width:${crowdPct(crowd)}%;"></i></div>
        </div>
        <p style="font-size:.85rem;color:#cfe0d6;margin-top:8px;"><strong style="color:var(--gold-light);">${ES.t("place.widget.crowdTip")}:</strong> ${ES.t("place.widget.crowdTipText")}</p>
        <h3 style="margin-top:14px;color:var(--gold-light);font-size:.78rem;letter-spacing:.1em;text-transform:uppercase;" data-i18n="place.widget.festival">Festivals around this date</h3>
        <div style="margin-top:8px;">${festHTML}</div>
        <a class="btn btn-gold" style="margin-top:14px;font-size:.82rem;padding:8px 14px;"
           href="https://www.google.com/maps?q=${encodeURIComponent(p.coords.query)}&layer=t" target="_blank" rel="noopener">
           ${ES.t("place.widget.liveTraffic")} &#8599;
        </a>
      </div>`;

    host.innerHTML = `
      <h2 data-i18n="place.visitTitle">Pick your visit date</h2>
      <p class="widget-sub" data-i18n="place.visitSubtitle">Short-term forecast, seasonal outlook and crowd patterns for your chosen date.</p>
      <div class="widget-row" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));">
        <div class="widget-card">
          <h3 data-i18n="place.widget.date">Visit date</h3>
          <div class="date-picker">
            <div>
              <label for="visit-date" data-i18n="place.widget.date">Visit date</label>
              <input type="date" id="visit-date" value="${state.date}" />
            </div>
            <button type="button" class="btn btn-gold" id="visit-today" data-i18n="place.widget.today">Today</button>
          </div>
        </div>
      </div>
      <div class="widget-row">
        ${weatherCard}
        ${seasonalCard}
        ${crowdCard}
      </div>
      <p class="widget-note" data-i18n="place.widget.weatherNote"></p>`;

    const input = document.getElementById("visit-date");
    input.addEventListener("change", () => { state.date = input.value || state.date; renderWidget(); });
    document.getElementById("visit-today").addEventListener("click", () => {
      state.date = new Date().toISOString().slice(0, 10); renderWidget();
    });
    ES.applyTranslations();
  }

  /* ---------- sections ---------- */
  function overviewHTML(p) {
    return `
      <p class="lead" style="margin-bottom:26px;">${ES.esc(p.overview)}</p>
      <h3 style="font-size:1.15rem;margin:26px 0 14px;" data-i18n="place.galleryTitle">Photo gallery</h3>
      ${galleryHTML(p)}
      <div class="visit-widget" id="visit-widget" style="margin-top:34px;">
        <h2 data-i18n="place.visitTitle">Pick your visit date</h2>
        <p class="widget-sub" data-i18n="place.visitSubtitle">Short-term forecast, seasonal outlook and crowd patterns for your chosen date.</p>
      </div>`;
  }

  function eventsHTML(p) {
    const rows = (p.events || []).map((ev) => `
      <tr>
        <td data-label="When"><strong>${ES.esc(ev.month || "All")}</strong></td>
        <td data-label="Event">${ES.esc(ev.what)}</td>
        <td data-label="What to expect">${ES.esc(ev.note || "")}</td>
        <td data-label="Crowd">${crowdLabel(ev.crowd)}</td>
      </tr>`).join("");
    return `<div class="table-wrap">
      <table class="food-table">
        <thead>
          <tr>
            <th><span data-i18n="place.colWhen">When</span></th>
            <th><span data-i18n="place.colEvent">Event</span></th>
            <th><span data-i18n="place.colExpect">What to expect</span></th>
            <th><span data-i18n="place.colCrowd">Crowd</span></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }

  function safetyHTML(p) {
    return `
      <div class="safety-grid">
        <div class="panel">
          <h3 data-i18n="place.safetyLabel">Safety tips</h3>
          <ul class="safety-list">
            ${(p.safety || []).map((tip) => `<li>${ES.esc(tip)}</li>`).join("")}
          </ul>
        </div>
        <div class="panel">
          <h3 data-i18n="place.emergencyTitle">Emergency contacts</h3>
          <table class="emergency-table">
            <thead><tr><th>Service</th><th></th></tr></thead>
            <tbody>
              ${(p.emergency || []).map((c) => `
                <tr>
                  <td>
                    <div>${ES.esc(c.name)}</div>
                    <div class="note">${ES.esc(c.note || "")}</div>
                  </td>
                  <td class="phone">${ES.esc(c.phone)}</td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function mapHTML(p) {
    const q = encodeURIComponent(p.coords.query);
    const src = (ES.CONFIG.maps && ES.CONFIG.maps.embedTemplate || "https://www.google.com/maps?q={query}&z=13&output=embed").replace("{query}", q);
    return `
      <div class="map-wrap">
        <iframe class="map-frame" src="${src}" title="${ES.esc(p.coords.label || p.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
        <a class="btn btn-primary" target="_blank" rel="noopener"
           href="https://www.google.com/maps/dir/?api=1&destination=${q}" data-i18n="place.mapDirections">Get directions</a>
      </div>`;
  }

  function reviewsHTML(p) {
    return `
      <p style="color:var(--ink-soft);margin-bottom:6px;" data-i18n="place.reviewsSubtitle">Share your experience with fellow travellers</p>
      <p class="result-count" id="review-count">${ES.t("place.reviewsCount", { n: "&hellip;" })}</p>
      <div class="review-list" id="review-list">
        <div class="skeleton" style="height:110px;"></div>
      </div>
      <form class="review-form" id="review-form">
        <h3 style="margin-bottom:14px;" data-i18n="place.reviewsTitle">Traveller reviews</h3>
        <div class="form-grid">
          <div>
            <label for="review-name" data-i18n="place.reviewsName">Your name</label>
            <input type="text" id="review-name" autocomplete="name" />
          </div>
          <div>
            <label data-i18n="place.reviewsRating">Your rating</label>
            <div class="star-input" id="star-input" aria-label="Rating">
              ${[1, 2, 3, 4, 5].map((n) => `<span data-val="${n}">&#9733;</span>`).join("")}
            </div>
          </div>
        </div>
        <div style="margin-top:14px;">
          <label for="review-comment" data-i18n="place.reviewsComment">Write a short review...</label>
          <textarea id="review-comment" placeholder="" data-i18n-placeholder="place.reviewsComment"></textarea>
        </div>
        <button type="submit" class="btn btn-primary mt-2" data-i18n="place.reviewsSubmit">Post review</button>
        <p class="form-success" id="form-success" data-i18n="place.reviewsThanks">Thank you! Your review has been added.</p>
      </form>`;
  }

  function reviewCard(r) {
    return `
      <div class="review-card">
        <div class="review-head">
          <span class="avatar">${ES.esc((r.name || "G").trim().charAt(0).toUpperCase())}</span>
          <div>
            <div class="review-name">${ES.esc(r.name || "Guest")}</div>
            <div class="review-date">${ES.esc(r.date || "")}</div>
          </div>
        </div>
        ${ES.stars(r.rating)}
        <p style="margin-top:8px;">${ES.esc(r.text)}</p>
      </div>`;
  }

  function initReviews(p) {
    const form = document.getElementById("review-form");
    if (!form) return;

    populateReviews(p);

    const starsBox = document.getElementById("star-input");
    starsBox.querySelectorAll("span").forEach((s) => {
      s.addEventListener("mouseenter", () => paintStars(Number(s.getAttribute("data-val"))));
      s.addEventListener("click", () => { state.reviewRating = Number(s.getAttribute("data-val")); paintStars(state.reviewRating); });
    });
    starsBox.addEventListener("mouseleave", () => paintStars(state.reviewRating));

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = document.getElementById("review-name").value.trim() || "Guest";
      const text = document.getElementById("review-comment").value.trim();
      if (!text || state.reviewRating < 1) return;
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        await ES.addReview(p.id, { name, rating: state.reviewRating, text });
        document.getElementById("form-success").classList.add("show");
        form.reset();
        state.reviewRating = 0;
        paintStars(0);
        await populateReviews(p);
        ES.applyTranslations();
      } finally {
        btn.disabled = false;
      }
    });
  }

  async function populateReviews(p) {
    const reviews = await ES.getReviews(p.id);
    const count = document.getElementById("review-count");
    const list = document.getElementById("review-list");
    if (!count || !list) return;
    count.textContent = ES.t("place.reviewsCount", { n: reviews.length });
    list.innerHTML = reviews.length
      ? reviews.map(reviewCard).join("")
      : `<p class="empty-state" style="padding:20px;" data-i18n="place.reviewsNoReviews">No reviews yet. Be the first!</p>`;
  }

  function paintStars(n) {
    document.querySelectorAll("#star-input span").forEach((s) => {
      s.classList.toggle("on", Number(s.getAttribute("data-val")) <= n);
    });
  }

  /* ---------- stay, food, reach ---------- */
  const STAY_TIERS = [
    ["hostels", "place.stayTierHostels", "&#128716;"],
    ["budget", "place.stayTierBudget", "&#128181;"],
    ["midrange", "place.stayTierMidrange", "&#127968;"],
    ["premium", "place.stayTierPremium", "&#11088;"],
    ["airbnb", "place.stayTierAirbnb", "&#127969;"]
  ];

  function stayHTML(p) {
    const rows = (p.stay || []).map((s) => {
      const meta = STAY_TIERS.find((t) => t[0] === s.tier);
      return `
        <tr>
          <td data-label="Category"><span class="tier-icon">${meta ? meta[2] : "&#127968;"}</span> <span data-i18n="${meta ? meta[1] : "place.stayTierAirbnb"}">${meta ? meta[1] : ""}</span></td>
          <td data-label="Price">${ES.esc(s.price || "")}</td>
          <td data-label="Options">${ES.esc(s.options || "")}</td>
          <td data-label="Tip">${ES.esc(s.tip || "")}</td>
        </tr>`;
    }).join("");
    return `
      <div class="prose">${ES.renderText(p.hotels)}</div>
      <h3 class="sub-title"><span data-i18n="place.stayTitle">Where to stay - every budget</span></h3>
      <div class="table-wrap">
        <table class="food-table">
          <thead>
            <tr>
              <th><span data-i18n="place.colCategory">Category</span></th>
              <th><span data-i18n="place.colPrice">Price / night</span></th>
              <th><span data-i18n="place.colOptions">What you get</span></th>
              <th><span data-i18n="place.colTip">Traveller tip</span></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }

  function templeTable(p) {
    const rows = (p.templeSpots || []).map((t) => `
      <tr>
        <td data-label="Landmark">${ES.esc(t.name || "")}</td>
        <td data-label="Type">${ES.esc(t.type || "")}</td>
        <td data-label="Why it matters">${ES.esc(t.note || "")}</td>
      </tr>`).join("");
    return tableBlock("place.colName", "Name", "place.colType", "Type", "place.colNote", "Why it matters", rows);
  }

  function cultureTable(p) {
    const rows = (p.cultureSpots || []).map((c) => `
      <tr>
        <td data-label="Name">${ES.esc(c.name || "")}</td>
        <td data-label="About">${ES.esc(c.note || "")}</td>
      </tr>`).join("");
    return tableBlock("place.colName", "Name", "place.colAbout", "About", null, "", rows, true);
  }

  function marketTable(p) {
    const rows = (p.marketSpots || []).map((m) => `
      <tr>
        <td data-label="Place">${ES.esc(m.name || "")}</td>
        <td data-label="What to buy">${ES.esc(m.note || "")}</td>
      </tr>`).join("");
    return tableBlock("place.colPlace", "Place", "place.colBuy", "What to buy", null, "", rows, true);
  }

  function tableBlock(h1k, h1, h2k, h2, h3k, h3, rows, twoCol) {
    const head = twoCol
      ? `<th><span data-i18n="${h1k}">${h1}</span></th><th><span data-i18n="${h2k}">${h2}</span></th>`
      : `<th><span data-i18n="${h1k}">${h1}</span></th><th><span data-i18n="${h2k}">${h2}</span></th><th><span data-i18n="${h3k}">${h3}</span></th>`;
    return `<div class="table-wrap"><table class="food-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function foodHTML(p) {
    const rows = (p.foodSpots || []).map((f) => `
      <tr>
        <td data-label="Dish">${ES.esc(f.dish || "")}</td>
        <td data-label="Where to find it">${ES.esc(f.where || "")}</td>
        <td data-label="Price">${ES.esc(f.price || "")}</td>
      </tr>`).join("");
    return `
      <div class="prose">${ES.renderText(p.food)}</div>
      <h3 class="sub-title"><span data-i18n="place.foodSpotsTitle">Regional dishes & where to find them</span></h3>
      <div class="table-wrap">
        <table class="food-table">
          <thead>
            <tr>
              <th><span data-i18n="place.foodDish">Dish</span></th>
              <th><span data-i18n="place.foodWhere">Where to find it</span></th>
              <th><span data-i18n="place.foodPrice">Price</span></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
  }

  const REACH_KEYS = [
    ["air", "place.reachAir"],
    ["rail", "place.reachRail"],
    ["bus", "place.reachBus"],
    ["road", "place.reachRoad"],
    ["local", "place.reachLocal"]
  ];

  function travelHTML(p) {
    const cards = REACH_KEYS.map(([k, key]) => `
      <div class="reach-card">
        <h4><span data-i18n="${key}">${key}</span></h4>
        <p>${ES.renderText((p.reach && p.reach[k]) || "")}</p>
      </div>`).join("");
    return `
      <h3 class="sub-title"><span data-i18n="place.reachTitle">How to reach</span></h3>
      <div class="reach-grid">${cards}</div>
      <div class="prose" style="margin-top:24px;">${ES.renderText(p.travel)}</div>`;
  }

  function servicesHTML(p) {
    const s = p.services || {};
    const rentals = (s.rentals || []).map((r) => `
      <div class="rental-row">
        <span class="rental-type">${ES.esc(r.type || "")}</span>
        <span class="rental-provider">${ES.esc(r.provider || "")}</span>
        <span class="rental-price">${ES.esc(r.price || "")}</span>
        ${r.note ? `<span class="rental-note">${ES.esc(r.note)}</span>` : ""}
      </div>`).join("");
    const pins = (s.mapData || []).length;
    const present = new Set((s.mapData || []).map((m) => m.type));
    const HOLY_RE = /Temple|Temples|Pilgrimage|Spiritual|Buddhist|Sacred/i;
    const isHoly = (p.tags || []).some((t) => HOLY_RE.test(t)) && !(p.tags || []).some((t) => t === "City" || t === "Palaces");
    const groupsHtml = SMAP_GROUPS.map(([g, gkey]) => {
      const types = SMAP_TYPES.filter((t) => t[3] === g && present.has(t[0]) && !(isHoly && t[0] === "bar"));
      if (!types.length) return "";
      return `
        <span class="smap-group" data-i18n="${gkey}">${gkey}</span>
        ${types.map(([t, key, color]) => `
          <button type="button" class="smap-fbtn" data-fm="${t}" data-i18n="${key}" style="--ac:${color}">${key}</button>`).join("")}`;
    }).join("");
    const mapBlock = pins ? `
      <h3 class="sub-title"><span data-i18n="place.servicesMapTitle">Locations on map</span></h3>
      <div class="smap-filters" id="smap-filters">
        ${groupsHtml}
      </div>
      <div class="smap-wrap">
        <div id="services-map" class="smap"></div>
      </div>` : "";
    return `
      <h3 class="sub-title"><span data-i18n="place.rentalsTitle">Rental vehicles</span></h3>
      <div class="rental-list">${rentals}</div>
      ${mapBlock}`;
  }

  const SMAP_TYPES = [
    ["rental", "place.reachRental", "#b5622b", "g1"],
    ["hotel", "place.reachHotel", "#2f7ea6", "g1"],
    ["fuel", "place.reachFuel", "#5b7a3a", "g1"],
    ["atm", "place.reachAtm", "#c99700", "g1"],
    ["hospital", "place.reachHospital", "#c93a2e", "g1"],
    ["restaurant", "place.reachRestaurant", "#e08d2e", "g2"],
    ["bar", "place.reachBar", "#c245a0", "g2"],
    ["nightlife", "place.reachNightlife", "#8f3fa0", "g2"],
    ["mall", "place.reachMall", "#7a4a8a", "g3"],
    ["palace", "place.reachPalace", "#78306f", "g3"],
    ["fort", "place.reachFort", "#6b5447", "g3"],
    ["temple", "place.reachTemple", "#c0543a", "g3"],
    ["sculpture", "place.reachSculpture", "#8a6a2f", "g3"],
    ["nature", "place.reachNature", "#3f8f5f", "g4"],
    ["sunset", "place.reachSunset", "#e08d3e", "g4"],
    ["trekking", "place.reachTrekking", "#4f7a3a", "g4"],
    ["wildlife", "place.reachWildlife", "#2f6a3a", "g4"],
    ["adventure", "place.reachAdventure", "#c96a1f", "g4"],
    ["port", "place.reachPort", "#1f6ca0", "g4"],
    ["ayurveda", "place.reachAyurveda", "#3a7a5a", "g5"],
    ["wellness", "place.reachWellness", "#5a9a7a", "g5"]
  ];
  const SMAP_GROUPS = [
    ["g1", "place.groupEssentials"],
    ["g2", "place.groupFood"],
    ["g3", "place.groupAttractions"],
    ["g4", "place.groupOutdoors"],
    ["g5", "place.groupWellness"]
  ];
  const SMAP_COLOR = Object.fromEntries(SMAP_TYPES.map(([t, , c]) => [t, c]));
  function initServicesMap(p) {
    const host = document.getElementById("services-map");
    if (!host || typeof L === "undefined" || !(p.services && p.services.mapData && p.services.mapData.length)) return;
    const pins = p.services.mapData.filter((m) => Number.isFinite(m.lat) && Number.isFinite(m.lng));
    if (!pins.length) return;

    const map = L.map(host, { scrollWheelZoom: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18
    }).addTo(map);

    const groups = {};
    pins.forEach((m) => {
      const cls = "smap-pin smap-" + (SMAP_COLOR[m.type] ? m.type : "rental");
      const icon = L.divIcon({ className: cls, html: "", iconSize: [24, 24], iconAnchor: [12, 12] });
      const marker = L.marker([m.lat, m.lng], { icon })
        .bindPopup(`
          <b>${ES.esc(m.label || m.type)}</b><br/>
          <small>${ES.esc(m.address || "")}${m.approx ? " (approx)" : ""}</small><br/>
          <a href="https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}" target="_blank" rel="noopener"
             class="smap-open">${ES.t("place.openInMaps")} &#8599;</a>`);
      marker.on("click", () => {
        window.open("https://www.google.com/maps/dir/?api=1&destination=" + m.lat + "," + m.lng, "_blank", "noopener");
        marker.openPopup();
      });
      groups[m.type] = groups[m.type] || L.layerGroup();
      groups[m.type].addLayer(marker);
    });
    Object.keys(groups).forEach((k) => groups[k].addTo(map));
    map.fitBounds(L.latLngBounds(pins.map((m) => [m.lat, m.lng])), { padding: [30, 30] });

    const fbox = document.getElementById("smap-filters");
    if (fbox) {
      fbox.querySelectorAll(".smap-fbtn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const t = btn.getAttribute("data-fm");
          const focus = btn.classList.contains("active") ? null : t;
          fbox.querySelectorAll(".smap-fbtn").forEach((b) => b.classList.toggle("active", !focus || b.getAttribute("data-fm") === focus));
          Object.keys(groups).forEach((k) => {
            const show = !focus || k === focus;
            if (show && !map.hasLayer(groups[k])) map.addLayer(groups[k]);
            else if (!show && map.hasLayer(groups[k])) map.removeLayer(groups[k]);
          });
          const visible = pins.filter((m) => !focus || m.type === focus);
          if (visible.length) map.fitBounds(L.latLngBounds(visible.map((m) => [m.lat, m.lng])), { padding: [30, 30] });
          ES.applyTranslations();
        });
      });
    }

    setTimeout(() => map.invalidateSize(), 300);
  }

  /* ---------- build ---------- */
  function buildPage(p) {
    const main = document.getElementById("place-content");
    const body = [];

    body.push(heroHTML(p));
    body.push(tabsHTML(p));

    const content = [];
    content.push(section("overview", "place.overviewTitle", overviewHTML(p)));
    SECTIONS.slice(1).forEach(([id]) => {
      if (!sectionVisible(p, id)) return;
      let html = "";
      if (id === "events") html = eventsHTML(p);
      else if (id === "safety") html = safetyHTML(p);
      else if (id === "map") html = mapHTML(p);
      else if (id === "reviews") html = reviewsHTML(p);
      else if (id === "food") html = foodHTML(p);
      else if (id === "hotels") html = stayHTML(p);
      else if (id === "travel") html = travelHTML(p);
      else if (id === "services") html = servicesHTML(p);
      else if (id === "temples") html = `<div class="prose">${ES.renderText(p.temples)}</div>${templeTable(p)}`;
      else if (id === "culture") html = `<div class="prose">${ES.renderText(p.culture)}</div>${cultureTable(p)}`;
      else if (id === "markets") html = `<div class="prose">${ES.renderText(p.markets)}</div>${marketTable(p)}`;
      else html = `<div class="prose">${ES.renderText(p[id])}</div>`;
      content.push(section(id, SECTIONS.find((s) => s[0] === id)[1], html));
    });

    main.innerHTML = body.join("") + content.join("");
    document.title = p.name + " - Explore South";
    ES.applyTranslations();

    initLightbox(p);
    initReviews(p);
    renderWidget();
    initServicesMap(p);
  }

  function renderFooter() {
    const statesBox = document.getElementById("footer-states");
    const langsBox = document.getElementById("footer-langs");
    if (!statesBox) return;
    statesBox.innerHTML = [...new Set(ES.getPlaces().map((p) => p.state))].sort()
      .map((s) => `<li><a href="places.html?state=${encodeURIComponent(s)}">${ES.esc(s)}</a></li>`).join("");
    langsBox.innerHTML = [
      ["en", "English"], ["hi", "Hindi"], ["ta", "Tamil"], ["te", "Telugu"],
      ["kn", "Kannada"], ["ml", "Malayalam"]
    ].map(([code, label]) => `<li><a href="#" data-lang="${code}">${label}</a></li>`).join("");
    langsBox.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", (e) => { e.preventDefault(); ES.setLang(a.getAttribute("data-lang")); });
    });
  }

  async function boot() {
    await ES.init({ active: "places" });
    ES.requireAuth();
    await ES.loadPlaces();

    const id = new URLSearchParams(location.search).get("id");
    const p = ES.getPlace(id);
    const main = document.getElementById("place-content");

    if (!p) {
      main.innerHTML = `<div class="container" style="padding:100px 0;">
        <div class="empty-state"><div class="emoji">🗺️</div>
        <p>Place not found. <a href="places.html">Browse all places</a></p></div></div>`;
      return;
    }

    state.place = p;
    buildPage(p);
    renderFooter();
  }

  boot();
})();
