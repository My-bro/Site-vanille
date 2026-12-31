/** Une taille unique et lisible partout, pour les aperçus de liens et les données structurées. */
export const photoUrl = (name: string) =>
  name.startsWith("media:") ? `/media/${name.split(":")[1]}-1280.webp` : `/photos/${name}-og.jpg`;
