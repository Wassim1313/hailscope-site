/* Official 1080x1920 NOAA Hail Verification Certificate & Story Card PNG Renderer (100% On-Device Canvas) */
window.HSCert = (() => {
  "use strict";

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function render(canvas, audit) {
    const W = 1080, H = 1920;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Rich dark navy studio backdrop
    const bg = ctx.createRadialGradient(540, 420, 80, 540, 620, 1100);
    bg.addColorStop(0, "#172645");
    bg.addColorStop(0.55, "#0B1222");
    bg.addColorStop(1, "#060912");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle radar rings watermark
    ctx.strokeStyle = "rgba(56,189,248,0.10)";
    ctx.lineWidth = 3;
    [220, 380, 540].forEach((r) => {
      ctx.beginPath();
      ctx.arc(540, 430, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Outer luxury certificate frame
    roundRect(ctx, 48, 56, W - 96, H - 112, 42);
    ctx.fillStyle = "rgba(11, 18, 34, 0.88)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = audit.verdict_code === "critical" ? "#E82A78" : (audit.verdict_code === "high" ? "#FF7A2F" : "#38BDF8");
    ctx.stroke();

    // Header pill
    roundRect(ctx, 220, 116, 640, 64, 32);
    ctx.fillStyle = "#E82A78";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 28px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("OFFICIAL NOAA HAIL X-RAY CERTIFICATE", 540, 158);

    // Brand Title
    ctx.fillStyle = "#F4F7FC";
    ctx.font = "900 68px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("HailScope", 540, 265);
    ctx.fillStyle = "#8496B0";
    ctx.font = "600 26px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(`CERT ID #${audit.cert_id || "HS2026"}  ·  ${audit.years_scanned || "2016-2026"} ARCHIVE`, 540, 312);

    // Address Box
    roundRect(ctx, 96, 366, W - 192, 162, 26);
    ctx.fillStyle = "rgba(22, 34, 58, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148,178,218,0.25)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#38BDF8";
    ctx.font = "800 23px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("SCANNED US PROPERTY / LOCATION", 540, 412);
    ctx.fillStyle = "#FFFFFF";
    const lbl = String(audit.query_label || "US Location").slice(0, 36);
    ctx.font = "900 42px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(lbl, 540, 468);
    ctx.fillStyle = "#A8B8D0";
    ctx.font = "600 24px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(`${Number(audit.lat).toFixed(4)}°N, ${Number(audit.lon).toFixed(4)}°W  ·  ${audit.radius_mi}-Mile NOAA Radius`, 540, 508);

    // Verdict Banner + Score Circle
    const accent = audit.verdict_code === "critical" ? "#E82A78" : (audit.verdict_code === "high" ? "#FF7A2F" : (audit.verdict_code === "moderate" ? "#FFC43D" : "#30D158"));
    ctx.beginPath();
    ctx.arc(540, 680, 114, 0, Math.PI * 2);
    ctx.fillStyle = "#080D18";
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 84px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(String(audit.risk_score), 540, 704);
    ctx.fillStyle = "#94A8C4";
    ctx.font = "800 22px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("HAIL RISK / 100", 540, 742);

    ctx.fillStyle = accent;
    ctx.font = "900 38px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(audit.verdict || "HAIL AUDIT COMPLETE", 540, 854);

    // 4 Big KPI Tiles
    const tiles = [
      ["PEAK VERIFIED HAIL", `${audit.max_hail_in}"`, audit.max_hail_label || ""],
      ["10-YR STRIKES", `${audit.counts.total}`, `${audit.counts.within_3mi} within 3 mi`],
      ["ROOF DAMAGE PROB.", `${audit.roof_damage_prob}%`, audit.est_roof_repair || ""],
      ["AUTO DENT PROB.", `${audit.auto_dent_prob}%`, audit.est_auto_repair || ""],
    ];
    tiles.forEach((t, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 96 + col * 458;
      const y = 900 + row * 204;
      roundRect(ctx, x, y, 430, 180, 24);
      ctx.fillStyle = "rgba(18, 29, 50, 0.96)";
      ctx.fill();
      ctx.strokeStyle = "rgba(148,178,218,0.22)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = "left";
      ctx.fillStyle = "#8496B0";
      ctx.font = "800 22px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(t[0], x + 28, y + 48);
      ctx.fillStyle = i === 0 ? "#FFC43D" : (i === 2 ? "#FF7AB0" : "#FFFFFF");
      ctx.font = "900 58px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(t[1], x + 28, y + 114);
      ctx.fillStyle = "#C2D0E4";
      ctx.font = "600 23px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(t[2], x + 28, y + 154);
    });

    // 12-Month Claim Window Banner
    const cw = audit.claim_window || {};
    roundRect(ctx, 96, 1326, W - 192, 166, 26);
    ctx.fillStyle = cw.eligible ? "rgba(255, 196, 61, 0.16)" : "rgba(56, 189, 248, 0.12)";
    ctx.fill();
    ctx.strokeStyle = cw.eligible ? "#FFC43D" : "#38BDF8";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = "center";
    if (cw.eligible) {
      ctx.fillStyle = "#FFC43D";
      ctx.font = "900 32px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(`INSURANCE CLAIM WINDOW ACTIVE: ${cw.days_remaining} DAYS LEFT`, 540, 1384);
      ctx.fillStyle = "#F4F7FC";
      ctx.font = "600 26px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(`Verified ${cw.hail_in}" hail (${cw.dist_mi} mi away) on ${cw.storm_date}`, 540, 1430);
      ctx.fillStyle = "#C2D0E4";
      ctx.font = "600 22px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(`Standard 12-month US filing deadline: ${cw.deadline_date}`, 540, 1468);
    } else {
      ctx.fillStyle = "#38BDF8";
      ctx.font = "900 30px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText("WORST VERIFIED STORM ON RECORD", 540, 1384);
      ctx.fillStyle = "#F4F7FC";
      ctx.font = "700 28px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(
        audit.worst_storm_date
          ? `${audit.max_hail_in}" hail on ${audit.worst_storm_date} (${audit.worst_storm_dist_mi} mi away)`
          : "No severe 1.0\"+ verified strikes within scan radius",
        540,
        1434
      );
      ctx.fillStyle = "#C2D0E4";
      ctx.font = "600 22px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText("Live Car-Saver alerts active for upcoming 2027 storms", 540, 1470);
    }

    // Footer citation & CTA
    ctx.fillStyle = "#94A8C4";
    ctx.font = "600 23px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Data: Official NOAA Storm Prediction Center & NWS Local Storm Reports", 540, 1580);
    ctx.fillText(`Generated ${(audit.generated_utc || "").slice(0, 10)} UTC  ·  hailscope.app`, 540, 1618);

    roundRect(ctx, 210, 1676, 660, 102, 51);
    ctx.fillStyle = "#E82A78";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 34px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Scan Your Roof Free · hailscope.app", 540, 1738);
  }

  return { render };
})();
