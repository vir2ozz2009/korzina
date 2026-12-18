import { type TableValue, tableColumns } from "../../../../shared/contracts/seller-tables";
import { formatMinor } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Radio } from "../../../../ui/Radio";
import type { useTableImport } from "../../useTableImport";

export function ImportPreview({
  controller,
  currency,
  openProducts,
  download,
  selectFile,
  returnFocus,
}: {
  controller: ReturnType<typeof useTableImport>;
  currency: string;
  openProducts: () => void;
  download: () => void;
  selectFile: () => void;
  returnFocus: () => void;
}) {
  const { state, apply, choose, close, recover } = controller;
  const preview = state.preview,
    busy = ["checking", "applying", "recovering"].includes(state.phase);
  if (state.hidden)
    return (
      <Button variant="secondary" onClick={controller.reopen}>
        Показать результат проверки
      </Button>
    );
  const display = (v: TableValue, field: string) =>
    v === null
      ? field === "stock"
        ? "без учёта"
        : "—"
      : ["price", "oldPrice"].includes(field)
        ? formatMinor(Number(v), currency)
        : String(v);
  const conflicts = preview?.changes.filter((c) => c.conflict) ?? [];
  const changed = new Set(
    preview?.changes
      .filter((c) => !c.product.startsWith("[") && (!c.conflict || state.choice === "file"))
      .map((c) => c.product),
  ).size;
  return (
    <section className="space-y-3" aria-label="Проверка товаров" aria-live="polite" aria-busy={busy}>
      {state.name && <p className="text-label break-words">{state.name}</p>}
      {state.error && <p role="alert">{state.error}</p>}
      {busy && (
        <p role="status">
          {state.phase === "checking"
            ? "Проверяем файл…"
            : state.phase === "applying"
              ? "Применяем…"
              : "Проверяем результат…"}
        </p>
      )}
      {state.phase === "unknown" ? (
        <>
          <Button onClick={() => void recover()}>Проверить результат</Button>
          {preview && !preview.result && (
            <Button variant="secondary" onClick={() => void apply()}>
              Повторить применение
            </Button>
          )}
        </>
      ) : preview?.result ? (
        <>
          <h3 className="text-title-3">
            Готово: добавлено {preview.result.added}, изменено {preview.result.changed}
          </h3>
          <p className="text-small text-muted-foreground">Для следующих правок скачайте свежие товары</p>
          <Button full onClick={download}>
            Скачать свежие товары
          </Button>
          <Button full variant="secondary" onClick={openProducts}>
            Открыть товары
          </Button>
        </>
      ) : (
        preview && (
          <>
            <h3 className="text-title-3">
              {!preview.added && !preview.changed && !preview.errors.length
                ? preview.empty
                  ? "В файле нет товаров"
                  : "Изменений нет"
                : `Добавится ${preview.added}, изменится ${changed}`}
            </h3>
            {!!preview.groups.length && (
              <p className="text-body">Новые категории и бренды: {preview.groups.join(", ")}</p>
            )}
            {preview.changes
              .filter((c) => !c.conflict)
              .map((c) => (
                <p key={`${c.row}:${c.field}`} className="text-small break-words">
                  Строка {c.row} · {c.name}
                  {c.unit ? ` · ${c.unit}` : ""} · {tableColumns[c.field]}: {display(c.current, c.field)} →{" "}
                  {display(c.value, c.field)}
                </p>
              ))}
            {!!conflicts.length && (
              <fieldset className="space-y-2">
                <legend className="text-label">После скачивания изменилось {conflicts.length} значений</legend>
                {conflicts.map((c) => (
                  <p key={`${c.row}:${c.field}`} className="text-small break-words">
                    Строка {c.row} · {c.name} · {c.unit} · {tableColumns[c.field]}
                    <br />В файле: {display(c.value, c.field)} · Сейчас: {display(c.current, c.field)}
                  </p>
                ))}
                <Radio
                  name="table-conflicts"
                  label="Оставить текущие"
                  checked={state.choice === "current"}
                  disabled={busy}
                  onChange={() => choose("current")}
                />
                <Radio
                  name="table-conflicts"
                  label="Взять из файла"
                  checked={state.choice === "file"}
                  disabled={busy}
                  onChange={() => choose("file")}
                />
              </fieldset>
            )}
            {[...preview.errors, ...preview.warnings].map((e) => (
              <p
                key={`${e.row}:${e.field}:${e.message}`}
                className="text-small"
                role={preview.errors.includes(e) ? "alert" : undefined}
              >
                Строка {e.row} · {e.field}: {e.message}
              </p>
            ))}
            {(!!preview.added || !!preview.changed || !!preview.errors.length) && (
              <Button
                full
                disabled={busy || !!preview.errors.length}
                loading={state.phase === "applying"}
                onClick={() => void apply()}
              >
                Применить
              </Button>
            )}
          </>
        )
      )}
      {!controller.unknown && (
        <Button full variant="secondary" disabled={busy} onClick={selectFile}>
          Загрузить другой файл
        </Button>
      )}
      <Button
        full
        variant="ghost"
        onClick={() => {
          close();
          returnFocus();
        }}
      >
        Закрыть
      </Button>
    </section>
  );
}
