import { currencyUnit, fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Input } from "../../../../ui/Input";
import { ListItem } from "../../../../ui/ListItem";
import { Sheet } from "../../../../ui/Sheet";
import { mechanics } from "./mechanics";
import { consequences } from "./r7-program";
import type { R7ProgramState } from "./useR7Program";
export function R7ProgramSheet({ state }: { state: R7ProgramState }) {
  const {
    id,
    sheet,
    setSheet,
    command,
    close,
    rate,
    setRate,
    currency,
    custom,
    setCustom,
    reward,
    setReward,
    view,
    setFull,
    setExample,
    valid,
    secondStage,
    save,
    toggle,
  } = state;
  return (
    <Sheet
      open={!!sheet}
      title={
        sheet === "edit"
          ? mechanics[id].name
          : sheet === "discard"
            ? "Уйти без сохранения?"
            : sheet === "disable"
              ? `Выключить ${mechanics[id].name}?`
              : "Включить?"
      }
      onOpenChange={(v) => {
        if (!v) {
          if (sheet === "edit") setSheet("discard");
          else close();
        }
      }}
      form
    >
      {sheet === "edit" ? (
        <div className="r7-quick-sheet">
          <div className="r7-number">
            <strong>
              {rate || "—"}
              {id === "friends" ? ` ${currencyUnit(currency)}` : "%"}
            </strong>
          </div>
          <div className="r7-presets">
            {(id === "friends"
              ? currency === "RUB"
                ? [100, 300, 500]
                : []
              : id === "cashback"
                ? [3, 5, 10, 15]
                : [5, 10, 15, 20]
            ).map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={!custom && rate === String(n)}
                onClick={() => {
                  setRate(String(n));
                  setCustom(false);
                }}
              >
                {n}
                {id === "friends" ? ` ${currencyUnit(currency)}` : "%"}
              </button>
            ))}
            <button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>
              Своя
            </button>
          </div>
          {(custom || (id === "friends" && currency !== "RUB")) && (
            <Input
              label={id === "friends" ? "Скидка другу" : "Своё значение"}
              inputMode="decimal"
              unit={id === "friends" ? currencyUnit(currency) : "%"}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          )}
          {id === "friends" && (
            <Input
              label="Награда вам"
              inputMode="decimal"
              unit={currencyUnit(currency)}
              value={reward}
              onChange={(e) => setReward(e.target.value)}
            />
          )}
          <ListItem title={view?.condition ?? ""} />
          {view?.configured && (
            <p className="r7-muted">
              Было {id === "friends" ? view.label : `${fromBasisPoints(view.rate)}%`} → станет {rate}
              {id === "friends" ? ` ${currencyUnit(currency)}` : "%"}
            </p>
          )}
          {["cashback", "favorite"].includes(id) && (
            <>
              <Button
                full
                variant="secondary"
                onClick={() => {
                  setFull(true);
                  setSheet("");
                }}
              >
                Все настройки
              </Button>
              <Button full variant="secondary" disabled={!valid} onClick={() => setExample(true)}>
                Как увидит покупатель
              </Button>
            </>
          )}
          {!valid && <p className="r7-muted">Укажите допустимое значение</p>}
          {command.error && <p role="alert">{command.error}</p>}
          <Button full loading={command.busy} disabled={!valid} onClick={() => void save()}>
            {secondStage ? "Повторить включение" : view?.on ? "Сохранить" : "Включить"}
          </Button>
        </div>
      ) : sheet === "discard" ? (
        <div className="grid gap-3">
          <Button full onClick={close}>
            Уйти
          </Button>
          <Button full variant="secondary" onClick={() => setSheet("edit")}>
            Остаться
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          <p>{sheet === "disable" ? consequences[id] : "Условия начнут действовать для новых покупок."}</p>
          <Button full loading={command.busy} onClick={() => void toggle(sheet !== "disable")}>
            {sheet === "disable" ? "Выключить" : "Включить"}
          </Button>
          <Button full variant="secondary" onClick={close}>
            Оставить
          </Button>
          {command.error && <p role="alert">{command.error}</p>}
        </div>
      )}
    </Sheet>
  );
}
