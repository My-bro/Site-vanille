import manifest from "@/lib/photos.json";
import { cn } from "@/lib/utils";

type Entry = { width: number; height: number; widths: number[]; color: string; alt: string };
const photos = manifest as Record<string, Entry>;

const MEDIA_WIDTHS = [640, 1280, 2560];

type Props = {
  /** Nom d’une photo du site, ou "media:<id>:<largeur>x<hauteur>" pour une photo déposée dans l’admin. */
  name: string;
  alt?: string;
  sizes: string;
  className?: string;
  /** Première image visible de la page : chargée sans attendre. */
  priority?: boolean;
};

/** Le navigateur choisit la taille exacte pour l’écran, jusqu’à la 4K, sans jamais agrandir. */
export function Photo({ name, alt, sizes, className, priority }: Props) {
  const loading = priority
    ? ({ loading: "eager", fetchPriority: "high", decoding: "sync" } as const)
    : ({ loading: "lazy", decoding: "async" } as const);

  if (name.startsWith("media:")) {
    const [, id, size] = name.split(":");
    const [width, height] = size.split("x").map(Number);
    const url = (w: number) => `/media/${id}-${w}.webp`;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        suppressHydrationWarning
        src={url(1280)}
        srcSet={MEDIA_WIDTHS.map((w) => `${url(w)} ${w}w`).join(", ")}
        sizes={sizes}
        width={width}
        height={height}
        alt={alt ?? ""}
        className={cn("bg-secondary object-cover dark:brightness-90", className)}
        {...loading}
      />
    );
  }

  const photo = photos[name];
  if (!photo) return <div className={cn("bg-secondary", className)} />;
  const set = (format: string) => photo.widths.map((w) => `/photos/${name}-${w}.${format} ${w}w`).join(", ");
  return (
    <picture className="contents [&>source]:hidden">
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      { }
      <img
        suppressHydrationWarning
        src={`/photos/${name}-${photo.widths[Math.min(1, photo.widths.length - 1)]}.webp`}
        srcSet={set("webp")}
        sizes={sizes}
        width={photo.width}
        height={photo.height}
        alt={alt ?? photo.alt}
        style={{ backgroundColor: photo.color }}
        className={cn("object-cover dark:brightness-90", className)}
        {...loading}
      />
    </picture>
  );
}
