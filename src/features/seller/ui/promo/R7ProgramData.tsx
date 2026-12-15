import { Eye, Send } from "lucide-react";
import { useRef } from "react";
import { Screen } from "../../../../app/shell/Screen";
import { HttpError } from "../../../../shared/http-error";
import { formatMinor, fromBasisPoints } from "../../../../shared/money";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Header } from "../../../../ui/Header";
import { IconSquare } from "../../../../ui/IconSquare";
import { ListItem } from "../../../../ui/ListItem";
import { Sheet } from "../../../../ui/Sheet";
import { StatusPill } from "../../../../ui/StatusPill";
import { StickyFooter } from "../../../../ui/StickyFooter";
import { SellerCashbackEditor, SellerCashbackExample } from "../../../cashback";
import { SellerEditor, SellerExample } from "../../../favorite-product";
import { SellerHistory } from "../../../referrals";
import { ActiveOrders, Forecast } from "../../../regular-orders";
import { CabinetLogin } from "../CabinetLogin";
import { mechanics } from "./mechanics";
import { R7ProgramResults } from "./R7ProgramResults";
import { R7ProgramSheet } from "./R7ProgramSheet";
import { MechanicMark } from "./R7Row";
import { type ProgramProps, useR7Program } from "./useR7Program";
export function R7ProgramData(props: ProgramProps) {
  const state = useR7Program(props);
  const tried = useRef(false);
  const {
    pFriend,
    currency,
    setRate,
    id,
    store,
    account,
    nav,
    q,
    command,
    full,
    data,
    pCash,
    cashTerms,
    backFull,
    pFavorite,
    favoriteTerms,
    example,
    setExample,
    view,
    denied,
    edit,
    publish,
    canWrite,
    broadcast,
    saved,
    setSheet,
    more,
    setMore,
  } = state;
  const login = q.error instanceof HttpError && q.error.status === 401;
  if (full && data)
    return id === "cashback" ? (
      <SellerCashbackEditor store={store} account={account} program={{ ...pCash, draft: cashTerms }} back={backFull} />
    ) : (
      <SellerEditor store={store} account={account} initial={{ ...pFavorite, draft: favoriteTerms }} back={backFull} />
    );
  if (example && data)
    return id === "cashback" ? (
      <SellerCashbackExample
        store={store}
        terms={cashTerms}
        publish={() => setExample(false)}
        label="Вернуться к настройке"
        busy={false}
        back={() => setExample(false)}
        notices={null}
      />
    ) : (
      <SellerExample
        store={store}
        account={account}
        terms={favoriteTerms}
        program={pFavorite}
        back={() => setExample(false)}
        publish={() => setExample(false)}
        busy={false}
        notices={null}
        tabs={null}
      />
    );
  return (
    <div className="r7-production [--tab-height:0]">
      <Screen
        template="form"
        header={<Header title={login ? "Вход" : mechanics[id].name} onBack={() => nav.leave("/seller/promotions")} />}
      >
        {login ? (
          <CabinetLogin store={store} ready={() => void q.refetch()} automaticLoginAttempted={tried} />
        ) : !view || denied || q.isError ? (
          <Card role={denied ? "alert" : undefined}>
            <p>
              {denied
                ? "Нет доступа к программе"
                : q.isError
                  ? "Не удалось загрузить программу"
                  : "Загружаем программу…"}
            </p>
            {q.isError && !denied && (
              <Button variant="secondary" onClick={() => void q.refetch()}>
                Повторить
              </Button>
            )}
          </Card>
        ) : (
          <div className="r7-promo-detail r7-revision7 r8-detail r7-footer-space">
            <Card>
              <button type="button" className="r6-detail-edit" onClick={edit}>
                <div className="r7-detail-top">
                  <MechanicMark id={id} on={view.on} />
                  <div className="r7-copy">
                    <strong>{mechanics[id].name}</strong>
                  </div>
                  <StatusPill tone={view.on ? "success" : "neutral"}>
                    {!view.configured ? "Не настроено" : view.on ? "Действует" : "Выключена"}
                  </StatusPill>
                </div>
                <div className="r7-display">
                  {id === "friends"
                    ? pFriend.program.terms
                      ? formatMinor(pFriend.program.terms.discountMinor, currency)
                      : "—"
                    : `${fromBasisPoints(view.rate)}%`}
                </div>
                <div>
                  <p className="r6-eyebrow">{view.on ? "Покупатель увидит" : "При включении"}</p>
                  <p className="r6-detail-sentence">{view.sentence}</p>
                </div>
                <p className="r6-detail-seller">
                  <span>Условия для вас</span>
                  {view.condition}
                </p>
              </button>
            </Card>
            <R7ProgramResults state={state} />
            <Card className="r7-links-card r8-links">
              <ListItem
                title="Как увидит покупатель"
                description={
                  !view.on
                    ? "После включения"
                    : id === "friends"
                      ? "В корзине и в профиле"
                      : id === "regular"
                        ? "В корзине и в профиле"
                        : id === "favorite"
                          ? "На главной, в товаре и корзине"
                          : "В корзине и в профиле"
                }
                icon={
                  <IconSquare tone="primary">
                    <Eye size={20} />
                  </IconSquare>
                }
                disabled={["friends", "regular"].includes(id) && !view.on}
                onClick={() => {
                  if (["cashback", "favorite"].includes(id)) {
                    setRate(String(fromBasisPoints(view.rate)));
                    setExample(true);
                  } else window.open(`/?shop=${encodeURIComponent(store)}`, "_blank", "noopener,noreferrer");
                }}
              />
              {publish && view.on && (
                <ListItem
                  title="Рассказать покупателям"
                  description="Сообщение в Telegram"
                  icon={
                    <IconSquare>
                      <Send size={20} />
                    </IconSquare>
                  }
                  onClick={broadcast}
                />
              )}
            </Card>
            {saved && (
              <p role="status" className="r7-note">
                Включено
              </p>
            )}
            {command.error && <p role="alert">{command.error}</p>}
            {command.uncertain && (
              <Button variant="secondary" onClick={() => void command.retry()}>
                Проверить результат
              </Button>
            )}
            <StickyFooter floating>
              <div className="r7-footer-stack">
                <Button
                  full
                  size="lg"
                  disabled={!canWrite || command.busy}
                  onClick={() => (!view.configured || view.on ? edit() : setSheet("enable"))}
                >
                  {!view.configured ? "Настроить" : view.on ? "Изменить условия" : "Включить"}
                </Button>
                {view.configured && (
                  <Button
                    full
                    size="lg"
                    variant="secondary"
                    disabled={!canWrite || command.busy}
                    onClick={() => (view.on ? setSheet("disable") : edit())}
                  >
                    {view.on ? "Выключить" : "Изменить условия"}
                  </Button>
                )}
              </div>
            </StickyFooter>
          </div>
        )}
        <R7ProgramSheet state={state} />
        <Sheet open={more} title="Подробнее" onOpenChange={setMore}>
          {id === "regular" ? (
            <>
              {view?.on && <Forecast store={store} account={account} />}
              <ActiveOrders store={store} account={account} />
            </>
          ) : (
            <SellerHistory store={store} account={account} />
          )}
        </Sheet>
      </Screen>
    </div>
  );
}
