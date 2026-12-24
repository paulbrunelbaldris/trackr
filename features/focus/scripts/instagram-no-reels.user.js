// ==UserScript==
// @name         Trackr: Instagram without Reels
// @description  Hides the Reels tab and reels in the home feed. Reels sent to you in messages still open.
// @version      1.0.0
// @match        *://www.instagram.com/*
// @run-at       document-start
// @noframes
// @updateURL    https://paulbrunelbaldris.github.io/trackr/features/focus/scripts/instagram-no-reels.user.js
// @downloadURL  https://paulbrunelbaldris.github.io/trackr/features/focus/scripts/instagram-no-reels.user.js
// ==/UserScript==

// Part of Trackr (Focus tab). Instagram's class names are scrambled and change often,
// so everything here is found through links (href). When Reels come back, fix the
// selectors below, raise @version, and publish the app.
(function () {
  "use strict";

  // 1. Addresses:
  //    /reels/            the endless Reels tab           -> home feed
  //    /reels/<id>/       one reel opened from the tab    -> that reel alone (/reel/<id>/)
  //    /reels/audio/...   more reels with the same sound  -> home feed
  //    /<user>/reels/     a profile's Reels tab           -> the profile
  //    /reel/<id>/        one reel, e.g. sent in a message: allowed
  function redirectReels() {
    const path = location.pathname;
    if (/^\/reels\/?$/.test(path) || /^\/reels\/(audio|tags)\//.test(path)) {
      location.replace("/");
      return;
    }
    const single = path.match(/^\/reels\/([\w-]+)\/?$/);
    if (single) {
      location.replace(`/reel/${single[1]}/`);
      return;
    }
    const profile = path.match(/^\/([\w.]+)\/reels\/?$/);
    if (profile) location.replace(`/${profile[1]}/`);
  }

  // 2. Hidden with CSS:
  //    - the Reels buttons (bottom bar, side bar, profile tab)
  //    - reel posts in the home feed only (html.trackr-feed is set on "/"), so a reel
  //      shown in messages or on its own page is untouched.
  const CSS = `
    a[href="/reels/"],
    a[href$="/reels/"]:not([href^="/reels/"]) { display: none !important; }
    html.trackr-feed article:has(a[href*="/reel/"]) { display: none !important; }
  `;

  function addStyle() {
    if (document.getElementById("trackr-no-reels")) return;
    const style = document.createElement("style");
    style.id = "trackr-no-reels";
    style.textContent = CSS;
    (document.head || document.documentElement).append(style);
  }

  // The Reels button sits inside wrappers that keep an empty gap when only the link is
  // hidden: hide the outermost wrapper that holds nothing but that button.
  function hideNavWrappers() {
    for (const link of document.querySelectorAll('a[href="/reels/"]')) {
      let box = link;
      while (box.parentElement && box.parentElement.children.length === 1 && box.parentElement !== document.body) {
        box = box.parentElement;
      }
      box.style.setProperty("display", "none", "important");
    }
  }

  // Instagram changes page without reloading, so check again whenever the page changes.
  let lastUrl = "";
  let queued = false;
  function check() {
    queued = false;
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      redirectReels();
      document.documentElement.classList.toggle("trackr-feed", location.pathname === "/");
    }
    addStyle();
    hideNavWrappers();
  }
  function queueCheck() {
    if (!queued) {
      queued = true;
      setTimeout(check, 50); // groups bursts of page changes into one check
    }
  }

  redirectReels();
  check();
  new MutationObserver(queueCheck).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("popstate", queueCheck);
  document.addEventListener("DOMContentLoaded", check);
  setInterval(queueCheck, 1000);
})();
