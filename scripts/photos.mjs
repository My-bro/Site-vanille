// Prépare les photos du site : node scripts/photos.mjs [nom...]
// Lit photos/sources.json, télécharge les originaux manquants, écrit public/photos et src/lib/photos.json.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const WIDTHS = [640, 960, 1440, 2160, 3840];
const root = new URL("..", import.meta.url).pathname;
const originals = `${root}photos/originals`;
const output = `${root}public/photos`;
const manifestPath = `${root}src/lib/photos.json`;

const sources = JSON.parse(await readFile(`${root}photos/sources.json`, "utf8"));
const only = process.argv.slice(2);
const manifest = only.length ? JSON.parse(await readFile(manifestPath, "utf8")) : {};
await mkdir(originals, { recursive: true });
await mkdir(output, { recursive: true });

for (const [name, source] of Object.entries(sources)) {
  if (only.length && !only.includes(name)) continue;
  // Deux noms peuvent partager le même original.
  const path = `${originals}/${source.original}`;
  if (!existsSync(path)) {
    const response = await fetch(source.file, { headers: { "user-agent": "vanilla-shop-build/1.0" } });
    if (!response.ok) throw new Error(`${name} : ${source.file} répond ${response.status}`);
    await writeFile(path, Buffer.from(await response.arrayBuffer()));
  }

  // crop : fractions de l'original [gauche, haut, largeur, hauteur], après rotation EXIF.
  let image = sharp(await sharp(path).rotate().toBuffer());
  if (source.crop) {
    const { width, height } = await image.metadata();
    const [left, top, w, h] = source.crop;
    image = image.extract({ left: Math.round(left * width), top: Math.round(top * height), width: Math.round(w * width), height: Math.round(h * height) });
  }
  // grade : léger étalonnage pour garder une même chaleur d'une photo à l'autre.
  const { brightness = 1, saturation = 1, warmth = 0 } = source.grade ?? {};
  const master = await image
    .modulate({ brightness, saturation })
    .linear([1 + warmth, 1, 1 - warmth], [0, 0, 0])
    .toColourspace("srgb")
    .png({ compressionLevel: 1 })
    .toBuffer();

  const { width, height } = await sharp(master).metadata();
  const widths = WIDTHS.filter((w) => w <= width);
  if (widths.length < WIDTHS.length && (widths.at(-1) ?? 0) < width) widths.push(width);
  await Promise.all(
    widths.flatMap((w) => {
      const resized = sharp(master).resize({ width: w, kernel: "lanczos3" });
      return [
        resized.clone().avif({ quality: 58, effort: 3 }).toFile(`${output}/${name}-${w}.avif`),
        resized.clone().webp({ quality: 82, effort: 5 }).toFile(`${output}/${name}-${w}.webp`),
      ];
    }),
  );
  await sharp(master).resize(1200, 630, { fit: "cover", position: "attention" }).jpeg({ quality: 84, mozjpeg: true }).toFile(`${output}/${name}-og.jpg`);

  const [r, g, b] = (await sharp(master).stats()).channels.map((channel) => Math.round(channel.mean));
  manifest[name] = { width, height, widths, color: `rgb(${r} ${g} ${b})`, alt: source.alt };
  console.log(`${name} : ${width}x${height}, ${widths.join(" ")}`);
}
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
