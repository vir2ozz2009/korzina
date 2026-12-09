import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bike, CircleCheck, Clock3, Pause, Store, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "../../../../app/shell/ToastProvider";
import type { ReceivingMethod } from "../../../../shared/contracts/receiving-time";
import type { SaveReceivingPause } from "../../../../shared/contracts/seller-receiving";
import { shopDateTime } from "../../../../shared/datetime";
import { errorKind, HttpError } from "../../../../shared/http-error";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { IconSquare } from "../../../../ui/IconSquare";
import { ListItem } from "../../../../ui/ListItem";
import { StatusPill } from "../../../../ui/StatusPill";
import { type PauseData, sellerSettingRequest, useSellerSetting } from "../../settings-api";

import { PauseSheet } from "./PauseSheet";

const path = "receiving/pause";
const labels = { pickup: "Самовывоз", delivery: "Доставка" } as const;
export function useReceivingPause(store: string, enabled = true, account = "") {
  const query = useSellerSetting<PauseData>(store, path, enabled, account);
  const cache = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const attempt = useRef<{ body: string; key: string }>(null);
  const inflight = useRef(false);
  const save = useMutation({
    mutationFn: (input: SaveReceivingPause) => {
      const body = JSON.stringify(input);
      if (attempt.current?.body !== body) attempt.current = { body, key: crypto.randomUUID() };
      return sellerSettingRequest<PauseData>(store, path, { method: "PUT", ...attempt.current });
    },
    onSuccess: (state) => {
      cache.setQueryData(["seller-settings", store, path, ...(account ? [account] : [])], state);
      attempt.current = null;
      setOpen(false);
      toast("Сохранено");
    },
    onSettled: () => {
      inflight.current = false;
    },
    onError: (error) => {
      if (error instanceof HttpError && error.code === "VERSION_CONFLICT") void query.refetch();
    },
  });
  const data = enabled && errorKind(query.error) !== "access" ? query.data : undefined;
  const status = data?.methods ?? [];
  const available = status.filter(({ pause }) => !pause).map(({ method }) => method);
  const submit = (input: SaveReceivingPause) => {
    if (inflight.current || !data?.canWrite || data.adminPaused) return;
    inflight.current = true;
    save.mutate(input);
  };
  useEffect(() => {
    const until = data?.methods.flatMap((m) => (m.pause?.until ? [m.pause.until] : [])).sort((a, b) => a - b)[0];
    if (!enabled || !until) return;
    const timer = setTimeout(() => void query.refetch(), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [data, enabled, query.refetch]);
  function resume(method: ReceivingMethod) {
    if (data?.canWrite && !data.adminPaused && !save.isPending)
      submit({ action: "resume", methods: [method], expectedRevision: data.revision });
  }
  const begin = () => {
    save.reset();
    setOpen(true);
  };
  return { query, data, status, available, save, open, setOpen, resume, begin, submit };
}
export type ReceivingPauseState = ReturnType<typeof useReceivingPause>;
export function PauseCard({ store }: { store: string }) {
  const state = useReceivingPause(store);
  return <ReceivingPause state={state} />;
}
export function ReceivingPause({ state, compact = false }: { state: ReceivingPauseState; compact?: boolean }) {
  const { query, data, status, available, save, open, setOpen, resume, begin, submit } = state;
  const ordinary =
    !!data && !query.isError && !data.adminPaused && status.length > 0 && status.every((m) => !m.pause) && !save.error;
  const form =
    open && data ? (
      <PauseSheet
        data={data}
        available={available}
        busy={save.isPending}
        error={save.error?.message}
        close={() => setOpen(false)}
        submit={submit}
      />
    ) : null;
  if (compact && ordinary)
    return (
      <>
        <div className="sh-row-wrap sh-receiving-compact">
          <ListItem
            size="lg"
            title="Приём заказов"
            icon={
              <IconSquare tone="success">
                <CircleCheck size={20} />
              </IconSquare>
            }
            description={
              <>
                {status
                  .map((m) => labels[m.method].toLowerCase())
                  .join(" и ")
                  .replace(/^./, (c) => c.toUpperCase())}{" "}
                · <span className="text-status-success-foreground">принимаем</span>
              </>
            }
            onClick={data.canWrite ? begin : undefined}
          />
        </div>
        {form}
      </>
    );
  return (
    <>
      <Card className="sh-receiving-card flex flex-col gap-2 p-3! [&>*]:my-0!">
        <h2 className="text-title-3">Приём заказов</h2>
        {query.isPending && <p role="status">Загружаем состояние</p>}
        {query.isError && (
          <>
            <p className="text-small" role="alert">
              Не удалось загрузить состояние приёма
            </p>
            <Button full variant="secondary" onClick={() => void query.refetch()}>
              Повторить
            </Button>
          </>
        )}
        {data && !status.length && <p className="text-small text-muted-foreground">Способы получения не настроены</p>}
        <div
          className={`sh-method-grid grid grid-cols-2 gap-2 [&.one-method]:grid-cols-1 ${status.length === 1 ? "one-method" : ""}`}
        >
          {status.map(({ method, pause }) => (
            <div
              className={`sh-method flex min-w-0 flex-col gap-1 rounded-lg bg-input px-2 py-1.5 [&_h3]:flex [&_h3]:items-center [&_h3]:gap-1.5 [&.is-paused]:bg-status-warning max-[23.4375rem]:px-2.5 ${pause ? "is-paused" : ""}`}
              key={method}
            >
              <h3 className="text-label">
                {method === "delivery" ? <Bike size={16} /> : <Store size={16} />} {labels[method]}
              </h3>
              <StatusPill tone={data?.adminPaused ? "danger" : pause ? "warning" : "success"}>
                <span className="sh-method-status inline-flex items-center gap-1 wrap-anywhere [&_svg]:shrink-0">
                  {data?.adminPaused ? (
                    <TriangleAlert size={14} />
                  ) : pause ? (
                    <Clock3 size={14} />
                  ) : (
                    <CircleCheck size={14} />
                  )}
                  {data?.adminPaused
                    ? "Остановлено администратором"
                    : pause
                      ? `На паузе${pause.until && data ? ` до ${shopDateTime(pause.until, data.timeZone).time}` : ""}`
                      : "Принимаем"}
                </span>
              </StatusPill>
              {pause && data?.canWrite && !data.adminPaused && (
                <Button full variant="secondary" disabled={save.isPending} onClick={() => resume(method)}>
                  Возобновить
                </Button>
              )}
            </div>
          ))}
        </div>
        {data?.canWrite && !data.adminPaused && available.length > 0 && (
          <Button full variant="secondary" icon={<Pause size={16} />} disabled={save.isPending} onClick={begin}>
            Приостановить приём
          </Button>
        )}
        {!open && save.error && (
          <p role="alert" className="text-small">
            {save.error.message}
          </p>
        )}
        {!open && save.error && (
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Проверить состояние
          </Button>
        )}
      </Card>
      {form}
    </>
  );
}
