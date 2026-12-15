import { Screen } from "../../../../app/shell/Screen";
import { SellerTabs } from "../../../../app/shell/SellerTabs";
import type { Permission } from "../../../../shared/contracts/auth";
import type { PromoTerms } from "../../../../shared/contracts/promo";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Header } from "../../../../ui/Header";
import { Sheet } from "../../../../ui/Sheet";
import { SkeletonBlock } from "../../../../ui/SkeletonBlock";
import { allKeys, groups, mechanics, type ProgramKey } from "./mechanics";
import { R7CatalogRow } from "./R7CatalogRow";
import { R7Enabled } from "./R7Enabled";
import { R7Goals } from "./R7Goals";
import { R7List } from "./R7List";
import { consequences } from "./r7-program";
import { useR7Home } from "./useR7Home";
export function R7Home({
  store,
  account,
  permissions,
  allowed,
  create,
  price,
  personal,
}: {
  store: string;
  account: string;
  permissions: Permission[];
  allowed: boolean;
  create: (kind: PromoTerms["kind"], preset?: Partial<PromoTerms>) => void;
  price: () => void;
  personal: () => void;
}) {
  const state = useR7Home({ store, account, permissions, allowed, create, price, personal });
  const {
    command,
    title,
    selection,
    patch,
    loading,
    incomplete,
    registry,
    queries,
    tab,
    total,
    confirm,
    setConfirm,
    disable,
    undo,
  } = state;
  if (command.denied)
    return (
      <Screen template="list" header={<Header title="Акции" />}>
        <Card>Акции недоступны для этого магазина или вашей роли.</Card>
      </Screen>
    );
  return (
    <div className="r7-production">
      <Screen
        template="list"
        header={
          <Header
            title={title}
            onBack={selection.list || selection.goal !== null ? () => patch({ list: null, goal: null }) : undefined}
          />
        }
        after={selection.goal === null && <SellerTabs store={store} permissions={permissions} promotions />}
      >
        {loading ? (
          <SkeletonBlock className="h-48" />
        ) : incomplete ? (
          <Card>
            <p>Не удалось загрузить все акции</p>
            <Button
              variant="secondary"
              onClick={() => {
                void registry.refetch();
                for (const q of Object.values(queries)) if (q.isError) void q.refetch();
              }}
            >
              Повторить
            </Button>
          </Card>
        ) : selection.list ? (
          <R7List state={state} />
        ) : selection.goal !== null ? (
          <div className="r7-goal-detail">
            <p className="r7-intro">Выберите, что предложить покупателю</p>
            <Card className="r7-list-card">
              {groups[selection.goal].keys.map((id) => (
                <R7CatalogRow key={id} id={id} state={state} />
              ))}
            </Card>
          </div>
        ) : (
          <>
            <div className="r7-tabs-wrap">
              <div className="r7-tabs" role="tablist" aria-label="Акции">
                {[
                  ["on", `Включено · ${total}`],
                  ["goals", "По целям"],
                  ["all", "Все"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => patch({ tab: id })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {tab === "all" ? (
              <div className="r7-all">
                <Card className="r7-list-card">
                  {allKeys.map((id) => (
                    <R7CatalogRow key={id} id={id} state={state} />
                  ))}
                </Card>
              </div>
            ) : tab === "goals" ? (
              <R7Goals state={state} />
            ) : (
              <R7Enabled state={state} />
            )}
          </>
        )}
        {command.error && <p role="alert">{command.error}</p>}
        <Sheet
          open={!!confirm}
          title={`Выключить ${confirm ? mechanics[confirm.id].name : "акцию"}?`}
          onOpenChange={(v) => !v && setConfirm(undefined)}
        >
          <div className="grid gap-3">
            <p>
              {confirm && confirm.id in consequences
                ? consequences[confirm.id as ProgramKey]
                : "Акция перестанет действовать в новых расчётах. Оформленные заказы сохранят условия."}
            </p>
            <Button full loading={command.busy} onClick={() => confirm && void disable(confirm)}>
              Выключить
            </Button>
            <Button full variant="secondary" onClick={() => setConfirm(undefined)}>
              Оставить
            </Button>
          </div>
        </Sheet>
        {undo && (
          <div className="r7-toast" role="status">
            Включено
            <button type="button" onClick={() => void disable(undo)}>
              Отменить
            </button>
          </div>
        )}
      </Screen>
    </div>
  );
}
