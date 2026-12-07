/*! RetireMentum privacy choices 1.0.0: opt-out model shared with the Retirement Snapshot (key rm_privacy_v1). */
(function(){
  /* US-style privacy, same as the Retirement Snapshot (shared key on this domain): no banner. "Your Privacy Choices" or a GPC signal turns advertising measurement (Meta Pixel) off. */
  var KEY = 'rm_privacy_v1';
  var gpc = false; try { gpc = navigator.globalPrivacyControl === true; } catch (e) {}
  function stored() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s.ads === 'boolean') return s.ads; } catch (e) {} return null; }
  var choice = stored();
  var state = { necessary: true, functional: true, marketing: gpc ? false : (choice !== null ? choice : true) };
  var L = { grant: {}, revoke: {} };
  function on(type, cat, cb) { (L[type][cat] = L[type][cat] || []).push(cb); return function () { var a = L[type][cat]; if (a) { var i = a.indexOf(cb); if (i > -1) a.splice(i, 1); } }; }
  function fire(type, cat) { (L[type][cat] || []).slice().forEach(function (cb) { try { cb(); } catch (e) {} }); }
  function setCat(cat, val) { if (cat === 'necessary' || !(cat in state) || state[cat] === !!val) return; state[cat] = !!val; fire(val ? 'grant' : 'revoke', cat); }
  var api = {
    isAllowed: function (c) { return !!state[c]; },
    onGrant: function (c, cb) { return on('grant', c, cb); },
    onRevoke: function (c, cb) { return on('revoke', c, cb); },
    grant: function (c) { if (c === 'marketing' && gpc) return; setCat(c, true); },
    revoke: function (c) { setCat(c, false); },
    getState: function () { return { necessary: state.necessary, functional: state.functional, marketing: state.marketing }; },
    openPreferences: function () { if (window.rmOpenPrivacyChoices) window.rmOpenPrivacyChoices(); }
  };
  try { Object.defineProperty(window, '__perspectiveConsent', { configurable: false, enumerable: true, get: function () { return api; }, set: function () {} }); } catch (e) { window.__perspectiveConsent = api; }
  window.__rmPrivacy = {
    gpc: gpc,
    ads: function () { return state.marketing; },
    setAds: function (v) {
      v = !!v && !gpc;
      try { localStorage.setItem(KEY, JSON.stringify({ ads: v, t: new Date().toISOString() })); } catch (e) {}
      if (v) { api.grant('marketing'); try { if (typeof window.fbq === 'function') window.fbq('consent', 'grant'); } catch (e) {} }
      else { try { if (typeof window.fbq === 'function') window.fbq('consent', 'revoke'); } catch (e) {} api.revoke('marketing'); }
    }
  };
  function ready() {
    var dlg = document.getElementById('pc-dialog'), opener = null;
    if (!dlg) return;
    var tg = document.getElementById('pc-ads'), note = document.getElementById('pc-gpc'), stt = document.getElementById('pc-status');
    function open() {
      opener = document.activeElement;
      tg.checked = state.marketing; tg.disabled = gpc; note.hidden = !gpc; stt.textContent = '';
      if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
      tg.focus();
    }
    function close() { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); }
    dlg.addEventListener('close', function () { if (opener && opener.focus && document.contains(opener)) opener.focus(); });
    window.rmOpenPrivacyChoices = open;
    document.addEventListener('click', function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest('#pc-open')) { e.preventDefault(); open(); return; }
      if (t === dlg || t.closest('#pc-close')) { close(); return; }
      if (t.closest('#pc-policy')) { opener = null; close(); return; }
      if (t.closest('#pc-save')) {
        var v = gpc ? false : tg.checked;
        window.__rmPrivacy.setAds(v); tg.checked = state.marketing;
        stt.textContent = state.marketing ? 'Saved. Advertising measurement is on in this browser.' : 'Saved. Advertising measurement is off in this browser.';
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
