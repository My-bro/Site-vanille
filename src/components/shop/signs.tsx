"use client";

import { useState, type CSSProperties } from "react";
import { Photo } from "@/components/photo";
import { cn } from "@/lib/utils";

/** x, y : endroit de la gousse dont on parle, en fraction de la photo. zoom : cadrage autour de ce point. */
const signs = [
  { title: "Elle plie", text: "Enroulée autour du doigt, une bonne gousse ne casse pas. Cassante, elle a trop séché.", x: 0.735, y: 0.31, zoom: 1.7 },
  { title: "Elle brille", text: "Une surface brune à noire, un peu grasse. Ce sont ses huiles, pas un défaut.", x: 0.525, y: 0.595, zoom: 2.3 },
  { title: "Elle est pleine", text: "Fendue, elle libère une pâte de grains dense et collante.", x: 0.42, y: 0.685, zoom: 2.1 },
  { title: "Elle sent avant d’être ouverte", text: "Cacao, pruneau, une pointe de cuir. L’odeur doit être ronde, jamais fumée ni moisie.", x: 0.6, y: 0.53, zoom: 1.05 },
];

/** La photo couvre la scène, puis se recadre sur le détail choisi. Le repère et le trait suivent le même calcul. */
const frame = {
  "--w": "calc(max(100cqw, 125cqh) * var(--z))",
  "--h": "calc(max(80cqw, 100cqh) * var(--z))",
  "--ox": "clamp(100cqw - var(--w), var(--tx) - var(--x) * var(--w), 0px)",
  "--oy": "clamp(100cqh - var(--h), var(--ty) - var(--y) * var(--h), 0px)",
} as CSSProperties;

const glide = "duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

export function Signs() {
  const [active, setActive] = useState(0);
  const { x, y, zoom } = signs[active];
  return (
    <section data-scene aria-labelledby="reconnaitre" className="relative h-(--screen) min-h-[35rem] md:min-h-[39rem] overflow-hidden bg-[#1e120b] text-white md:max-h-[62rem]" style={{ containerType: "size" }}>
      <div className="absolute inset-0 [--tx:56cqw] [--ty:36cqh] [--z:max(1,calc(var(--zoom)*0.86))] md:[--tx:62cqw] md:[--ty:40cqh] md:[--z:var(--zoom)]" style={{ "--x": x, "--y": y, "--zoom": zoom } as CSSProperties}>
        <div className="absolute inset-0" style={frame}>
          <div className={cn("absolute top-0 left-0 h-[max(80cqw,100cqh)] w-[max(100cqw,125cqh)] origin-top-left transition-transform will-change-transform", glide)} style={{ transform: "translate3d(var(--ox), var(--oy), 0) scale(var(--z))" }}>
            <Photo name="gousses-hero" sizes="(min-width: 768px) 190vw, 1200px" className="absolute inset-0 size-full" />
          </div>
          <div aria-hidden className="absolute inset-x-0 top-0 h-2/5 bg-linear-to-b from-[#1e120b] via-[#1e120b]/65 to-transparent md:h-1/3 md:via-[#1e120b]/40" />
          <div aria-hidden className="absolute inset-y-0 left-0 w-[72%] bg-linear-to-r from-[#1e120b]/90 via-[#1e120b]/60 via-45% to-transparent max-md:hidden" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-[#1e120b] via-[#1e120b]/80 to-transparent md:h-2/5 md:via-[#1e120b]/50" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 hidden h-24 bg-linear-to-t from-background to-transparent dark:block" />
          {/* Du détail de la gousse jusqu'au panneau. */}
          <div aria-hidden className="absolute inset-x-0 top-0 bottom-8 overflow-hidden">
            <div className={cn("absolute top-0 left-0 transition-transform will-change-transform", glide)} style={{ transform: "translate3d(calc(var(--ox) + var(--x) * var(--w)), calc(var(--oy) + var(--y) * var(--h)), 0)" }}>
              <span className="absolute top-0 left-0 h-[100cqh] w-px max-md:hidden -translate-x-1/2 bg-white shadow-[0_0_0_0.5px_rgb(30_18_11/0.35)]" />
              <span className="absolute size-4 -translate-1/2 rounded-full border-2 border-white bg-[#8a5230] shadow-[0_0_0_1px_rgb(30_18_11/0.4)]" />
            </div>
          </div>
        </div>
      </div>

      <div className="relative flex h-full flex-col justify-between">
        <h2 id="reconnaitre" className="title shell pt-20 text-[2.75rem] md:pt-20 md:text-[clamp(4rem,6.4vw,7rem)]">
          <span className="block max-w-[8ch]">Reconnaître une bonne gousse</span>
        </h2>
        <div className="p-3 md:p-6">
          <ul className="text-white max-md:divide-y max-md:divide-white/15 md:backdrop-blur-xl md:mx-auto md:grid md:max-w-[88rem] md:grid-cols-4 md:bg-[#1e120b]/72">
            {signs.map((sign, index) => {
              const on = index === active;
              return (
                <li key={sign.title} className="relative md:flex md:flex-col md:border-l md:border-white/15 md:first:border-l-0">
                  <span aria-hidden className={cn("absolute inset-x-0 top-0 h-0.5 bg-[#dba87c] transition-opacity duration-500 max-md:hidden", on ? "opacity-100" : "opacity-0")} />
                  <button type="button" aria-expanded={on} aria-controls={`signe-${index}`} onClick={() => setActive(index)} className="flex min-h-11 w-full items-center gap-3 px-2 py-2 text-left focus-visible:outline-[#dba87c] md:min-h-0 md:items-start md:px-7 md:pt-7 md:pb-0 md:after:absolute md:after:inset-0">
                    <span aria-hidden className={cn("size-2 shrink-0 rounded-full border border-[#dba87c] transition-colors md:hidden", on && "bg-[#dba87c]")} />
                    <span className={cn("title text-[1.375rem] transition-opacity md:text-[1.75rem]", !on && "opacity-75")}>{sign.title}</span>
                  </button>
                  <p id={`signe-${index}`} className={cn("px-2 pb-4 leading-relaxed text-white/85 md:block md:px-7 md:pt-3 md:pb-8", !on && "hidden")}>
                    {sign.text}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
