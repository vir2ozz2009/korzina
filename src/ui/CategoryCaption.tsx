import { hyphenateSync } from "hyphen/ru";

export function CategoryCaption({ name }: { name: string }) {
  // The dictionary supplies syllable breaks even when the browser lacks Russian hyphenation.
  // Keep at least three letters on either side, matching the approved CSS rule.
  return name.replace(/[а-яё]{10,}/giu, (word) => {
    let offset = 0;
    return hyphenateSync(word, { minWordLength: 10 })
      .split("\u00ad")
      .map((part, index) => {
        const separator = index > 0 && offset >= 3 && word.length - offset >= 3 ? "\u00ad" : "";
        offset += part.length;
        return separator + part;
      })
      .join("");
  });
}
