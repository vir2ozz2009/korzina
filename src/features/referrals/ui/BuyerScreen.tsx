import { Copy, Gift, Share2, User, Users } from "lucide-react";
import { useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { Screen } from "../../../app/shell/Screen";
import { useToast } from "../../../app/shell/ToastProvider";
import { useBack } from "../../../app/shell/useBack";
import { formatMinor } from "../../../shared/money";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { EmptyState } from "../../../ui/EmptyState";
import { ContactSheet, startContactLogin, useContact } from "../../contact";
import { useReferrals } from "../api";
import { FriendRows } from "./FriendRows";
export function BuyerScreen() {
  const contact = useContact(),
    confirmed = !!contact.data?.telegramLinked;
  const query = useReferrals(confirmed),
    notify = useToast();
  const [login, setLogin] = useState(false),
    [copyError, setCopyError] = useState(false);
  const back = useBack("/profile");
  const data = query.data?.pages[0],
    terms = data?.program.terms;
  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopyError(false);
      notify("Ссылка скопирована");
    } catch {
      setCopyError(true);
    }
  }
  const url = data?.token
    ? new URL(`/invite/${data.token}?shop=${encodeURIComponent(bootstrap?.slug ?? "")}`, location.origin).href
    : "";
  return (
    <Screen
      className="r5-region"
      contentClassName="r5-profile-inner"
      template="form"
      header={<Header title="Бонусы за друзей" onBack={back} />}
    >
      <div className="ref-buyer space-y-3">
        {!bootstrap?.features.promotions ? (
          <Card>
            <EmptyState
              title="Приглашения пока недоступны"
              description="В магазине выключены акции."
              icon={<Gift size={48} />}
            />
          </Card>
        ) : !confirmed ? (
          <QueryBoundary query={contact} template="form">
            {() => (
              <Card>
                <EmptyState
                  title="Войдите через Telegram"
                  icon={<User size={48} />}
                  action="Войти через Telegram"
                  onAction={() => {
                    startContactLogin("link");
                    setLogin(true);
                  }}
                />
              </Card>
            )}
          </QueryBoundary>
        ) : (
          <QueryBoundary query={{ ...query, data }} template="form">
            {() =>
              terms && data ? (
                <>
                  <Card className="r5-card">
                    <h2>
                      Другу — {formatMinor(terms.discountMinor, data.currency)}, вам —{" "}
                      {formatMinor(terms.rewardMinor, data.currency)}
                    </h2>
                    <p>
                      Когда друг получит и оплатит заказ, вам — скидка {formatMinor(terms.rewardMinor, data.currency)}{" "}
                      на следующий. За каждого друга — своя скидка.
                    </p>
                    {!data.token && (
                      <div className="rounded-md bg-status-warning p-3 text-small text-status-warning-foreground">
                        Приглашения пока недоступны
                      </div>
                    )}
                    {(typeof navigator.share === "function" || !!window.Telegram?.WebApp?.openTelegramLink) && (
                      <Button
                        full
                        size="lg"
                        icon={<Share2 size={20} />}
                        disabled={!url}
                        onClick={() => {
                          const telegram = window.Telegram?.WebApp?.openTelegramLink;
                          if (telegram) telegram(`https://t.me/share/url?url=${encodeURIComponent(url)}`);
                          else
                            void navigator.share({ url }).catch((e) => {
                              if (e?.name !== "AbortError") void copy(url);
                            });
                        }}
                      >
                        {window.Telegram?.WebApp?.openTelegramLink ? "Отправить в Telegram" : "Поделиться"}
                      </Button>
                    )}
                    <Button
                      full
                      variant="secondary"
                      icon={<Copy size={18} />}
                      disabled={!url}
                      onClick={() => void copy(url)}
                    >
                      {copyError ? "Не удалось скопировать. Повторить" : "Скопировать ссылку"}
                    </Button>
                  </Card>
                  {!data.items.length ? (
                    <Card>
                      <EmptyState
                        title="Пригласите первого друга"
                        description="После входа друга по ссылке он появится здесь."
                        icon={<Users size={48} />}
                      />
                    </Card>
                  ) : (
                    <FriendRows
                      items={query.data?.pages.flatMap((p) => p.items) ?? []}
                      currency={data.currency}
                      reward={terms.rewardMinor}
                      more={!!query.hasNextPage}
                      loading={query.isFetchingNextPage}
                      load={() => void query.fetchNextPage()}
                    />
                  )}
                </>
              ) : (
                <Card>
                  <EmptyState title="Приглашения пока недоступны" icon={<Gift size={48} />} />
                </Card>
              )
            }
          </QueryBoundary>
        )}
      </div>
      <ContactSheet mode={login ? "link" : undefined} close={() => setLogin(false)} />
    </Screen>
  );
}
