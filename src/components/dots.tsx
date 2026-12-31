/**
 * Le poinçon : à Madagascar, les familles marquaient chaque gousse de leur motif
 * avec un petit outil de bois garni de pointes. Le logo et les numéros d'étape
 * reprennent ce tracé en points.
 */
const glyphs: Record<string, string[]> = {
  "0": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "00100", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
};

export function Dots({ text, className }: { text: string; className?: string }) {
  const characters = [...text].map((character) => glyphs[character] ?? glyphs.T);
  return (
    <svg viewBox={`0 0 ${characters.length * 6 - 1} 7`} fill="currentColor" className={className} aria-hidden>
      {characters.flatMap((rows, index) =>
        rows.flatMap((row, y) =>
          [...row].map((bit, x) => bit === "1" && <circle key={`${index}-${x}-${y}`} cx={index * 6 + x + 0.5} cy={y + 0.5} r={0.36} />),
        ),
      )}
    </svg>
  );
}
