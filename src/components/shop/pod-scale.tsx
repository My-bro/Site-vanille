const RULER = 24;
const PHONE = 15;

/** Longueur réelle de la gousse, comparée à un téléphone. Lit la caractéristique « Longueur » de la fiche. */
export function PodScale({ specs }: { specs: [string, string][] }) {
  const text = specs.find(([label]) => label.toLowerCase() === "longueur")?.[1] ?? "";
  const length = Math.max(0, ...[...text.matchAll(/\d+(?:[.,]\d+)?/g)].map(([value]) => Number(value.replace(",", "."))));
  if (!length || length > RULER) return null;
  const end = length * 10;
  return (
    <figure className="border-t pt-5">
      <figcaption className="mb-4 flex justify-between gap-6"><span className="font-medium">À l’échelle</span><span className="text-right text-muted-foreground">{text}</span></figcaption>
      <svg viewBox="0 0 241 112" className="w-full" role="img" aria-label={`Gousse de ${text}, au-dessus d’un téléphone de ${PHONE} cm`}>
        {/* Corps effilé, puis la pointe recourbée. */}
        <path d={`M1 31 C ${end * 0.15} 28, ${end * 0.5} 27, ${end - 8} 30.5 L ${end - 8} 34 C ${end * 0.5} 35.5, ${end * 0.15} 36.5, 1 34.5 Z`} className="fill-pod" />
        <path d={`M${end - 9} 32.2 C ${end - 1} 33, ${end + 0.5} 28, ${end - 2} 25.5 C ${end - 4.5} 23.5, ${end - 8} 25, ${end - 6.5} 27.5`} fill="none" strokeWidth="2.6" strokeLinecap="round" className="stroke-pod" />
        <rect x="0.5" y="48" width={PHONE * 10} height="58" rx="8" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />
        <text x={PHONE * 5} y="80" textAnchor="middle" fontSize="7.5" fill="currentColor" fillOpacity="0.7">Un téléphone, {PHONE} cm</text>
        {Array.from({ length: RULER + 1 }, (_, cm) => (
          <g key={cm}>
            <line x1={cm * 10 + 0.5} x2={cm * 10 + 0.5} y1="0" y2={cm % 5 ? 4 : 8} stroke="currentColor" strokeOpacity={cm % 5 ? 0.35 : 0.8} strokeWidth="0.7" />
            {cm % 5 === 0 && <text x={cm * 10 + (cm ? 0 : 1)} y="17" textAnchor={cm ? "middle" : "start"} fontSize="7.5" fill="currentColor" fillOpacity="0.65">{cm}</text>}
          </g>
        ))}
      </svg>
    </figure>
  );
}
