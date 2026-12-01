import { describe, expect, it } from "vitest";
import { type Block, diffBlocks, type Row } from "./canvas-diff-core.ts";

const row = (text: string, patch: Partial<Row> = {}): Row => ({
  text,
  size: "14px",
  line: "20px",
  weight: "400",
  color: "rgb(0, 0, 0)",
  x: 0,
  y: 0,
  w: 100,
  h: 20,
  ...patch,
});
const block = (rows: Row[], width = 334): Block => ({ width, height: 100, rows });

describe("canvas-diff: только отличия", () => {
  it("совпадение в пределах допуска — пустой список", () => {
    expect(diffBlocks(block([row("A")]), block([row("A", { x: 2 })], 335))).toEqual([]);
  });

  it("называет стиль, геометрию, лишние, недостающие строки и порядок", () => {
    const canvas = block([row("Заголовок", { weight: "700" }), row("Начислим", { y: 30 }), row("Подпись")]);
    const build = block([row("Начислим", { y: 40 }), row("Заголовок", { weight: "600" }), row("Лимит")], 326);
    expect(diffBlocks(canvas, build)).toEqual([
      "блок: ширина 334 → 326",
      "«Заголовок»: weight 700 → 600",
      "порядок: «Начислим» выше ожидаемого",
      "«Начислим»: y 30 → 40",
      "нет строки: «Подпись»",
      "лишняя строка: «Лимит»",
    ]);
  });
});
