/**
 * Script posé avant le premier affichage, pour tout le site.
 * 1. Une image n'apparaît qu'une fois décodée, en fondu, même arrivée tard.
 * 2. Les images sont demandées deux écrans à l'avance au lieu d'attendre le seuil du navigateur.
 * 3. Les titres attendent leur police, 2,5 s au plus, au lieu de changer de forme sous les yeux.
 * 4. iOS 26 : après un défilement rapide, les barres fixes restent parfois décalées (WebKit 297779). On compense l'écart mesuré.
 */
function smooth() {
  const root = document.documentElement;
  const show = (image: HTMLImageElement) => {
    const done = () => { image.dataset.in = ""; };
    if (image.decode) image.decode().then(done, done); else done();
  };
  for (const name of ["load", "error"]) document.addEventListener(name, (event) => { if (event.target instanceof HTMLImageElement) show(event.target); }, true);
  const ahead = "IntersectionObserver" in window ? new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    (target as HTMLImageElement).loading = "eager";
    ahead?.unobserve(target);
  }), { rootMargin: "200% 50%" }) : null;
  const meet = (image: HTMLImageElement) => {
    if (image.complete && image.currentSrc) show(image);
    if (image.loading === "lazy") ahead?.observe(image);
  };
  new MutationObserver((changes) => changes.forEach(({ addedNodes }) => addedNodes.forEach((node) => {
    if (node instanceof HTMLImageElement) meet(node);
    else if (node instanceof Element) node.querySelectorAll("img").forEach(meet);
  }))).observe(document, { childList: true, subtree: true });

  root.dataset.fonts = "wait";
  const reveal = () => {
    if (root.dataset.fonts !== "wait") return;
    root.dataset.fonts = "in";
    setTimeout(() => { delete root.dataset.fonts; }, 600);
  };
  setTimeout(reveal, 2500);
  addEventListener("DOMContentLoaded", () => document.fonts.load(`300 40px ${getComputedStyle(root).getPropertyValue("--font-title")}`).then(reveal, reveal));

  const view = window.visualViewport;
  if (!view || !CSS.supports("-webkit-touch-callout", "none")) return;
  let last = 0;
  const anchor = () => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
    const gap = typing || Math.abs(view.scale - 1) > 0.01 ? 0 : Math.max(0, Math.round(view.offsetTop));
    if (gap === last) return;
    last = gap;
    if (gap) root.style.setProperty("--anchor", `${gap}px`); else root.style.removeProperty("--anchor");
  };
  for (const name of ["scroll", "resize"]) view.addEventListener(name, anchor);
  for (const name of ["scrollend", "touchend", "focusout"]) addEventListener(name, () => requestAnimationFrame(anchor), { passive: true });
}

export const smoothScript = `(${smooth.toString()})()`;
