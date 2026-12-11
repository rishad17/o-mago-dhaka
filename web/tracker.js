// Visit tracker: one record per page view, updated with the time spent.
// Only time while the tab is visible counts. Results show on /admin.
(function () {
  "use strict";
  if (navigator.webdriver) return;

  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  var vid;
  try {
    vid = localStorage.getItem("omd_vid");
    if (!vid) { vid = uuid(); localStorage.setItem("omd_vid", vid); }
  } catch (e) { vid = uuid(); }

  var sid = uuid();
  var start = Date.now();
  var visibleMs = 0;
  var visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  var model = "";
  var platform = "";
  var osVersion = "";

  function seconds() {
    var ms = visibleMs + (visibleSince ? Date.now() - visibleSince : 0);
    return Math.round(ms / 1000);
  }

  function payload() {
    return JSON.stringify({
      sid: sid,
      vid: vid,
      start: start,
      seconds: seconds(),
      model: model,
      platform: platform,
      osVersion: osVersion,
      screen: screen.width + "x" + screen.height,
      lang: navigator.language || "",
      ref: document.referrer || ""
    });
  }

  function send(beacon) {
    var body = payload();
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
      return;
    }
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      keepalive: true
    }).catch(function () {});
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      if (visibleSince) { visibleMs += Date.now() - visibleSince; visibleSince = null; }
      send(true);
    } else if (!visibleSince) {
      visibleSince = Date.now();
    }
  });
  window.addEventListener("pagehide", function () { send(true); });

  // Every minute while playing, so long sessions are saved even if the tab crashes.
  setInterval(function () { if (visibleSince) send(false); }, 60000);

  // Chromium browsers report the real phone model (e.g. "SM-S918B") and OS
  // version here; their user-agent string is frozen ("Android 10; K",
  // "Windows NT 10.0" even on Windows 11).
  var uad = navigator.userAgentData;
  if (uad && uad.getHighEntropyValues) {
    uad.getHighEntropyValues(["model", "platformVersion"])
      .then(function (v) {
        model = v.model || "";
        platform = v.platform || uad.platform || "";
        osVersion = v.platformVersion || "";
      })
      .catch(function () {})
      .then(function () { send(false); });
  } else {
    send(false);
  }
})();
