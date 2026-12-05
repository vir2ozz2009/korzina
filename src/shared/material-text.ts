import type { MaterialDraft } from "./contracts/materials";
import metrics from "./material-text-metrics.json";

// Advances measured from the bundled Inter Variable (400/600/700), in em.
// Server and editor use the same narrowest supported frame, including a second banner.
function lines(text: string, width: number, size: number, weight: 400 | 600 | 700) {
  const widths = metrics[String(weight) as keyof typeof metrics] as Record<string, number>;
  let count = 1,
    current = 0;
  for (const word of text.split(/(\s+)/u)) {
    if (word.includes("\n")) {
      for (const part of word.split("\n").slice(1)) {
        count++;
        current = part.length * (widths[" "] ?? 0.25) * size;
      }
      continue;
    }
    const letters = [...new Intl.Segmenter("ru", { granularity: "grapheme" }).segment(word)].map((g) => g.segment);
    const advance = (letter: string) =>
      [...letter].reduce((total, c) => total + (widths[c] ?? (/(?:\p{Mark}|\u200d|\ufe0f)/u.test(c) ? 0 : 1)), 0) *
      size;
    const total = letters.reduce((n, c) => n + advance(c), 0);
    if (total <= width) {
      if (current + total > width && current > 0) {
        count++;
        current = 0;
      }
      current += total;
    } else
      for (const letter of letters) {
        const w = advance(letter);
        if (current + w > width && current > 0) {
          count++;
          current = 0;
        }
        current += w;
      }
  }
  return count;
}
export function bannerTextFits(
  draft: Pick<MaterialDraft, "title" | "text" | "bannerView" | "photoId">,
  viewport = 360,
) {
  if (draft.bannerView === "image") return true;
  const full = draft.photoId && draft.bannerView === "full",
    side = draft.photoId && draft.bannerView === "side";
  const frame = (viewport - 24) * 0.85,
    width = side ? frame * 0.52 - 24 : frame - 24;
  const title = lines(draft.title, width, 18, full ? 700 : 600) * 23;
  const body = draft.text ? lines(draft.text, width, 14, 400) * 18 : 0;
  return title + body + (body ? 4 : 0) <= 136 && (!full || (title <= 47 && body <= 55));
}
