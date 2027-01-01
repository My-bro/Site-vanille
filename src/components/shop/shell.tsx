"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { scroller } from "@/lib/scroll";

const KEY = "defilement";
/** Portée de l'aimant, en part de la hauteur visible. */
const REACH = 0.14;
const useEarly = typeof window === "undefined" ? useEffect : useLayoutEffect;
const read = (): Record<string, number> => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };
const address = () => location.pathname + location.search;

/**
 * Téléphone : le document ne défile jamais, seule #page défile, et la barre du pouce est posée dessous, dans le flux.
 * iOS 26 place mal les éléments « fixed » quand ses propres barres bougent (WebKit 297779) : ici, il n'y en a plus.
 * Grand écran : la page défile normalement.
 */
export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const places = useRef<Record<string, number>>({});
  const back = useRef(false);

  // L'en-tête glisse hors de l'écran en descendant, et revient dès qu'on remonte.
  useEffect(() => {
    const root = document.documentElement, page = scroller();
    const source: HTMLElement | Window = page ?? window;
    let last = 0, hidden = false;
    places.current = read();
    const onScroll = () => {
      const box = page ?? root;
      const top = Math.min(Math.max(page ? page.scrollTop : scrollY, 0), box.scrollHeight - box.clientHeight);
      if (page) places.current[address()] = top;
      if (top > 96 && Math.abs(top - last) < 8) return;
      const next = top > 96 && top > last;
      last = top;
      if (next === hidden) return;
      hidden = next;
      if (hidden) root.dataset.header = "range"; else delete root.dataset.header;
    };
    const onPop = () => { back.current = true; };
    const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(places.current)); } catch {} };
    // Le clavier d'iOS pousse le document pour montrer le champ : on le remet en place une fois fermé.
    const settle = () => setTimeout(() => {
      if (page && scrollY && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? "")) scrollTo(0, 0);
    }, 120);
    source.addEventListener("scroll", onScroll, { passive: true });
    // La page a pu défiler avant que ce code arrive.
    onScroll();
    addEventListener("popstate", onPop);
    addEventListener("pagehide", save);
    addEventListener("focusout", settle);
    return () => {
      source.removeEventListener("scroll", onScroll);
      removeEventListener("popstate", onPop);
      removeEventListener("pagehide", save);
      removeEventListener("focusout", settle);
      delete root.dataset.header;
    };
  }, []);

  // Aimant léger, sur téléphone : une fois arrêté tout près d'une scène (data-scene), la page finit le geste.
  // Le défilement lui-même n'est jamais freiné ni dévié : plus loin que REACH, on s'arrête où l'on veut.
  useEffect(() => {
    const page = scroller();
    if (!page || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setTimeout>, touching = false, settled = -1;
    const pull = () => {
      if (touching || document.body.style.pointerEvents === "none") return;
      const edge = page.getBoundingClientRect().top, top = page.scrollTop;
      // Un aimant par arrêt : si l'on repart de là où il a posé la page, il ne tire pas deux fois.
      if (Math.abs(top - settled) < 2) return;
      const gaps = [...page.querySelectorAll<HTMLElement>("[data-scene]")].filter((scene) => scene.offsetParent).map((scene) => scene.getBoundingClientRect().top - edge);
      const gap = gaps.find((value) => Math.abs(value) > 1 && Math.abs(value) < page.clientHeight * REACH);
      if (gap === undefined) return;
      settled = Math.round(top + gap);
      page.scrollTo({ top: settled, behavior: "smooth" });
    };
    const wait = () => { clearTimeout(timer); timer = setTimeout(pull, 130); };
    const hold = () => { touching = true; clearTimeout(timer); };
    const release = (event: TouchEvent) => { touching = event.touches.length > 0; wait(); };
    page.addEventListener("scroll", wait, { passive: true });
    page.addEventListener("touchstart", hold, { passive: true });
    page.addEventListener("touchend", release, { passive: true });
    page.addEventListener("touchcancel", release, { passive: true });
    if (page.scrollTop) wait();
    return () => {
      clearTimeout(timer);
      page.removeEventListener("scroll", wait);
      page.removeEventListener("touchstart", hold);
      page.removeEventListener("touchend", release);
      page.removeEventListener("touchcancel", release);
    };
  }, []);

  // Le navigateur ne retient que le défilement du document : on retient celui de la page.
  const shown = useRef<string | null>(null);
  useEarly(() => {
    const page = scroller(), start = shown.current === null;
    if (!page || shown.current === pathname) return;
    shown.current = pathname;
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const returning = start ? entry?.type === "reload" || entry?.type === "back_forward" : back.current;
    const place = returning ? (start ? read() : places.current)[address()] ?? 0 : 0;
    back.current = false;
    // Premier affichage : si le doigt a déjà fait défiler la page, on n'y touche pas.
    if (start ? !place || page.scrollTop : !place) {
      if (!start && !location.hash) page.scrollTop = 0;
      return;
    }
    // Le contenu peut arriver après : on réessaie tant que la page est trop courte, sauf si le doigt reprend la main.
    let tries = 60, frame = 0;
    const restore = () => {
      page.scrollTop = place;
      if (Math.abs(page.scrollTop - place) > 2 && tries--) frame = requestAnimationFrame(restore);
    };
    const stop = () => cancelAnimationFrame(frame);
    restore();
    page.addEventListener("touchstart", stop, { passive: true, once: true });
    return () => { stop(); page.removeEventListener("touchstart", stop); };
  }, [pathname]);

  return <div id="page" className="max-md:relative max-md:min-h-0 max-md:flex-1 max-md:overflow-x-clip max-md:overflow-y-auto max-md:overscroll-y-contain">{children}</div>;
}
