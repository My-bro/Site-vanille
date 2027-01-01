/**
 * Script posé avant le premier affichage, pour tout le site.
 * 1. Une image n'apparaît qu'une fois décodée, en fondu, même arrivée tard.
 * 2. Les images sont demandées deux écrans à l'avance au lieu d'attendre le seuil du navigateur.
 * 3. Les titres attendent leur police, 2,5 s au plus, au lieu de changer de forme sous les yeux.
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
    var ahead = null, frame = null;
    // Sur téléphone, c'est #page qui défile : la marge se compte à partir d'elle.
    var watch = function () {
      if (!("IntersectionObserver" in window)) return null;
      if (ahead && (!frame || frame.isConnected)) return ahead;
      var page = document.getElementById("page");
      frame = page && matchMedia("(max-width: 767px)").matches ? page : null;
      return ahead = new IntersectionObserver(function (entries, observer) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          observer.unobserve(entry.target);
          // Dans une rangée qui glisse, toutes les photos arrivent ensemble : la suivante est prête avant le geste.
          var rail = entry.target.closest(".rail");
          (rail ? rail.querySelectorAll("img") : [entry.target]).forEach(function (image) { image.loading = "eager"; });
        });
      }, { root: frame, rootMargin: "200% 50%" });
    };
    var meet = function (image) {
      if (image.complete && image.currentSrc) show(image);
      if (image.loading === "lazy" && watch()) ahead.observe(image);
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
  } catch (error) {
    delete root.dataset.smooth;
    delete root.dataset.fonts;
  }
})()`;
