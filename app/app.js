/* HailScope Main Application Controller — 60fps Fluid Dark Radar UX (iOS Capacitor + PRO Web). */
window.HSApp = (() => {
  "use strict";

  const BUNDLE = window.HAIL_BUNDLE || { meta: {}, states: [], cities: [], storms: [] };
  const LS_PRO = "hs_pro_active_v1";
  const LS_AD_UNLOCK = "hs_ad_unlock_until_v1";
  const LS_SCANS = "hs_free_scans_v1";
  const LS_SAVED = "hs_saved_addrs_v1";
  const FREE_DEEP_SCANS = 2;

  let map = null;
  let darkLayer = null, satLayer = null, radarLayer = null;
  let outlookGroup = null, cityGroup = null, swathGroup = null, pinMarker = null;
  let currentAudit = null;
  let currentRadius = 10;
  let selectedPlan = "yearly";
  let lastCanvass = null;
  let activeStormDate = "";

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function isPro() {
    try {
      if (localStorage.getItem(LS_PRO) === "1") return true;
      if (Number(localStorage.getItem(LS_AD_UNLOCK) || 0) > Date.now()) return true;
    } catch {}
    return false;
  }

  function showToast(msg, ms = 2600) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), ms);
  }

  function hailColor(mag) {
    if (mag >= 2.75) return "#E82A78";
    if (mag >= 2.0) return "#FF7A2F";
    if (mag >= 1.5) return "#FFC43D";
    return "#38BDF8";
  }

  function updateProUI() {
    const pro = isPro();
    const hBtn = $("btn-header-pro");
    if (hBtn) {
      hBtn.textContent = pro ? "★ PRO ACTIVE" : "★ Go Pro";
      hBtn.classList.toggle("is-pro", pro);
    }
    const t = $("acct-status-title");
    const s = $("acct-status-sub");
    const u = $("btn-acct-upgrade");
    if (t && s && u) {
      if (pro) {
        t.textContent = "HailScope Pro Active";
        s.textContent = "Unlimited US address 10-year hail audits, Official NOAA Insurance Cards & Roofer Canvassing CSV unlocked.";
        u.textContent = "Manage Pro Plan";
      } else {
        t.textContent = "Free Tier Active";
        s.textContent = "Includes live US radar, 120 city profiles, live NWS alerts, and 2 free deep address X-Rays.";
        u.textContent = "Unlock HailScope Pro";
      }
    }
  }

  function onProUnlocked(src) {
    updateProUI();
    closePaywall();
    showToast(src === "ad" ? "Pro unlocked for 15 minutes!" : "Welcome to HailScope Pro!");
  }

  function applyStorePrices(prices) {
    if (!prices) return;
    if (prices.yearly) {
      const el = document.querySelector('[data-price-key="yearly"]');
      if (el) el.innerHTML = `${esc(prices.yearly)}<small>/yr</small>`;
    }
    if (prices.monthly) {
      const el = document.querySelector('[data-price-key="monthly"]');
      if (el) el.innerHTML = `${esc(prices.monthly)}<small>/mo</small>`;
    }
    if (prices.contractor) {
      const el = document.querySelector('[data-price-key="contractor"]');
      if (el) el.innerHTML = `${esc(prices.contractor)}<small>/yr</small>`;
    }
  }

  // ==================== NAVIGATION ====================
  function switchTab(name) {
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    if (name === "map" && map) {
      setTimeout(() => map.invalidateSize(), 60);
    }
    if (name === "pro" && !lastCanvass) {
      loadProState($("pro-state-sel").value || "TX");
    }
    if (name === "alerts") {
      renderSavedAddresses();
    }
  }

  // ==================== TAB 1: LIVE RADAR & SWATH MAP ====================
  function initMap() {
    map = L.map("hail-map", {
      center: [36.2, -97.6],
      zoom: 5,
      zoomControl: false,
      preferCanvas: true,
    });

    darkLayer = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      subdomains: "abcd",
      maxZoom: 19,
      attribution: "&copy; OSM &copy; CARTO · NOAA SPC/NWS",
    }).addTo(map);

    satLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "Esri World Imagery · NOAA SPC",
    });

    radarLayer = L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png", {
      opacity: 0.62,
      maxZoom: 14,
      attribution: "NOAA/IEM NEXRAD",
    }).addTo(map);

    outlookGroup = L.layerGroup().addTo(map);
    cityGroup = L.layerGroup().addTo(map);
    swathGroup = L.layerGroup().addTo(map);

    renderCityHotspots();
    renderStormChips();

    // Tap anywhere on map -> instant coordinate scan button in popup
    map.on("click", (ev) => {
      const lat = ev.latlng.lat.toFixed(4), lon = ev.latlng.lng.toFixed(4);
      L.popup({ closeButton: true })
        .setLatLng(ev.latlng)
        .setContent(
          `<div style="font-family:-apple-system,sans-serif;min-width:170px">` +
          `<div style="font-weight:800;font-size:13px;margin-bottom:4px">Exact Spot (${lat}, ${lon})</div>` +
          `<button onclick="window.HSApp.scanCoords(${lat},${lon})" style="background:#E82A78;color:#fff;border:0;border-radius:8px;padding:7px 11px;font-weight:800;font-size:12px;cursor:pointer;width:100%">Run 10-Yr Roof Hail X-Ray →</button>` +
          `</div>`
        )
        .openOn(map);
    });
  }

  function renderCityHotspots() {
    cityGroup.clearLayers();
    BUNDLE.cities.forEach((c) => {
      const col = hailColor(c.max_in);
      const rad = Math.max(6, Math.min(16, 4 + Math.sqrt(c.hits_10yr) * 0.65));
      const m = L.circleMarker([c.lat, c.lon], {
        radius: rad,
        fillColor: col,
        color: "#080D18",
        weight: 1.5,
        fillOpacity: 0.78,
      });
      m.bindPopup(
        `<div style="font-family:-apple-system,sans-serif;min-width:190px">` +
        `<div style="font-weight:900;font-size:14px">${esc(c.city)}, ${esc(c.st)} (${esc(c.zip)})</div>` +
        `<div style="font-size:12px;margin:4px 0"><strong>${c.hits_10yr}</strong> verified strikes (10 yrs)<br>Peak: <strong style="color:#E82A78">${c.max_in}"</strong> (${esc(c.worst_date)})<br>2025–26 hits: <strong>${c.hits_2025_2026}</strong></div>` +
        `<button onclick="window.HSApp.runAudit('${esc(c.city)}, ${esc(c.st)} ${esc(c.zip)}')" style="background:#E82A78;color:#fff;border:0;border-radius:8px;padding:7px 10px;font-weight:800;font-size:12px;cursor:pointer;width:100%">Open Full Roof X-Ray →</button>` +
        `</div>`
      );
      m.addTo(cityGroup);
    });
  }

  function renderStormChips() {
    const sc = $("map-storm-chips");
    const totalTxt = BUNDLE.meta && BUNDLE.meta.total_events ? `${BUNDLE.meta.total_events.toLocaleString()} verified strikes (2016–2026)` : "97,000+ verified strikes";
    $("map-meta-count").textContent = totalTxt;

    const pills = [
      `<button class="storm-pill active" data-storm="" type="button">All 10-Yr Hotspots</button>`,
      ...BUNDLE.storms.slice(0, 12).map((s) =>
        `<button class="storm-pill" data-storm="${esc(s.date)}" type="button">${esc(s.date)} · ${esc(s.top_state)} <small>${s.max_in}"</small></button>`
      ),
    ];
    sc.innerHTML = pills.join("");
    sc.querySelectorAll(".storm-pill").forEach((btn) => {
      btn.addEventListener("click", () => selectStormOnMap(btn.dataset.storm, btn));
    });
  }

  async function selectStormOnMap(dateStr, btnEl) {
    activeStormDate = dateStr;
    document.querySelectorAll(".storm-pill").forEach((b) => b.classList.toggle("active", b === btnEl));
    swathGroup.clearLayers();
    if (!dateStr) {
      $("map-status-badge").textContent = "LIVE NOAA RADAR";
      map.flyTo([36.2, -97.6], 5, { duration: 0.65 });
      return;
    }
    $("map-status-badge").textContent = `SWATH ${dateStr}`;
    const data = await window.HSApi.fetchSwaths({ date: dateStr, minMag: 1.0 });
    const pts = data.points || [];
    const latlngs = [];
    pts.forEach((p) => {
      latlngs.push([p.lat, p.lon]);
      const col = hailColor(p.mag);
      // Translucent swath halo + crisp core dot
      L.circle([p.lat, p.lon], { radius: 4200, fillColor: col, color: "none", fillOpacity: 0.22 }).addTo(swathGroup);
      L.circleMarker([p.lat, p.lon], { radius: Math.max(4, Math.min(11, p.mag * 3.2)), fillColor: col, color: "#fff", weight: 1, fillOpacity: 0.92 })
        .bindPopup(`<strong>${p.mag}" Hail</strong> (${esc(window.HSApi.hailLabel(p.mag))})<br>${esc(p.date)} · ${esc(p.st)}`)
        .addTo(swathGroup);
    });
    if (latlngs.length) {
      map.fitBounds(L.latLngBounds(latlngs).pad(0.18), { maxZoom: 9 });
      showToast(`${dateStr}: ${pts.length} NOAA strikes (~${(data.est_roofs_exposed || 0).toLocaleString()} roofs exposed)`);
    }
  }

  function wireMapControls() {
    document.querySelectorAll(".layer-chips .chip[data-layer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const layer = btn.dataset.layer;
        const on = !btn.classList.contains("active");
        btn.classList.toggle("active", on);
        if (layer === "radar") { on ? radarLayer.addTo(map) : map.removeLayer(radarLayer); }
        else if (layer === "outlook") { on ? outlookGroup.addTo(map) : map.removeLayer(outlookGroup); }
        else if (layer === "cities") { on ? cityGroup.addTo(map) : map.removeLayer(cityGroup); }
        else if (layer === "sat") {
          if (on) { map.removeLayer(darkLayer); satLayer.addTo(map); satLayer.bringToBack(); }
          else { map.removeLayer(satLayer); darkLayer.addTo(map); darkLayer.bringToBack(); }
        }
      });
    });

    $("map-search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const q = $("map-search-input").value.trim();
      if (q) runAudit(q);
    });

    $("btn-gps").addEventListener("click", () => {
      if (!navigator.geolocation) { showToast("GPS unavailable on this browser"); return; }
      showToast("Locating your street…");
      navigator.geolocation.getCurrentPosition(
        (pos) => scanCoords(pos.coords.latitude, pos.coords.longitude, "My Current Location"),
        () => showToast("Allow Location access or type your ZIP code"),
        { enableHighAccuracy: false, timeout: 8000 }
      );
    });
  }

  // ==================== TAB 2: ADDRESS ROOF & CAR X-RAY ====================
  function renderPresets() {
    const picks = [
      "Oklahoma City, OK 73102",
      "Plano, TX 75024",
      "Colorado Springs, CO 80903",
      "Kansas City, MO 64106",
      "Norman, OK 73069",
      "Arlington, TX 76010",
      "Denver, CO 80202",
      "Round Rock, TX 78664",
      "Omaha, NE 68102",
      "Minneapolis, MN 55401",
    ];
    $("xray-presets").innerHTML = picks.map((p) => {
      const parts = p.split(",");
      return `<button class="preset-btn" type="button" data-q="${esc(p)}"><b>●</b> ${esc(parts[0])}, ${esc(parts[1].trim().split(" ")[0])}</button>`;
    }).join("");
    $("xray-presets").querySelectorAll(".preset-btn").forEach((b) => {
      b.addEventListener("click", () => runAudit(b.dataset.q));
    });
  }

  function incrementScanGate(isPreset = false) {
    if (isPro() || isPreset) return true;
    let used = 0;
    try { used = Number(localStorage.getItem(LS_SCANS) || 0); } catch {}
    if (used >= FREE_DEEP_SCANS) {
      openPaywall();
      return false;
    }
    try { localStorage.setItem(LS_SCANS, String(used + 1)); } catch {}
    return true;
  }

  async function runAudit(query, opts = {}) {
    const q = (query || "").trim();
    if (!q) return;
    if (!opts.skipGate && !incrementScanGate(!!opts.initial)) return;

    switchTab("xray");
    $("xray-input").value = q;
    $("xray-loading").classList.remove("hidden");
    $("xray-result").classList.add("hidden");

    try {
      const audit = await window.HSApi.auditAddress({ q, radiusMi: currentRadius });
      currentAudit = audit;
      renderAuditResult(audit);
      dropPinOnMap(audit);
      if (window.HSNative && window.HSNative.noteCheck) window.HSNative.noteCheck();
    } catch (err) {
      showToast("Could not find US address. Try ZIP or City, ST.");
    } finally {
      $("xray-loading").classList.add("hidden");
    }
  }

  async function scanCoords(lat, lon, label = "") {
    if (!incrementScanGate(false)) return;
    switchTab("xray");
    $("xray-loading").classList.remove("hidden");
    $("xray-result").classList.add("hidden");
    try {
      const audit = await window.HSApi.auditAddress({ q: label, lat, lon, radiusMi: currentRadius });
      currentAudit = audit;
      $("xray-input").value = audit.query_label;
      renderAuditResult(audit);
      dropPinOnMap(audit);
    } catch {
      showToast("Scan failed — check coordinates inside continental US.");
    } finally {
      $("xray-loading").classList.add("hidden");
    }
  }

  function dropPinOnMap(audit) {
    if (!map) return;
    if (pinMarker) map.removeLayer(pinMarker);
    pinMarker = L.circleMarker([audit.lat, audit.lon], {
      radius: 10, fillColor: "#FFC43D", color: "#fff", weight: 3, fillOpacity: 1,
    }).addTo(map);
    map.setView([audit.lat, audit.lon], 10);
  }

  function renderAuditResult(a) {
    const ringCol = a.verdict_code === "critical" ? "#E82A78" : (a.verdict_code === "high" ? "#FF7A2F" : (a.verdict_code === "moderate" ? "#FFC43D" : "#30D158"));
    const cw = a.claim_window || {};
    const claimHtml = cw.eligible
      ? `<div class="claim-banner">
           <div>
             <strong>⚠ 12-Month Insurance Claim Window Active!</strong>
             <span>Verified ${cw.hail_in}" hail (${cw.dist_mi} mi away) on ${esc(cw.storm_date)} · Standard deadline ${esc(cw.deadline_date)}</span>
           </div>
           <div class="claim-days">${cw.days_remaining}<br><small>DAYS LEFT</small></div>
         </div>`
      : `<div class="claim-banner" style="background:rgba(56,189,248,0.10);border-color:rgba(56,189,248,0.35)">
           <div>
             <strong style="color:#38BDF8">10-Year Historical Record Ready</strong>
             <span>${a.worst_storm_date ? `Worst verified strike: ${a.max_hail_in}" on ${esc(a.worst_storm_date)} (${a.worst_storm_dist_mi} mi)` : "No severe 1.0\"+ verified strikes within scan radius"}</span>
           </div>
         </div>`;

    const maxYrCnt = Math.max(1, ...(a.yearly_trend || []).map((x) => x.count));
    const barsHtml = (a.yearly_trend || []).map((x) => {
      const h = Math.max(6, Math.round((x.count / maxYrCnt) * 56));
      return `<div class="tbar-col">
        <div class="tbar-cnt">${x.count || ""}</div>
        <div class="tbar-fill" style="height:${h}px"></div>
        <div class="tbar-lbl">${String(x.yr).slice(2)}</div>
      </div>`;
    }).join("");

    const evRows = (a.events || []).slice(0, 25).map((e) => {
      const cls = e.mag >= 2.0 ? "giant" : (e.mag >= 1.5 ? "severe" : "mod");
      return `<div class="ev-row">
        <div class="ev-size ${cls}">${e.mag.toFixed(2)}"</div>
        <div class="ev-main">
          <div class="ev-title">${esc(e.label)} · ${esc(e.date)}</div>
          <div class="ev-sub">${esc(e.source)}${e.city ? " · " + esc(e.city) : ""}${e.county ? " (" + esc(e.county) + ")" : ""}</div>
        </div>
        <div class="ev-dist">${e.dist_mi} mi</div>
      </div>`;
    }).join("") || `<div class="small muted">No verified 0.75"+ NOAA hail strikes within ${a.radius_mi} miles during ${esc(a.years_scanned)}.</div>`;

    const isSaved = getSavedAddresses().some((x) => x.label === a.query_label);

    $("xray-result").innerHTML = `
      <div class="verdict-card ${esc(a.verdict_code)}">
        <div class="verdict-top">
          <div style="flex:1;min-width:0">
            <span class="verdict-pill ${esc(a.verdict_code)}">${esc(a.verdict)}</span>
            <h2 style="font-size:18px;margin:2px 0">${esc(a.query_label)}</h2>
            <div class="small muted">${a.radius_mi}-mi NOAA radius · ${esc(a.years_scanned)} · Cert #${esc(a.cert_id)}</div>
          </div>
          <div class="score-ring" style="border-color:${ringCol}">
            <b>${a.risk_score}</b>
            <span>Risk</span>
          </div>
        </div>
        ${claimHtml}
      </div>

      <div class="kpi-grid">
        <div class="kpi">
          <div class="k-lbl">Peak Verified Hail</div>
          <div class="k-val" style="color:#FFC43D">${a.max_hail_in}"</div>
          <div class="k-sub">${esc(a.max_hail_label)}</div>
        </div>
        <div class="kpi">
          <div class="k-lbl">10-Year Strike Count</div>
          <div class="k-val">${a.counts.total}</div>
          <div class="k-sub">${a.counts.within_3mi} within 3 mi · ${a.counts.severe_1_5in} severe</div>
        </div>
        <div class="kpi">
          <div class="k-lbl">Roof Damage Prob.</div>
          <div class="k-val" style="color:#FF7AB0">${a.roof_damage_prob}%</div>
          <div class="k-sub">Est. ${esc(a.est_roof_repair)}</div>
        </div>
        <div class="kpi">
          <div class="k-lbl">Auto Dent Prob.</div>
          <div class="k-val" style="color:#38BDF8">${a.auto_dent_prob}%</div>
          <div class="k-sub">Est. ${esc(a.est_auto_repair)}</div>
        </div>
      </div>

      <div class="action-strip">
        <button id="btn-open-cert" class="btn-primary" type="button">★ Official Proof Card</button>
        <button id="btn-save-addr" class="btn-ghost" type="button">${isSaved ? "✓ Saved in Watchlist" : "+ Save Garage Watch"}</button>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>Hail Strikes by Year (${esc(a.years_scanned)})</h3>
          <span class="pill-soft">NOAA Verified</span>
        </div>
        <div class="trend-bars">${barsHtml}</div>
      </div>

      <div class="card">
        <div class="card-head">
          <h3>Verified Storm Chronology</h3>
          <span class="pill-soft">${a.events.length} shown</span>
        </div>
        <div class="event-list">${evRows}</div>
      </div>
    `;
    $("xray-result").classList.remove("hidden");

    $("btn-open-cert").addEventListener("click", () => openCertModal(a));
    $("btn-save-addr").addEventListener("click", () => {
      toggleSaveAddress(a);
      renderAuditResult(a);
    });
  }

  // ==================== CERTIFICATE MODAL ====================
  function openCertModal(audit) {
    $("cert-modal").classList.remove("hidden");
    window.HSCert.render($("cert-canvas"), audit);
  }

  function wireCertModal() {
    $("cert-close").addEventListener("click", () => $("cert-modal").classList.add("hidden"));
    $("cert-print-btn").addEventListener("click", () => {
      $("cert-modal").classList.add("hidden");
      window.print();
    });
    $("cert-share-btn").addEventListener("click", async () => {
      const canvas = $("cert-canvas");
      const url = canvas.toDataURL("image/png");
      try {
        if (navigator.share && currentAudit) {
          await navigator.share({
            title: `HailScope NOAA Certificate — ${currentAudit.query_label}`,
            text: `Verified ${currentAudit.max_hail_in}" peak hail (${currentAudit.counts.total} strikes in 10 yrs) at ${currentAudit.query_label}. Checked with HailScope.`,
            url: "https://hailscope.app",
          });
          return;
        }
      } catch {}
      const a = document.createElement("a");
      a.href = url;
      a.download = `HailScope_Certificate_${(currentAudit && currentAudit.cert_id) || "US"}.png`;
      a.click();
      showToast("Saved 1080×1920 NOAA Proof Card PNG!");
    });
  }

  // ==================== TAB 3: LIVE ALERTS & WATCHLIST ====================
  function getSavedAddresses() {
    try { return JSON.parse(localStorage.getItem(LS_SAVED) || "[]") || []; } catch { return []; }
  }

  function toggleSaveAddress(audit) {
    let list = getSavedAddresses();
    const idx = list.findIndex((x) => x.label === audit.query_label);
    if (idx >= 0) {
      list.splice(idx, 1);
      showToast("Removed from Garage Watch");
    } else {
      list.unshift({ label: audit.query_label, lat: audit.lat, lon: audit.lon, score: audit.risk_score, max_in: audit.max_hail_in });
      list = list.slice(0, 8);
      showToast("Saved to Car-Saver Garage Watch!");
    }
    try { localStorage.setItem(LS_SAVED, JSON.stringify(list)); } catch {}
    renderSavedAddresses();
  }

  function renderSavedAddresses() {
    const list = getSavedAddresses();
    $("saved-count-pill").textContent = `${list.length} saved`;
    if (!list.length) {
      $("saved-list").innerHTML = `<div class="small muted">No addresses saved yet. Run a Roof X-Ray and tap "+ Save Garage Watch" to monitor your home or vehicle.</div>`;
      return;
    }
    $("saved-list").innerHTML = list.map((x) => `
      <div class="ev-row" style="cursor:pointer" data-q="${esc(x.label)}">
        <div class="ev-size ${x.max_in >= 2.0 ? "giant" : "severe"}">${x.max_in}"</div>
        <div class="ev-main">
          <div class="ev-title">${esc(x.label)}</div>
          <div class="ev-sub">Risk Score ${x.score}/100 · Tap to re-scan</div>
        </div>
        <div class="ev-dist">Scan →</div>
      </div>
    `).join("");
    $("saved-list").querySelectorAll(".ev-row").forEach((r) => {
      r.addEventListener("click", () => runAudit(r.dataset.q, { skipGate: true }));
    });
  }

  async function loadLiveRadarAndAlerts() {
    const data = await window.HSApi.fetchLiveRadar();

    // Render SPC Day 1 / Day 2 Hail Outlooks onto Leaflet map
    if (outlookGroup) {
      outlookGroup.clearLayers();
      const addOutlook = (gj, col) => {
        if (!gj || !gj.features || !gj.features.length) return;
        L.geoJSON(gj, {
          style: (f) => ({
            color: (f.properties && f.properties.stroke) || col,
            fillColor: (f.properties && f.properties.fill) || col,
            weight: 2,
            fillOpacity: 0.24,
          }),
          onEachFeature: (f, l) => {
            const lbl = (f.properties && (f.properties.LABEL2 || f.properties.LABEL)) || "SPC Hail Threat";
            l.bindPopup(`<strong>NOAA SPC Hail Outlook</strong><br>${esc(lbl)}`);
          },
        }).addTo(outlookGroup);
      };
      addOutlook(data.day1_hail_outlook, "#FFC43D");
      addOutlook(data.day2_hail_outlook, "#38BDF8");
    }

    // Live 72h hail reports
    const liveH = data.live_hail_72h || [];
    $("live-hail-count").textContent = `${liveH.length} IN 72H`;
    if (liveH.length) {
      $("live-hail-list").innerHTML = liveH.slice(0, 15).map((h) => `
        <div class="ev-row">
          <div class="ev-size ${h.mag >= 1.75 ? "giant" : "severe"}">${Number(h.mag).toFixed(2)}"</div>
          <div class="ev-main">
            <div class="ev-title">${esc(h.city || "US Spot")}, ${esc(h.st)}</div>
            <div class="ev-sub">${esc(h.valid)} ${h.remark ? "· " + esc(h.remark) : ""}</div>
          </div>
          <button class="btn-ghost" style="padding:5px 9px;font-size:11px" onclick="window.HSApp.scanCoords(${h.lat},${h.lon})">X-Ray</button>
        </div>
      `).join("");
    } else {
      $("live-hail-list").innerHTML = `<div class="small muted">Quiet hail pattern across CONUS in the last 72h. Tap "Radar" to explore recent 2026 severe hail swaths (including Dec 6 Oklahoma City 3.5" hail!).</div>`;
    }

    // Active NWS alerts
    const alerts = data.alerts || [];
    $("nws-alert-count").textContent = `${alerts.length} active`;
    if (alerts.length) {
      $("nws-alert-list").innerHTML = alerts.slice(0, 18).map((al) => `
        <div class="ev-row">
          <div class="ev-size ${al.priority >= 2 ? "giant" : "mod"}">${al.priority >= 3 ? "TOR" : (al.priority === 2 ? "SVR" : "NWS")}</div>
          <div class="ev-main">
            <div class="ev-title">${esc(al.event)}</div>
            <div class="ev-sub">${esc(al.area)}</div>
          </div>
        </div>
      `).join("");
    } else {
      $("nws-alert-list").innerHTML = `<div class="small muted">No active NWS severe thunderstorm or tornado warnings right now.</div>`;
    }
  }

  // ==================== TAB 4: ROOFER & PDR PRO ====================
  function initProTab() {
    const sel = $("pro-state-sel");
    const topStates = BUNDLE.states.slice(0, 35);
    sel.innerHTML = topStates.map((s) => `<option value="${esc(s.st)}">${esc(s.name)} (${s.total_10yr.toLocaleString()} strikes)</option>`).join("");
    sel.value = "TX";
    sel.addEventListener("change", () => loadProState(sel.value));
    $("btn-export-csv").addEventListener("click", exportCanvassCsv);
  }

  async function loadProState(st) {
    const stInfo = BUNDLE.states.find((x) => x.st === st) || { name: st, total_10yr: 0, giant_2in: 0, max_in: 0, recent_2024_2026: 0 };
    $("pro-kpis").innerHTML = `
      <div class="kpi"><div class="k-lbl">${esc(st)} 10-Yr Strikes</div><div class="k-val">${stInfo.total_10yr.toLocaleString()}</div><div class="k-sub">${stInfo.recent_2024_2026.toLocaleString()} in 2024–2026</div></div>
      <div class="kpi"><div class="k-lbl">2.0"+ Giant Hail</div><div class="k-val" style="color:#E82A78">${stInfo.giant_2in.toLocaleString()}</div><div class="k-sub">Peak ${stInfo.max_in}" verified</div></div>
    `;
    const data = await window.HSApi.fetchProCanvass(st);
    lastCanvass = data;

    const days = data.storm_days || [];
    $("pro-storm-days").innerHTML = days.slice(0, 12).map((d) => `
      <div class="ev-row" style="cursor:pointer" data-storm="${esc(d.date)}">
        <div class="ev-size ${d.peak_in >= 2.5 ? "giant" : "severe"}">${d.peak_in}"</div>
        <div class="ev-main">
          <div class="ev-title">${esc(d.date)} · ${d.hits} severe strikes (${d.golfball_hits} golf-ball+)</div>
          <div class="ev-sub">~${d.est_roofs.toLocaleString()} exposed roofs · Est. $${d.est_market_musd}M claim market</div>
        </div>
        <div class="ev-dist">Map →</div>
      </div>
    `).join("") || `<div class="small muted">No 1.5"+ cluster days in 2024–2026 for ${esc(st)}.</div>`;

    $("pro-storm-days").querySelectorAll(".ev-row").forEach((r) => {
      r.addEventListener("click", () => {
        switchTab("map");
        selectStormOnMap(r.dataset.storm, null);
      });
    });

    const cities = data.target_cities || [];
    $("pro-state-cities").innerHTML = cities.slice(0, 10).map((c) => `
      <div class="ev-row" style="cursor:pointer" data-q="${esc(c.city)}, ${esc(c.st)} ${esc(c.zip)}">
        <div class="ev-size ${c.max_in >= 2.5 ? "giant" : "severe"}">${c.max_in}"</div>
        <div class="ev-main">
          <div class="ev-title">${esc(c.city)}, ${esc(c.st)} (${esc(c.zip)})</div>
          <div class="ev-sub">${c.hits_2025_2026} strikes (2025–26) · ~${(c.est_roofs_10mi || 50000).toLocaleString()} roofs in 10 mi</div>
        </div>
        <div class="ev-dist">X-Ray →</div>
      </div>
    `).join("") || `<div class="small muted">Select Texas, Colorado, Oklahoma, Kansas, or Missouri for major metro canvassing lists.</div>`;

    $("pro-state-cities").querySelectorAll(".ev-row").forEach((r) => {
      r.addEventListener("click", () => runAudit(r.dataset.q, { skipGate: true }));
    });
  }

  function exportCanvassCsv() {
    if (!isPro()) { openPaywall(); return; }
    if (!lastCanvass || !lastCanvass.storm_days) return;
    const rows = [["Date", "State", "Severe_Hits", "GolfBall_Hits", "Peak_Hail_In", "Center_Lat", "Center_Lon", "Est_Exposed_Roofs", "Est_Market_MUSD"]];
    lastCanvass.storm_days.forEach((d) => {
      rows.push([d.date, lastCanvass.state, d.hits, d.golfball_hits, d.peak_in, d.center_lat, d.center_lon, d.est_roofs, d.est_market_musd]);
    });
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `HailScope_Canvass_${lastCanvass.state}_2024_2026.csv`;
    a.click();
    showToast(`Exported ${lastCanvass.state} Roofer Canvass CSV!`);
  }

  // ==================== PAYWALL (iOS StoreKit + Web Paddle) ====================
  function openPaywall() {
    $("paywall-modal").classList.remove("hidden");
    const adBtn = $("pw-ad-btn");
    if (window.HSNative && window.HSNative.canRewardUnlock && window.HSNative.canRewardUnlock()) {
      adBtn.classList.remove("hidden");
    } else {
      adBtn.classList.add("hidden");
    }
    if (window.HSNative && window.HSNative.hideBanner) window.HSNative.hideBanner();
  }

  function closePaywall() {
    $("paywall-modal").classList.add("hidden");
    if (window.HSNative && window.HSNative.showBanner) window.HSNative.showBanner();
  }

  function wirePaywall() {
    $("btn-header-pro").addEventListener("click", openPaywall);
    $("btn-acct-upgrade").addEventListener("click", openPaywall);
    $("paywall-close").addEventListener("click", closePaywall);

    document.querySelectorAll(".plan-card").forEach((c) => {
      c.addEventListener("click", () => {
        selectedPlan = c.dataset.plan;
        document.querySelectorAll(".plan-card").forEach((x) => x.classList.toggle("selected", x === c));
      });
    });

    $("pw-buy-btn").addEventListener("click", async () => {
      const btn = $("pw-buy-btn");
      btn.disabled = true;
      btn.textContent = "Connecting…";
      try {
        if (window.HSNative && window.HSNative.purchase) {
          const ok = await window.HSNative.purchase(selectedPlan);
          if (ok) onProUnlocked("ios_storekit");
          else showToast("Purchase canceled.");
        } else if (window.HSPaddle && window.HSPaddle.hasCheckout(selectedPlan)) {
          await window.HSPaddle.open(selectedPlan);
        } else {
          showToast("Web Paddle checkout activating — get HailScope Pro on the iOS App Store!");
        }
      } catch (err) {
        showToast((err && err.message) || "Store unavailable right now. Try Restore.");
      } finally {
        btn.disabled = false;
        btn.textContent = "Continue with Selected Plan";
      }
    });

    const doRestore = async () => {
      if (window.HSNative && window.HSNative.restore) {
        const ok = await window.HSNative.restore();
        if (ok) onProUnlocked("restore");
        else showToast("No active Apple subscription found.");
      } else {
        showToast("Restore works on iPhone App Store purchases.");
      }
    };
    $("pw-restore-btn").addEventListener("click", doRestore);
    $("btn-acct-restore").addEventListener("click", doRestore);

    $("pw-ad-btn").addEventListener("click", async () => {
      if (window.HSNative && window.HSNative.watchRewardedUnlock) {
        const ok = await window.HSNative.watchRewardedUnlock();
        if (ok) onProUnlocked("ad");
      }
    });
  }

  // ==================== BOOT ====================
  async function boot() {
    document.querySelectorAll(".tab").forEach((b) => {
      b.addEventListener("click", () => switchTab(b.dataset.tab));
    });
    document.querySelectorAll(".rchip").forEach((b) => {
      b.addEventListener("click", () => {
        currentRadius = Number(b.dataset.rad);
        document.querySelectorAll(".rchip").forEach((x) => x.classList.toggle("active", x === b));
        if (currentAudit) runAudit(currentAudit.query_label, { skipGate: true });
      });
    });
    $("xray-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runAudit($("xray-input").value);
    });
    $("btn-refresh-alerts").addEventListener("click", () => {
      showToast("Refreshing NOAA live alerts…");
      loadLiveRadarAndAlerts();
    });

    initMap();
    wireMapControls();
    renderPresets();
    initProTab();
    wirePaywall();
    wireCertModal();
    renderSavedAddresses();
    updateProUI();

    // Load live federal data & Paddle public config asynchronously
    window.HSApi.fetchMeta().then((m) => {
      if (m && m.paddle && window.HSPaddle) window.HSPaddle.configure(m.paddle);
    }).catch(() => {});
    loadLiveRadarAndAlerts();

    // Pre-populate Roof X-Ray with Oklahoma City (hit by 3.5" hail Dec 6, 2026!) cleanly in background
    window.HSApi.auditAddress({ q: "Oklahoma City, OK 73102", radiusMi: 10 }).then((a) => {
      currentAudit = a;
      $("xray-input").value = a.query_label;
      renderAuditResult(a);
    }).catch(() => {});
  }

  document.addEventListener("DOMContentLoaded", boot);

  return {
    switchTab,
    runAudit,
    scanCoords,
    updateProUI,
    onProUnlocked,
    applyStorePrices,
  };
})();
