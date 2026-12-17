// PostHog through the wsp.aidenkt.com proxy, plus two click events. Moved out of an inline <script> so the
// Content-Security-Policy in vercel.json can forbid inline scripts.
//
// Loaded only when this visitor shares usage information:
// - signed in with a KT Account: their Share Usage Info in KT Accounts (whoami's shareUsage, on or off
//   only; this page never tells PostHog who they are). Not chosen counts as on unless the browser
//   sends Global Privacy Control or Do Not Track;
// - signed out: on unless the browser sends Global Privacy Control or Do Not Track.
//
// Session recording starts off for everyone and is started only for a visitor whom whoami shows signed
// in with analytics allowed (whoami's analytics: their choice, or not chosen and no GPC/DNT). Anonymous
// visitors get page analytics with no recording.
(function () {
  var optOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';

  function start(record) {
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+" (stub)"},o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    posthog.init('phc_p3USec3cwzJM4QVZsydPSjB4p6ekjWmS4boJNC45xAJy', {
      api_host: 'https://wsp.aidenkt.com',
      ui_host: 'https://us.posthog.com',
      defaults: '2026-01-30',
      person_profiles: 'always',
      // Off until we know this is a signed-in KT Account with analytics allowed; typed text is masked.
      disable_session_recording: true,
      session_recording: { maskAllInputs: true }
    });
    if (record) posthog.startSessionRecording();
  }

  function decide(user) {
    var share = user && user.signedIn === true && typeof user.shareUsage === 'boolean' ? user.shareUsage : !optOut;
    if (share) start(!!user && user.signedIn === true && user.analytics === true);
  }

  // Who is signed in, from KT Accounts (a 401 when nobody is). Any failure counts as signed out.
  fetch('https://accounts.aidenkt.com/api/whoami', { credentials: 'include', cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .catch(function () { return null; })
    .then(decide);

  function track(selector, event) {
    var el = document.querySelector(selector);
    if (el) el.addEventListener('click', function () {
      if (window.posthog && typeof window.posthog.capture === 'function') window.posthog.capture(event);
    });
  }
  track('#email', 'email clicked');
  track('a[aria-label="LinkedIn"]', 'linkedin clicked');
})();
