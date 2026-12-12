/* HailScope Web Checkout via Paddle Billing v2 (Merchant of Record).
   Strictly inactive inside iOS native apps (data-native="ios") per Apple Guideline 3.1.1.
*/
window.HSPaddle = (() => {
  "use strict";

  let readyPromise = null;
  let cfg = { env: "live", client_token: "", prices: {} };

  function isNativeIOS() {
    return document.documentElement.dataset.native === "ios" || !!(window.HSNative && window.HSNative.isNative);
  }

  function configure(paddleCfg) {
    if (paddleCfg && typeof paddleCfg === "object") {
      cfg = Object.assign({}, cfg, paddleCfg);
    }
  }

  function hasCheckout(planKey) {
    if (isNativeIOS()) return false;
    const priceId = (cfg.prices || {})[planKey];
    return !!(cfg.client_token && priceId);
  }

  function loadSdk() {
    if (readyPromise) return readyPromise;
    readyPromise = new Promise((resolve, reject) => {
      if (window.Paddle) {
        resolve(window.Paddle);
        return;
      }
      const s = document.createElement("script");
      s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
      s.onload = () => {
        try {
          if (cfg.env === "sandbox") window.Paddle.Environment.set("sandbox");
          window.Paddle.Initialize({
            token: cfg.client_token,
            eventCallback: (ev) => {
              if (ev && ev.name === "checkout.completed") {
                try { localStorage.setItem("hs_pro_active_v1", "1"); } catch {}
                if (window.HSApp && window.HSApp.onProUnlocked) window.HSApp.onProUnlocked("web_paddle");
              }
            },
          });
          resolve(window.Paddle);
        } catch (err) {
          reject(err);
        }
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return readyPromise;
  }

  async function open(planKey) {
    if (isNativeIOS()) return false;
    const mapKey = planKey === "yearly" ? "homeowner_yearly" : (planKey === "monthly" ? "homeowner_monthly" : "contractor_yearly");
    const priceId = (cfg.prices || {})[mapKey];
    if (!cfg.client_token || !priceId) return false;
    const P = await loadSdk();
    P.Checkout.open({
      items: [{ priceId, quantity: 1 }],
      settings: { displayMode: "overlay", theme: "dark", locale: "en" },
      customData: { app: "hailscope", plan: planKey },
    });
    return true;
  }

  return { configure, hasCheckout, open };
})();
