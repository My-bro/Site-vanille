/** Le fil rouge : un repère de temps et un trait qui avance d’une étape à l’autre, de la fleur à l’assiette. */
const STEPS = ["Jour 1", "Mois 9", "Mois 12", "Aujourd’hui", "Ce soir"] as const;

export function Thread({ step, className = "" }: { step: (typeof STEPS)[number]; className?: string }) {
  const index = STEPS.indexOf(step);
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <p className="font-medium whitespace-nowrap text-brown">{step}</p>
      <div aria-hidden className="relative h-px flex-1 bg-current/20">
        <div className="absolute inset-y-0 left-0 bg-brown" style={{ width: `${(index / STEPS.length) * 100}%` }} />
        <div className="thread absolute inset-y-0 origin-left bg-brown" style={{ left: `${(index / STEPS.length) * 100}%`, width: `${100 / STEPS.length}%` }} />
      </div>
    </div>
  );
}
