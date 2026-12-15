import { ChevronRight, FilePenLine, History, Plus, Send, Sparkles } from "lucide-react";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { IconSquare } from "../../../../ui/IconSquare";
import { SectionHeader } from "../../../../ui/SectionHeader";
import { classify, enabledOffer, groups, type Key } from "./mechanics";
import { R7CatalogRow } from "./R7CatalogRow";
import { R7Row } from "./R7Row";
import type { R7HomeState } from "./useR7Home";
export function R7Enabled({ state }: { state: R7HomeState }) {
  const { total, patch, queries, enabled, running, offers, subtitle, openOffer, toggle, nav, permissions, history } =
    state;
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
                                enabledRow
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
          ["drafts", `Черновики · ${offers.filter((o) => o.status === "draft").length}`, FilePenLine],
          ["history", history.data ? `История · ${history.data.offers.length}` : "История", History],
          ["broadcast", "Рассылка в Telegram", Send],
        ]
          .filter(([id, label]) =>
            id === "broadcast" ? permissions.includes("publish") : !String(label).endsWith("· 0"),
          )
          .map(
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
                    {id === "drafts" ? (
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m18 5-2.414-2.414A2 2 0 0 0 14.172 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2" />
                        <path d="M21.378 12.626a1 1 0 0 0-3.004-3.004l-4.01 4.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" />
                        <path d="M8 18h1" />
                      </svg>
                    ) : (
                      <Icon size={20} />
                    )}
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
