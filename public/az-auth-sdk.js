/*!
 * Alazab Central Auth SDK (az-auth-sdk.js)
 * -----------------------------------------
 * سكربت واحد يضيفه أي تطبيق فرعي تابع للشركة ليتصل ببوابة المصادقة المركزية
 * (auth.alazab.com): يعيد التوجيه للبوابة عند غياب الجلسة، ويستقبل تسليم
 * الجلسة عبر الـ hash، ويخزنها بالصيغة القياسية لـ supabase-js على نطاق
 * التطبيق نفسه.
 *
 * الاستخدام في index.html للتطبيق الفرعي:
 * <script src="https://auth.alazab.com/az-auth-sdk.js"
 *         data-app="crm"
 *         data-supabase-url="https://<project-ref>.supabase.co"
 *         data-supabase-anon-key="<publishable-key>"
 *         data-auto-require="true"></script>
 */
(function () {
  "use strict";

  var script =
    document.currentScript ||
    (function () {
      var s = document.getElementsByTagName("script");
      return s[s.length - 1];
    })();

  var base = window.AZ_AUTH_CONFIG || {};
  function attr(name, fallback) {
    var camel = name.replace(/-([a-z])/g, function (m, c) { return c.toUpperCase(); });
    if (base[name] != null && base[name] !== "") return base[name];
    if (base[camel] != null && base[camel] !== "") return base[camel];
    var v = script && script.getAttribute("data-" + name);
    return v || fallback;
  }

  var cfg = {
    portal: attr("portal", "https://auth.alazab.com"),
    app: attr("app", ""),
    supabaseUrl: attr("supabase-url", ""),
    supabaseAnonKey: attr("supabase-anon-key", ""),
    autoRequire: String(attr("auto-require", "false")) === "true",
    silentHandoff: String(attr("silent-handoff", "false")) === "true"
  };

  var EVENT = "az-auth:session";

  function projectRef(url) {
    try {
      return new URL(url).hostname.split(".")[0];
    } catch (e) {
      return "";
    }
  }

  function storageKey() {
    return "sb-" + projectRef(cfg.supabaseUrl) + "-auth-token";
  }

  function apiBase() {
    return String(cfg.supabaseUrl || "").replace(/\/+$/, "");
  }

  function safeParse(raw) {
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  /* ---------- قراءة الجلسة المخزنة ---------- */
  function getSession() {
    if (!cfg.supabaseUrl) return null;
    var s = safeParse(function () {
      try {
        return localStorage.getItem(storageKey());
      } catch (e) {
        return null;
      }
    }());
    if (!s || !s.access_token || !s.refresh_token) return null;
    return s;
  }

  function isExpired(s) {
    if (!s || !s.expires_at) return false;
    return s.expires_at * 1000 <= Date.now();
  }

  function storeSession(session) {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(session));
    } catch (e) {
      /* ignore */
    }
  }

  function clearSession() {
    try {
      localStorage.removeItem(storageKey());
    } catch (e) {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { session: null } }));
  }

  /* ---------- استقبال تسليم الجلسة من البوابة ---------- */
  function readHandoff() {
    var raw = window.location.hash || "";
    var idx = raw.indexOf("access_token=");
    if (idx === -1) return null;
    var params;
    try {
      params = new URLSearchParams(raw.slice(idx));
    } catch (e) {
      return null;
    }
    var access_token = params.get("access_token");
    var refresh_token = params.get("refresh_token");
    if (!access_token || !refresh_token || params.get("type") !== "sso") return null;
    return {
      access_token: access_token,
      refresh_token: refresh_token,
      expires_in: parseInt(params.get("expires_in") || "3600", 10) || 3600,
      token_type: "bearer"
    };
  }

  function fetchUser(accessToken) {
    if (!apiBase() || !cfg.supabaseAnonKey) return Promise.resolve(null);
    return fetch(apiBase() + "/auth/v1/user", {
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: "Bearer " + accessToken
      }
    })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .catch(function () {
        return null;
      });
  }

  function consumeHandoff() {
    var handoff = readHandoff();
    if (!handoff) return Promise.resolve(false);
    // نظّف الرابط فوراً حتى لا تبقى الرموز في شريط العنوان أو السجلات
    var clean = window.location.pathname + window.location.search;
    window.history.replaceState({}, document.title, clean);
    return fetchUser(handoff.access_token).then(function (user) {
      var session = {
        access_token: handoff.access_token,
        refresh_token: handoff.refresh_token,
        expires_in: handoff.expires_in,
        expires_at: Math.floor(Date.now() / 1000) + handoff.expires_in,
        token_type: handoff.token_type,
        user: user || undefined
      };
      storeSession(session);
      window.dispatchEvent(new CustomEvent(EVENT, { detail: { session: session } }));
      return !cfg.silentHandoff;
    });
  }

  /* ---------- التوجيه إلى بوابة المصادقة ---------- */
  function currentUrl() {
    return window.location.origin + window.location.pathname + window.location.search;
  }

  function buildLoginUrl(redirectUri) {
    var q = new URLSearchParams();
    if (cfg.app) q.set("app", cfg.app);
    q.set("redirect_uri", redirectUri || currentUrl());
    return cfg.portal + "/auth/login?" + q.toString();
  }

  function login(redirectUri) {
    window.location.href = buildLoginUrl(redirectUri);
  }

  function requireAuth() {
    var s = getSession();
    if (s) return s;
    login();
    return null;
  }

  /* ---------- الحساب ---------- */
  function getUser() {
    var s = getSession();
    if (!s) return Promise.resolve(null);
    return fetchUser(s.access_token);
  }

  function signOut(options) {
    var central = !!(options && options.central);
    var s = getSession();
    var done = Promise.resolve();
    if (central && s && s.access_token) {
      done = fetch(apiBase() + "/auth/v1/logout", {
        method: "POST",
        headers: {
          apikey: cfg.supabaseAnonKey,
          Authorization: "Bearer " + s.access_token
        }
      }).catch(function () {});
    }
    return done.then(function () {
      clearSession();
      window.location.href = cfg.portal + "/auth/login";
    });
  }

  /* ---------- الاستماع للتغيرات ---------- */
  function onSession(cb) {
    if (typeof cb !== "function") return function () {};
    var handler = function (e) {
      cb(e && e.detail ? e.detail.session : getSession());
    };
    window.addEventListener(EVENT, handler);
    var storage = function (e) {
      if (e.key === storageKey()) cb(safeParse(e.newValue));
    };
    window.addEventListener("storage", storage);
    return function () {
      window.removeEventListener(EVENT, handler);
      window.removeEventListener("storage", storage);
    };
  }

  /* ---------- التهيئة ---------- */
  function init() {
    return consumeHandoff().then(function (shouldReload) {
      if (shouldReload) {
        window.location.reload();
        return null;
      }
      var s = getSession();
      window.dispatchEvent(new CustomEvent(EVENT, { detail: { session: s } }));
      if (cfg.autoRequire) requireAuth();
      return s;
    });
  }

  window.AlazabAuth = {
    version: "1.0.0",
    config: cfg,
    init: init,
    requireAuth: requireAuth,
    getSession: getSession,
    getUser: getUser,
    isExpired: function () {
      return isExpired(getSession());
    },
    login: login,
    buildLoginUrl: buildLoginUrl,
    signOut: signOut,
    onSession: onSession,
    consumeHandoff: consumeHandoff
  };

  // بدء تلقائي: استقبال التسليم ثم (اختيارياً) فرض المصادقة
  init();
})();
