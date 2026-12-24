// ==UserScript==
// @name         Trackr: YouTube without Shorts
// @description  Hides YouTube Shorts everywhere and opens Shorts links as normal videos.
// @version      1.0.0
// @match        *://m.youtube.com/*
// @match        *://www.youtube.com/*
// @run-at       document-start
// @noframes
// @updateURL    https://paulbrunelbaldris.github.io/trackr/features/focus/scripts/youtube-no-shorts.user.js
// @downloadURL  https://paulbrunelbaldris.github.io/trackr/features/focus/scripts/youtube-no-shorts.user.js
// ==/UserScript==

// Part of Trackr (Focus tab). When Shorts come back, YouTube changed its page: fix the
// selectors below, raise @version, and publish the app.
(function () {
  "use strict";

  // 1. A Shorts page (/shorts/<id>) becomes the normal video page (/watch?v=<id>), and
  //    a channel's Shorts tab (/@name/shorts) becomes its Videos tab.
  function redirectShorts() {
    const match = location.pathname.match(/^\/shorts\/([\w-]+)/);
    if (match) {
      location.replace(`/watch?v=${match[1]}`);
      return;
    }
    const channel = location.pathname.match(/^\/(@[^/]+|channel\/[^/]+|c\/[^/]+)\/shorts\/?$/);
    if (channel) location.replace(`/${channel[1]}/videos`);
  }

  // 2. Everything that is or contains a Short is hidden with CSS. Links first: they
  //    change less often than YouTube's element names.
  const HIDE = [
    // Any link to a Short, and the channel page "Shorts" tab (/@name/shorts)
    'a[href^="/shorts/"]',
    'a[href$="/shorts"]',
    // Mobile site (m.youtube.com): video cards that are Shorts
    'ytm-video-with-context-renderer:has(a[href^="/shorts/"])',
    'ytm-rich-item-renderer:has(a[href^="/shorts/"])',
    'ytm-compact-video-renderer:has(a[href^="/shorts/"])',
    "ytm-reel-item-renderer",
    // Mobile site: Shorts shelves on Home, Subscriptions, search and channels
    "ytm-reel-shelf-renderer",
    "ytm-shorts-lockup-view-model",
    "ytm-shorts-lockup-view-model-v2",
    "ytm-rich-section-renderer:has(ytm-reel-shelf-renderer)",
    "ytm-rich-section-renderer:has(ytm-shorts-lockup-view-model)",
    "ytm-rich-section-renderer:has(ytm-shorts-lockup-view-model-v2)",
    "ytm-item-section-renderer:has(ytm-reel-shelf-renderer)",
    "grid-shelf-view-model:has(ytm-shorts-lockup-view-model)",
    "grid-shelf-view-model:has(ytm-shorts-lockup-view-model-v2)",
    // Mobile site: "Shorts" button in the bottom bar
    "ytm-pivot-bar-item-renderer:has(.pivot-shorts)",
    // Desktop site, in case Safari asks for it
    "ytd-reel-shelf-renderer",
    "ytd-rich-shelf-renderer[is-shorts]",
    "ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])",
    'ytd-rich-item-renderer:has(a[href^="/shorts/"])',
    'ytd-video-renderer:has(a[href^="/shorts/"])',
    'ytd-grid-video-renderer:has(a[href^="/shorts/"])',
    'ytd-compact-video-renderer:has(a[href^="/shorts/"])',
    'ytd-guide-entry-renderer:has(a[title="Shorts"])',
    'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
    'yt-tab-shape[tab-title="Shorts"]',
  ];

  function addStyle() {
    if (document.getElementById("trackr-no-shorts")) return;
    const style = document.createElement("style");
    style.id = "trackr-no-shorts";
    style.textContent = `${HIDE.join(",\n")} { display: none !important; }`;
    (document.head || document.documentElement).append(style);
  }

  // 3. Buttons that only say "Shorts" (search filter chips, tabs) have no link to
  //    match, so they are found by their text.
  const LABELLED = [
    "ytm-chip-cloud-chip-renderer",
    "yt-chip-cloud-chip-renderer",
    "ytm-pivot-bar-item-renderer",
    "yt-tab-shape",
    ".single-column-browse-results-tabs > a",
  ].join(",");

  function hideLabelled() {
    for (const node of document.querySelectorAll(LABELLED)) {
      if (node.textContent.trim() === "Shorts") node.style.setProperty("display", "none", "important");
    }
  }

  // YouTube changes page without reloading, so check again whenever the page changes.
  let lastUrl = "";
  let queued = false;
  function check() {
    queued = false;
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      redirectShorts();
    }
    addStyle();
    hideLabelled();
  }
  function queueCheck() {
    if (!queued) {
      queued = true;
      setTimeout(check, 50); // groups bursts of page changes into one check
    }
  }

  redirectShorts();
  addStyle();
  new MutationObserver(queueCheck).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("popstate", queueCheck);
  document.addEventListener("DOMContentLoaded", check);
  setInterval(queueCheck, 1000);
})();
