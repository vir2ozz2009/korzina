// Сравнение видимых строк блока: холст (одобренная ревизия) против сборки.
// Вывод — только отличия; классы не сравниваются, только вычисленные стили и геометрия.

export type Row = {
  text: string;
  size: string;
  line: string;
  weight: string;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Block = { width: number; height: number; rows: Row[] };

const styleKeys = ["size", "line", "weight", "color"] as const;
const boxKeys = ["x", "y", "w", "h"] as const;

export function diffBlocks(canvas: Block, build: Block, tolerance = 2): string[] {
  const out: string[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) <= tolerance;
  if (!near(canvas.width, build.width)) out.push(`блок: ширина ${canvas.width} → ${build.width}`);
  if (!near(canvas.height, build.height)) out.push(`блок: высота ${canvas.height} → ${build.height}`);

  const used = new Set<number>();
  let cursor = 0;
  for (const want of canvas.rows) {
    const index = build.rows.findIndex((row, i) => !used.has(i) && row.text === want.text);
    if (index < 0) {
      out.push(`нет строки: «${want.text}»`);
      continue;
    }
    used.add(index);
    if (index < cursor) out.push(`порядок: «${want.text}» выше ожидаемого`);
    cursor = Math.max(cursor, index);
    const got = build.rows[index] as Row;
    for (const key of styleKeys)
      if (want[key] !== got[key]) out.push(`«${want.text}»: ${key} ${want[key]} → ${got[key]}`);
    for (const key of boxKeys)
      if (!near(want[key], got[key])) out.push(`«${want.text}»: ${key} ${want[key]} → ${got[key]}`);
  }
  for (const [i, row] of build.rows.entries()) if (!used.has(i)) out.push(`лишняя строка: «${row.text}»`);
  return out;
}
