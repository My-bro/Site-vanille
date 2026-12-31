export function LegalPage({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-10 pb-20 md:pt-16">
      <h1 className="title text-4xl md:text-5xl">{title}</h1>
      {intro && <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{intro}</p>}
      <div className="mt-4 text-[17px] leading-relaxed [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:leading-tight [&_li]:mb-1.5 [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </div>
  );
}

/** Information que seul le propriétaire connaît. Reste voyante tant qu'elle n'est pas remplacée. */
export const Todo = ({ children }: { children: React.ReactNode }) => (
  <mark className="rounded-sm bg-[#ffe9b8] px-1.5 py-0.5 font-semibold text-foreground">À compléter : {children}</mark>
);
