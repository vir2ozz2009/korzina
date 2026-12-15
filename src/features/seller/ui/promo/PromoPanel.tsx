import type { PromoOffer, PromoTerms } from "../../../../shared/contracts/promo";
import { shopDateTime } from "../../../../shared/datetime";
import { Button } from "../../../../ui/Button";
import { Header } from "../../../../ui/Header";
import { Sheet } from "../../../../ui/Sheet";
import { StickyFooter } from "../../../../ui/StickyFooter";
import type { PromoCatalog } from "./api";
import { classify, mechanics } from "./mechanics";
import { PromoForm } from "./PromoForm";
import { Summary } from "./PromoSummary";
export type Panel = "form" | "summary" | "example" | "disable" | "enable" | "discard";
export type Action = "draft" | "publish" | "disable" | "enable" | "repeat";
export function PromoPanel({
  panel,
  onBackForm,
  setPanel,
  terms,
  setTerms,
  current,
  currency,
  zone,
  catalog,
  busy,
  uncertain,
  save,
  review,
  close,
  error,
}: {
  panel?: Panel;
  onBackForm?: () => void;
  setPanel: (next: Panel) => void;
  terms?: PromoTerms;
  setTerms: (terms: PromoTerms) => void;
  current?: PromoOffer;
  currency: string;
  zone: string;
  catalog?: PromoCatalog;
  busy: boolean;
  uncertain: boolean;
  save: (action: Action) => void;
  review: (next: "summary" | "example", candidate?: PromoTerms) => void;
  close: () => void;
  error: string;
}) {
  const offerTerms = terms ?? current?.terms;
  const future = offerTerms?.fromDate && offerTerms.fromDate > shopDateTime(Date.now(), zone).date;
  const requestClose = () => {
    if (busy || uncertain) return;
    if (panel === "form" && terms && JSON.stringify(terms) !== JSON.stringify(current?.terms)) setPanel("discard");
    else close();
  };
  return (
    <Sheet
      open={!!panel && panel !== "example"}
      header={
        panel === "form" && terms ? (
          <Header title={mechanics[classify(terms)].name} onBack={onBackForm ?? requestClose} />
        ) : undefined
      }
      title={
        panel === "form"
          ? terms
            ? mechanics[classify(terms)].name
            : "Условия акции"
          : panel === "enable"
            ? "Включить акцию?"
            : panel === "disable"
              ? "Выключить акцию?"
              : panel === "discard"
                ? "Сохранить изменения?"
                : "Сводка акции"
      }
      form
      screen={panel === "form"}
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
      onBack={
        panel === "example" || panel === "summary" || panel === "discard"
          ? () => setPanel("form")
          : panel === "form"
            ? (onBackForm ?? requestClose)
            : undefined
      }
    >
      {uncertain ? (
        <div className="space-y-3">
          <p>Не удалось узнать результат. Повторите запрос.</p>
          <Button full loading={busy} onClick={() => save("publish")}>
            Проверить результат
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {panel === "form" && terms && (
            <PromoForm
              terms={terms}
              set={setTerms}
              currency={currency}
              catalog={catalog}
              zone={zone}
              footer={
                <StickyFooter floating>
                  <Button full size="lg" onClick={() => review("summary")}>
                    {current && current.status !== "draft" ? "Проверить и сохранить" : "Проверить и опубликовать"}
                  </Button>
                </StickyFooter>
              }
            />
          )}
          {(panel === "summary" || panel === "enable") && offerTerms && (
            <>
              {panel === "summary" && <h2 className="text-title-3">Перед запуском</h2>}
              {current && current.status !== "draft" && panel !== "enable" && (
                <>
                  <h3>Было</h3>
                  <Summary terms={current.terms} currency={currency} zone={zone} catalog={catalog} />
                  <h3>Станет</h3>
                </>
              )}
              <Summary terms={offerTerms} currency={currency} zone={zone} used={current?.used} catalog={catalog} />
              <Button full loading={busy} onClick={() => save(panel === "enable" ? "enable" : "publish")}>
                {panel === "enable"
                  ? "Включить"
                  : current && current.status !== "draft"
                    ? "Сохранить"
                    : future
                      ? "Запланировать"
                      : "Опубликовать"}
              </Button>
              {panel === "enable" && (
                <Button
                  full
                  variant="secondary"
                  onClick={() => {
                    setTerms(offerTerms);
                    setPanel("form");
                  }}
                >
                  Изменить условия
                </Button>
              )}
              {panel === "summary" && (
                <>
                  <Button
                    full
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setTerms(offerTerms);
                      setPanel("form");
                    }}
                  >
                    Изменить условия
                  </Button>
                  {(!current || current.status === "draft") && (
                    <Button full variant="secondary" loading={busy} onClick={() => save("draft")}>
                      Сохранить черновик
                    </Button>
                  )}
                  <Button full variant="secondary" disabled={busy} onClick={() => review("example", offerTerms)}>
                    Посмотреть, как видит покупатель
                  </Button>
                </>
              )}
            </>
          )}
          {panel === "disable" && (
            <>
              <p>Акция перестанет действовать в новых расчётах. Оформленные заказы сохранят условия.</p>
              <Button full loading={busy} onClick={() => save("disable")}>
                Выключить
              </Button>
              <Button full variant="secondary" onClick={close}>
                Оставить
              </Button>
            </>
          )}
          {panel === "discard" && (
            <>
              {(!current || current.status === "draft") && (
                <Button full loading={busy} onClick={() => save("draft")}>
                  Сохранить черновик
                </Button>
              )}
              <Button full variant="secondary" onClick={close}>
                Отбросить изменения
              </Button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </Sheet>
  );
}
