/*! Alazab Auth SDK v2 — application-scoped portal sessions, never Supabase credentials. */
(function () {
  "use strict";
  var script = document.currentScript;
  var config = window.AZ_AUTH_CONFIG || {};
  function attr(key, fallback) {
    var camel = key.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); });
    return config[key] || config[camel] || (script && script.getAttribute("data-" + key)) || fallback;
  }
  var cfg = { portal: attr("portal", "https://auth.alazab.com"), app: attr("app", ""), supabaseUrl: attr("supabase-url", ""), publicKey: attr("supabase-anon-key", ""), autoRequire: String(attr("auto-require", false)) === "true" };
  var storageKey = "az.portal.v2." + cfg.app, event = "az-auth:session", session = null;
  var ready = false, generation = 0, lastVerified = 0;
  function publish(value) {
    session = value;
    lastVerified = value ? Date.now() : 0;
    try { if (value) sessionStorage.setItem(storageKey, value.token); else sessionStorage.removeItem(storageKey); } catch (_) { /* storage may be unavailable */ }
    window.dispatchEvent(new CustomEvent(event, { detail: { session: value } }));
  }
  function getSession() { return session && session.expires_at * 1000 > Date.now() && Date.now() - lastVerified < 60000 ? session : null; }
  function buildLoginUrl() { return cfg.portal + "/auth/login?app=" + encodeURIComponent(cfg.app); }
  function login() { if (cfg.app) window.location.assign(buildLoginUrl()); }
  function requireAuth() { var current = getSession(); if (!current && ready) login(); return current; }
  function verify(token) {
    if (!token || !cfg.app || !cfg.supabaseUrl || !cfg.publicKey) return Promise.resolve(null);
    return fetch(cfg.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/portal-jwt/verify", {
      method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", apikey: cfg.publicKey, Authorization: "Bearer " + cfg.publicKey },
      body: JSON.stringify({ token: token, audience: cfg.app })
    }).then(function (res) { if (!res.ok) return null; return res.json(); })
      .then(function (res) {
        var claims = res && res.ok && res.data && res.data.valid && res.data.claims;
        if (!claims || claims.aud !== cfg.app || claims.exp * 1000 <= Date.now()) return null;
        return { token: token, token_type: "bearer", expires_at: claims.exp, user: { id: claims.sub, email: claims.email, name: claims.name }, roles: claims.roles };
      }).catch(function () { return null; });
  }
  function init() {
    var params = new URLSearchParams(window.location.hash.slice(1));
    var token = params.get("portal_token");
    if (token || params.has("access_token") || params.has("refresh_token")) {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    }
    if (!token) { try { token = sessionStorage.getItem(storageKey); } catch (_) { /* unavailable */ } }
    var attempt = ++generation;
    return verify(token).then(function (value) {
      if (generation !== attempt) return null;
      ready = true; publish(value);
      // On verification failure, stop rather than create an endless redirect loop after a handoff.
      if (!token && cfg.autoRequire) requireAuth();
      return value;
    });
  }
  function revalidate() {
    var current = session, attempt = generation;
    if (!current) return Promise.resolve(null);
    return verify(current.token).then(function (value) {
      if (generation !== attempt || session !== current) return null;
      publish(value); return value;
    });
  }
  function signOut() {
    var current = session; generation++; publish(null);
    if (!current || !cfg.supabaseUrl || !cfg.publicKey) return Promise.resolve();
    return fetch(cfg.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/portal-jwt/revoke", {
      method:"POST",cache:"no-store",headers:{"Content-Type":"application/json",apikey:cfg.publicKey,Authorization:"Bearer "+cfg.publicKey},
      body:JSON.stringify({token:current.token,audience:cfg.app})
    }).then(function(res){if (!res.ok) throw new Error("remote_revoke_failed"); return res.json();})
      .then(function(res){if (!res.ok || !res.data || !res.data.revoked) throw new Error("remote_revoke_failed");});
  }
  function onSession(cb) {
    var listener = function (e) { cb(e.detail.session); };
    window.addEventListener(event, listener);
    return function () { window.removeEventListener(event, listener); };
  }
  window.AlazabAuth = {
    version: "2.1.0", config: cfg, init: init, requireAuth: requireAuth, getSession: getSession,
    getUser: function () { return revalidate().then(function(value){return value && value.user;}); }, revalidate: revalidate,
    isExpired: function () { return !getSession(); }, login: login, buildLoginUrl: buildLoginUrl, signOut: signOut, onSession: onSession
  };
  window.AlazabAuth.ready = init();
  window.setInterval(function(){if(session) void revalidate();},30000);
})();
