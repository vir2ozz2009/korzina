import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { Gift, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { Screen } from "../../../app/shell/Screen";
import { useToast } from "../../../app/shell/ToastProvider";
import { errorKind } from "../../../shared/http-error";
import { formatMinor } from "../../../shared/money";
import { shopKey } from "../../../shared/shop-api";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { useCart } from "../../cart";
import { ContactSheet, useContact } from "../../contact";
import { type AcceptInput, acceptInvitation, invitationResult, useInvitation } from "../api";
import { type Attempt, readAttempt, storeAttempt, unknownResult } from "../session";
export function InvitationScreen() {
  const { token } = useParams({ strict: false }) as { token: string },
    query = useInvitation(token),
    contact = useContact(),
    navigate = useNavigate(),
    client = useQueryClient(),
    notify = useToast(),
    cart = useCart();
  const scope = `accept:${token}`;
  const [attempt, setAttempt] = useState(() => readAttempt<AcceptInput>(scope)),
    [login, setLogin] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [unknown, setUnknown] = useState(!!attempt);
  const lock = useRef(false),
    started = useRef(false),
    confirmed = !!contact.data?.telegramLinked;
  async function perform(operation: Attempt<AcceptInput>, recover = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result =
        (recover ? (await invitationResult(operation.key)).result : null) ??
        (await acceptInvitation(operation.input, operation.key));
      storeAttempt(scope);
      setAttempt(undefined);
      setUnknown(false);
      await client.invalidateQueries({ queryKey: ["shop", shopKey] });
      const fresh = await cart.query.refetch();
      notify(`Скидка ${formatMinor(result.discountMinor, query.data?.currency ?? "RUB")} добавлена`);
      void navigate({ to: fresh.data?.lines.length ? "/cart" : "/" });
    } catch (e) {
      const uncertain = unknownResult(e);
      setUnknown(uncertain);
      if (!uncertain && errorKind(e) !== "access") {
        storeAttempt(scope);
        setAttempt(undefined);
        await query.refetch();
      }
      setError(e instanceof Error ? e.message : "Не удалось подтвердить результат");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const performRef = useRef(perform);
  performRef.current = perform;
  useEffect(() => {
    if (confirmed && attempt && !started.current && !unknown) {
      started.current = true;
      void performRef.current(attempt);
    }
  }, [confirmed, attempt, unknown]);
  function begin() {
    if (!query.data || busy || attempt) return;
    const operation = { key: crypto.randomUUID(), input: { token, expectedVersion: query.data.program.version } };
    storeAttempt(scope, operation);
    setAttempt(operation);
    started.current = false;
    setUnknown(false);
    if (!confirmed) setLogin(true);
  }
  const data = query.data,
    discount = data?.accepted?.discountMinor ?? data?.program.terms?.discountMinor;
  return (
    <div className="ref-typography">
      <Screen template="form" header={<Header title={bootstrap?.name ?? "Магазин"} />}>
        <div className="ref-friend">
          <QueryBoundary query={query} template="form">
            {() => (
              <Card className="ref-hero grid gap-3">
                <span className="flex size-14 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
                  <Gift size={30} />
                </span>
                {data?.reason ? (
                  <h2 className="text-title-3">{data.reason}</h2>
                ) : (data?.available || data?.accepted) && discount ? (
                  <>
                    <h2 className="text-title-1 font-bold">
                      {`Скидка ${formatMinor(discount, data.currency)} на заказ в магазине «${bootstrap?.name}»`}
                    </h2>
                    <p>Войдите через Telegram — скидка появится в корзине сама</p>
                    {data?.accepted && (
                      <div className="rounded-md bg-status-success p-3 text-meta text-status-success-foreground">
                        Скидка {formatMinor(discount, data.currency)} добавлена
                      </div>
                    )}
                    {error && (
                      <p role="alert" className="text-caption leading-4.5 font-normal text-muted-foreground">
                        {unknown ? "Не удалось подтвердить результат. Проверить" : error}
                      </p>
                    )}
                    {data?.accepted ? (
                      <Button full size="lg" onClick={() => void navigate({ to: "/cart" })}>
                        Вернуться в корзину
                      </Button>
                    ) : unknown && attempt ? (
                      <Button full loading={busy} onClick={() => void perform(attempt, true)}>
                        Проверить
                      </Button>
                    ) : (
                      <Button
                        full
                        size="lg"
                        icon={<Send size={20} />}
                        loading={busy}
                        onClick={() => {
                          if (attempt && !confirmed) setLogin(true);
                          else begin();
                        }}
                      >
                        {confirmed ? "Продолжить" : "Войти через Telegram"}
                      </Button>
                    )}
                  </>
                ) : (
                  <h2 className="text-title-1">Приглашения пока недоступны</h2>
                )}
                <Button full variant="secondary" onClick={() => void navigate({ to: "/" })}>
                  К товарам
                </Button>
              </Card>
            )}
          </QueryBoundary>
        </div>
        <ContactSheet mode={login ? "link" : undefined} close={() => setLogin(false)} />
      </Screen>
    </div>
  );
}
