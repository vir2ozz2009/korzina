import { strFromU8, strToU8, Unzip, UnzipInflate, unzipSync, zipSync } from "fflate";
import { type TableIssue, type TableRow, tableColumns } from "../../../src/shared/contracts/seller-tables";
import { ApiError } from "../../../src/shared/errors";
import { currencyDigits, minorInput, parseMinorInput } from "../../../src/shared/money";

export function excelMoney(amount: number, currency: string) {
  const value = Number(minorInput(amount, currency).replace(",", "."));
  if (parseMinorInput(String(value), currency) !== amount)
    throw new ApiError("VALIDATION", "Сумма слишком велика для точного файла Excel");
  return value;
}
export const maxFileBytes = 10 * 1024 * 1024;
const invalid = (message = "Не удалось прочитать файл") => new ApiError("VALIDATION", message);
// Validate actual decompressed bytes/cells before handing the archive to the workbook parser.
function inspectArchive(bytes: Uint8Array) {
  let expanded = 0,
    cells = 0,
    entries = 0;
  let failure: ApiError | undefined;
  const decoder = new TextDecoder();
  const unzip = new Unzip((file) => {
    if (++entries > 2000 || /(?:externalLinks\/|vbaProject\.bin)/iu.test(file.name)) {
      failure ??= invalid("Внешние связи и макросы не поддерживаются");
      return;
    }
    let tail = "";
    file.ondata = (error, data) => {
      if (failure) return;
      if (error) {
        failure = invalid();
        return;
      }
      expanded += data.length;
      if (expanded > 50 * 1024 * 1024) failure = invalid("Распакованный файл больше 50 МБ");
      if (/\.xml$/iu.test(file.name)) {
        const text = tail + decoder.decode(data);
        const boundary = text.lastIndexOf(">") + 1;
        cells += (text.slice(0, boundary).match(/<(?:[\w.-]+:)?c(?=[\s/>])/gu) ?? []).length;
        tail = text.slice(boundary);
        if (cells > 100_000) failure = invalid("В файле больше 100 000 ячеек");
      }
      if (failure) file.terminate();
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for (let i = 0; i < bytes.length; i += 4096) {
    unzip.push(bytes.subarray(i, i + 4096), i + 4096 >= bytes.length);
    if (failure) throw failure;
  }
  if (!entries) throw invalid();
}

export async function readWorkbook(bytes: Uint8Array) {
  if (bytes.length > maxFileBytes) throw invalid("Файл больше 10 МБ");
  try {
    inspectArchive(bytes);
    const xlsx = await import("@e965/xlsx");
    const book = xlsx.read(bytes, { type: "array", cellFormula: true, cellHTML: false, bookVBA: false });
    const sheet = book.Sheets.Товары,
      meta = book.Sheets.Korzina;
    if (!sheet || !meta) throw invalid("Скачайте свежие товары");
    const metadata = xlsx.utils.sheet_to_json<string[]>(meta, { header: 1, raw: false })[0] ?? [];
    if (metadata[0] !== "SELL-TABLES-1") throw invalid("Скачайте свежие товары: версия файла не поддерживается");
    const range = xlsx.utils.decode_range(sheet["!ref"] ?? "A1");
    if (range.e.r > 100_000 || range.e.c > 1000) throw invalid("Слишком большая таблица");
    const columns = new Map<string, number>();
    for (let c = range.s.c; c <= range.e.c; c++) {
      const value = String(sheet[xlsx.utils.encode_cell({ r: 0, c })]?.v ?? "").trim();
      if (columns.has(value) && value) throw invalid(`Столбец «${value}» повторяется`);
      columns.set(value, c);
    }
    for (const label of Object.values(tableColumns)) if (!columns.has(label)) throw invalid(`Нет столбца «${label}»`);
    const warnings: TableIssue[] = [];
    for (const name of columns.keys())
      if (name && !Object.values(tableColumns).some((v) => v === name) && !/^Фото (?:[1-9]|1[0-2])$/u.test(name))
        warnings.push({ row: 1, field: name, message: "Столбец не импортируется" });
    const rows: TableRow[] = [],
      errors: TableIssue[] = [];
    for (let r = 1; r <= range.e.r; r++) {
      const row: TableRow = { row: r + 1, values: {} };
      for (const [key, label] of Object.entries(tableColumns)) {
        const cell = sheet[xlsx.utils.encode_cell({ r, c: columns.get(label) ?? 0 })];
        if (cell?.f) errors.push({ row: r + 1, field: label, message: "Формулы не поддерживаются" });
        if (cell?.v !== undefined && String(cell.v).trim())
          row.values[key as keyof typeof tableColumns] = typeof cell.v === "number" ? cell.v : String(cell.v);
      }
      if (Object.keys(row.values).length) rows.push(row);
      if (rows.length > 1000) throw invalid("В файле больше 1000 фасовок");
    }
    return { metadata, rows, warnings, errors };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw invalid();
  }
}
export async function workbookLibrary() {
  return import("@e965/xlsx");
}
export function writeWorkbook(
  xlsx: Awaited<ReturnType<typeof workbookLibrary>>,
  sheets: { name: string; rows: (string | number | null)[][] }[],
  currency?: string,
) {
  const book = xlsx.utils.book_new();
  for (const { name, rows } of sheets) {
    const sheet = xlsx.utils.aoa_to_sheet(rows);
    if (rows[0]?.length) {
      sheet["!autofilter"] = {
        ref: xlsx.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: rows[0].length - 1 } }),
      };
      sheet["!cols"] = rows[0].map(() => ({ wch: 24 }));
    }
    xlsx.utils.book_append_sheet(book, sheet, name);
  }
  for (const sheet of Object.values(book.Sheets)) {
    const header = xlsx.utils.sheet_to_json<string[]>(sheet, { header: 1 })[0] ?? [];
    const moneyColumns = header.flatMap((name, col) =>
      /^(?:Цена|Старая цена|Сумма|Скид|Товары после|Доставка магазину$|Доставка курьеру$|Итог|Оплачено|Возвращено|Восстановлено|Ожидает|Открытые доплаты|Текущий долг|Переплата)/u.test(
        String(name),
      )
        ? [col]
        : [],
    );
    const range = xlsx.utils.decode_range(sheet["!ref"] ?? "A1");
    const currencyColumn = header.indexOf("Валюта");
    for (let row = 1; row <= range.e.r; row++) {
      const code = currency ?? String(sheet[xlsx.utils.encode_cell({ r: row, c: currencyColumn })]?.v ?? "RUB");
      const digits = currencyDigits(code);
      for (const col of moneyColumns) {
        const cell = sheet[xlsx.utils.encode_cell({ r: row, c: col })];
        if (cell?.t === "n") cell.z = digits ? `0.${"0".repeat(digits)}` : "0";
      }
    }
  }
  const bytes = new Uint8Array(xlsx.write(book, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer);
  const archive = unzipSync(bytes);
  for (const key of Object.keys(archive))
    if (/^xl\/worksheets\/sheet\d+\.xml$/u.test(key)) {
      const xml = strFromU8(archive[key]);
      const views =
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
      archive[key] = strToU8(xml.replace(/<sheetViews>[\s\S]*?<\/sheetViews>/u, views));
    }
  return zipSync(archive).buffer as ArrayBuffer;
}
