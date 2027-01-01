/**
 * Script posé avant le premier affichage, pour tout le site.
 * 1. Une image n'apparaît qu'une fois décodée, en fondu, même arrivée tard.
 * 2. Les images sont demandées deux écrans à l'avance au lieu d'attendre le seuil du navigateur.
 * 3. Les titres attendent leur police, 2,5 s au plus, au lieu de changer de forme sous les yeux.
 * 4. iOS 26 : après un défilement rapide, les barres fixes restent parfois décalées (WebKit 297779). On compense l'écart mesuré.
 *
 * Écrit en texte, pas avec smooth.toString() : l'empaquetage du Worker y ajoute des appels absents du navigateur.
 * Les images ne sont cachées que si ce script tourne (data-smooth) : s'il échoue, elles s'affichent normalement.
 */
export const smoothScript = `(function () {
  var root = document.documentElement;
  try {
    var show = function (image) {
      var done = function () { image.dataset.in = ""; };
      if (image.decode) image.decode().then(done, done); else done();
    };
    ["load", "error"].forEach(function (name) {
      document.addEventListener(name, function (event) { if (event.target instanceof HTMLImageElement) show(event.target); }, true);
    });
    var ahead = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.loading = "eager";
        ahead.unobserve(entry.target);
      });
    }, { rootMargin: "200% 50%" }) : null;
    var meet = function (image) {
      if (image.complete && image.currentSrc) show(image);
      if (ahead && image.loading === "lazy") ahead.observe(image);
    };
    new MutationObserver(function (changes) {
      changes.forEach(function (change) {
        change.addedNodes.forEach(function (node) {
          if (node instanceof HTMLImageElement) meet(node);
          else if (node instanceof Element) node.querySelectorAll("img").forEach(meet);
        });
      });
    }).observe(document, { childList: true, subtree: true });
    root.dataset.smooth = "";

    root.dataset.fonts = "wait";
    var reveal = function () {
      if (root.dataset.fonts !== "wait") return;
      root.dataset.fonts = "in";
      setTimeout(function () { delete root.dataset.fonts; }, 600);
    };
    setTimeout(reveal, 2500);
    addEventListener("DOMContentLoaded", function () {
      document.fonts.load("300 40px " + getComputedStyle(root).getPropertyValue("--font-title")).then(reveal, reveal);
    });

    var view = window.visualViewport;
    if (!view || !CSS.supports("-webkit-touch-callout", "none")) return;
    var last = 0;
    var anchor = function () {
      var focused = document.activeElement, typing = focused && ["INPUT", "TEXTAREA", "SELECT"].indexOf(focused.tagName) >= 0;
      var gap = typing || Math.abs(view.scale - 1) > 0.01 ? 0 : Math.max(0, Math.round(view.offsetTop));
      if (gap === last) return;
      last = gap;
      if (gap) root.style.setProperty("--anchor", gap + "px"); else root.style.removeProperty("--anchor");
    };
    ["scroll", "resize"].forEach(function (name) { view.addEventListener(name, anchor); });
    ["scrollend", "touchend", "focusout"].forEach(function (name) { addEventListener(name, function () { requestAnimationFrame(anchor); }, { passive: true }); });
  } catch (error) {
    delete root.dataset.smooth;
    delete root.dataset.fonts;
  }
})()`;
