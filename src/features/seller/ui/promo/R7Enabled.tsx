import { ChevronRight, FileText, History, Plus, Send, Sparkles } from "lucide-react";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { IconSquare } from "../../../../ui/IconSquare";
import { SectionHeader } from "../../../../ui/SectionHeader";
import { classify, enabledOffer, groups, type Key } from "./mechanics";
import { R7CatalogRow } from "./R7CatalogRow";
import { R7Row } from "./R7Row";
import type { R7HomeState } from "./useR7Home";
export function R7Enabled({ state }: { state: R7HomeState }) {
  const { total, patch, queries, enabled, running, offers, subtitle, openOffer, toggle, nav } = state;
  const row = (id: Key) => <R7CatalogRow key={id} id={id} state={state} />;
  return (
    <div className="r7-enabled">
      <Button full size="lg" icon={<Plus size={18} />} onClick={() => patch({ tab: "goals" })}>
        Добавить акцию
      </Button>
      {!total ? (
        <Card className="r7-empty">
          <span className="r7-empty-icon">
            <Sparkles size={28} />
          </span>
          <h2 className="text-title-3">Пока ничего не включено</h2>
          <p className="r7-muted">Начните с готовой акции — это займёт минуту.</p>
          <Button full variant="secondary" onClick={() => patch({ tab: "goals" })}>
            Выбрать акцию
          </Button>
        </Card>
      ) : (
        groups.map(
          (g, i) =>
            g.keys.some(enabled) && (
              <section className="r7-enabled-section" key={g.name}>
                <SectionHeader
                  title={["Привлечь новых", "Вернуть покупателей", "Средний чек", "Промокоды и цены"][i]}
                  action={`${g.keys.filter(running).length} из ${g.keys.length} ›`}
                  onClick={() => patch({ tab: "goals", goal: i })}
                />
                <Card className="r7-list-card">
                  {g.keys
                    .filter(enabled)
                    .flatMap((id) =>
                      id in queries || ["personal", "price"].includes(id)
                        ? [row(id)]
                        : offers
                            .filter((o) => !o.personalListing && classify(o.terms) === id && enabledOffer(o))
                            .map((o) => (
                              <R7Row
                                key={o.id}
                                id={id}
                                title={o.terms.name}
                                subtitle={subtitle(o)}
                                on
                                open={() => openOffer(o)}
                                toggle={() => void toggle(id, o)}
                              />
                            )),
                    )}
                </Card>
              </section>
            ),
        )
      )}
      <div className="r7-rowgroup">
        {[
          ["drafts", `Черновики · ${offers.filter((o) => o.status === "draft").length}`, FileText],
          [
            "history",
            `История · ${offers.filter((o) => (o.personalListing ? o.personalListing.status !== "active" : ["ended", "disabled"].includes(o.status))).length}`,
            History,
          ],
          ["broadcast", "Рассылка в Telegram", Send],
        ].map(
          ([id, label, Icon]) =>
            typeof Icon !== "string" && (
              <button
                type="button"
                className="r7-linkrow"
                key={String(id)}
                onClick={() =>
                  id === "broadcast"
                    ? nav.open("/seller/promotions/broadcasts", { back: nav.location.href })
                    : patch({ list: id as "drafts" | "history", filter: "all" })
                }
              >
                <IconSquare>
                  <Icon size={20} />
                </IconSquare>
                <span>{String(label)}</span>
                <ChevronRight size={18} />
              </button>
            ),
        )}
      </div>
    </div>
  );
}
