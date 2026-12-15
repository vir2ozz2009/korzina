import { ChevronRight } from "lucide-react";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { IconSquare } from "../../../../ui/IconSquare";
import { SectionHeader } from "../../../../ui/SectionHeader";
import { candidates, groups, type Key, preset } from "./mechanics";
import { promoBenefit } from "./PromoPresentation";
import { MechanicMark } from "./R7Row";
import type { R7HomeState } from "./useR7Home";
export function R7Goals({ state }: { state: R7HomeState }) {
  const { enabled, view, currency, offers, reason, toggle, open, patch, running } = state;
  return (
    <div className="r7-goals">
      {(["first", "cashback", "delivery"] as Key[]).some((id) => !enabled(id)) && (
        <section className="r7-starter-section">
          <SectionHeader title="С чего начать" />
          <div className="r7-starters">
            {(["first", "cashback", "delivery"] as Key[])
              .filter((id) => !enabled(id))
              .map((id) => (
                <Card key={id} className="r7-starter-card">
                  <div className="r7-starter-top">
                    <MechanicMark id={id} />
                    <span>
                      {id === "first" ? "Привлечь новых" : id === "cashback" ? "Вернуть покупателей" : "Увеличить чек"}
                    </span>
                  </div>
                  <div className="r7-starter-amount">
                    {id === "cashback"
                      ? `${fromBasisPoints(view(id)?.rate ?? 300)}% кэшбэком`
                      : id === "first"
                        ? candidates(offers, id).length > 1
                          ? `${candidates(offers, id).length} вариантов`
                          : `−${promoBenefit(
                              candidates(offers, id)[0]?.terms ??
                                ({
                                  ...preset(id, currency),
                                  discount: { type: "percent", value: 1000 },
                                } as PromoTerms),
                              currency,
                            )}`
                        : `0 ${currency === "VND" ? "₫" : "₽"} доставка`}
                  </div>
                  <p className="r7-starter-condition">
                    {id === "delivery"
                      ? candidates(offers, id)[0]?.terms.minimumMinor
                        ? `От ${formatMinor(candidates(offers, id)[0].terms.minimumMinor ?? 0, currency)}`
                        : currency === "RUB"
                          ? "От 1 500 ₽"
                          : "Укажите сумму"
                      : id === "first"
                        ? "На первый заказ"
                        : "С каждой покупки"}
                  </p>
                  <p className="r7-starter-place">В корзине</p>
                  <Button
                    full
                    disabled={!!reason(id)}
                    onClick={() => {
                      const v = view(id);
                      if (v?.configured) void toggle(id, undefined, true);
                      else open(id);
                    }}
                  >
                    {reason(id) ?? "Включить"}
                  </Button>
                </Card>
              ))}
          </div>
        </section>
      )}
      <SectionHeader title="Цели" />
      {groups.map((g, i) => {
        const Icon = g.icon,
          n = g.keys.filter(running).length;
        return (
          <button type="button" className="r7-goal-card" key={g.name} onClick={() => patch({ goal: i })}>
            <IconSquare>
              <Icon size={24} />
            </IconSquare>
            <span className="r7-copy">
              <strong>{g.name}</strong>
              <span>{g.sub}</span>
              <small>
                Работает {n} из {g.keys.length}
              </small>
              <span className="r7-goal-scale" aria-hidden="true">
                {g.keys.map((k, j) => (
                  <i key={k} className={j < n ? "filled" : ""} />
                ))}
              </span>
            </span>
            <ChevronRight size={18} />
          </button>
        );
      })}
    </div>
  );
}
