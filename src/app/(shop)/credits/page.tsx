import type { Metadata } from "next";
import sources from "../../../../photos/sources.json";
import videos from "../../../../photos/videos.json";

type Source = { title: string; page: string; author: string; licence: string; licenceUrl: string };

export const metadata: Metadata = { title: "Crédits photos et vidéos" };

export default function Credits() {
  // Une photo peut servir sous plusieurs noms : elle n’est créditée qu’une fois.
  const photos = [...new Map([...Object.values(sources as Record<string, Source>), ...Object.values(videos)].map((source) => [source.page, source])).values()];
  return (
    <div className="mx-auto max-w-2xl px-5 py-12">
      <h1 className="title text-4xl">Crédits photos et vidéos</h1>
      <p className="mt-3 mb-6 text-muted-foreground">Merci aux photographes et vidéastes qui partagent leur travail. Les images ont été recadrées, redimensionnées et légèrement étalonnées pour ce site.</p>
      <ul className="divide-y border-y">
        {photos.map((photo) => (
          <li key={photo.page} className="py-4">
            <a href={photo.page} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">{photo.title}</a>
            <p className="mt-1 text-[15px] text-muted-foreground">
              {photo.author}, <a href={photo.licenceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">{photo.licence}</a>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
