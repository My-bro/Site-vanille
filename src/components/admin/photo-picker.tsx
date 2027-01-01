"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { uploadPhoto } from "@/app/actions/admin";
import { Photo } from "@/components/photo";

/** Réduit la photo dans le navigateur : l’envoi reste léger, même depuis un téléphone. */
async function resize(source: ImageBitmap, width: number) {
  const scale = Math.min(1, width / source.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
}

export function PhotoPicker({ initial, max }: { initial: string[]; max: number }) {
  const [photos, setPhotos] = useState(initial);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const add = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      const form = new FormData();
      form.set("size", `${bitmap.width}x${bitmap.height}`);
      for (const width of [640, 1280, 2560]) {
        const blob = await resize(bitmap, width);
        if (blob) form.set(String(width), new File([blob], `${width}.webp`, { type: blob.type }));
      }
      const result = await uploadPhoto(form);
      if ("error" in result) toast.error(result.error);
      else setPhotos((current) => [...current, result.name].slice(-max));
    } catch {
      toast.error("Cette image n’a pas pu être lue. Essayez un JPEG ou un PNG.");
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  };

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 md:grid-cols-5">
        {photos.map((photo, index) => (
          <div key={photo} className="relative">
            <input type="hidden" name="photos" value={photo} />
            <Photo name={photo} alt={`Photo ${index + 1}`} sizes="160px" className="aspect-[4/5] w-full rounded-md" />
            <button type="button" aria-label={`Retirer la photo ${index + 1}`} onClick={() => setPhotos(photos.filter((name) => name !== photo))} className="absolute top-1 right-1 grid size-11 place-items-center rounded-md bg-white text-ink"><X className="size-4" /></button>
            {index > 0 && <button type="button" aria-label={`Avancer la photo ${index + 1}`} onClick={() => setPhotos(photos.toSpliced(index - 1, 2, photo, photos[index - 1]))} className="absolute bottom-1 left-1 grid size-11 place-items-center rounded-md bg-white text-ink"><ArrowLeft className="size-4" /></button>}
          </div>
        ))}
        {(photos.length < max || max === 1) && (
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="grid aspect-[4/5] place-items-center rounded-md border border-dashed border-input text-center text-sm font-medium">
            <span><ImagePlus className="mx-auto mb-1 size-6" />{busy ? "Envoi…" : max === 1 && photos.length ? "Remplacer" : "Ajouter"}</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(event) => add(event.target.files?.[0])} />
    </div>
  );
}
