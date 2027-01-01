/** Repère de temps, marqué d’une goutte : le même signe de la fleur à la cuisine. */
export function Step({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p className={`flex items-center gap-2.5 font-medium text-brown ${className}`}>
      <svg aria-hidden viewBox="0 0 10 16" className="h-4 fill-current"><path d="M5 0c.6 4.2 4.6 6.4 4.6 11A4.7 4.7 0 0 1 5 16 4.7 4.7 0 0 1 .4 11C.4 6.4 4.4 4.2 5 0Z" /></svg>
      {children}
    </p>
  );
}
