import { useRef, useState } from "react";
import { Screen } from "../../../app/shell/Screen";
import { broadcastSession, clearBroadcastSession } from "../../../shared/broadcast-drafts";
import { defaultShopTimeZone } from "../../../shared/datetime";
import { HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { DialogContent } from "../../../ui/DialogContent";
import { Header } from "../../../ui/Header";
import { StickyFooter } from "../../../ui/StickyFooter";
import { CabinetLogin, useCabinet, useCatalogNav } from "../../seller";
import { useComposer } from "../useComposer";
import { BroadcastForm } from "./BroadcastForm";
import { BroadcastHistory } from "./BroadcastHistory";
import { BroadcastPhoto } from "./BroadcastPhoto";
import { ProductPicker } from "./ProductPicker";
export function BroadcastScreen() {
  const nav = useCatalogNav(),
    store = nav.params.get("store") ?? undefined,
    cabinet = useCabinet(store),
    current = cabinet.data?.current;
  const tried = useRef(false);
  const login = cabinet.error instanceof HttpError && cabinet.error.status === 401;
  if (!current || cabinet.error)
    return (
      <Screen
        template="form"
        header={<Header title={login ? "Вход" : "Рассылка"} />}
        state={login ? undefined : { query: { ...cabinet, data: cabinet.data ? [] : undefined } }}
      >
        {login && <CabinetLogin store={store} ready={() => void cabinet.refetch()} automaticLoginAttempted={tried} />}
      </Screen>
    );
  if (current.role !== "owner" && !current.permissions.includes("publish")) {
    clearBroadcastSession();
    return (
      <Screen template="form" header={<Header title="Рассылка" onBack={() => nav.leave("/seller/promotions")} />}>
        <Card>Недостаточно прав</Card>
      </Screen>
    );
  }
  const identity = `${current.slug}:${cabinet.data?.telegramId ?? ""}`;
  broadcastSession(identity);
  return (
    <BroadcastWorkspace
      key={identity}
      store={current.slug}
      identity={identity}
      zone={current.timeZone ?? defaultShopTimeZone}
    />
  );
}
function BroadcastWorkspace({ store, identity, zone }: { store: string; identity: string; zone: string }) {
  const nav = useCatalogNav(store),
    composer = useComposer(store, identity);
  const [uploading, setUploading] = useState(false);
  const state = composer.query.data;
  const denied = composer.query.error instanceof HttpError && [401, 403].includes(composer.query.error.status);
  const noBot = !!state && !state.botUrl;
  const sendDisabled =
    composer.blocked || noBot || !state?.total || composer.query.isError || composer.busy || uploading || state.active;
  const photo = (
    <BroadcastPhoto
      key={composer.photoVersion}
      store={store}
      photoId={composer.input.photoId}
      disabled={composer.busy || composer.uncertain}
      setPhoto={(id) => {
        if (id !== composer.input.photoId) composer.set({ ...composer.input, photoId: id });
      }}
      uploading={setUploading}
    />
  );
  return (
    <div
      className="r7-production r7-broadcast r7-broadcast-space b144-app w-full max-w-(--content-max) mx-auto min-h-dvh b144-canvas w-full min-h-dvh bg-background"
      data-screen="broadcast"
    >
      <Screen template="form" header={<Header title="Рассылка" onBack={() => nav.leave("/seller/promotions")} />}>
        {denied ? (
          <Card>Недостаточно прав</Card>
        ) : (
          <>
            <BroadcastForm
              {...composer}
              locked={composer.busy || composer.uncertain}
              set={composer.set}
              pick={() => composer.setSheet(true)}
              photo={photo}
              disabled={composer.blocked || noBot || composer.busy || composer.uncertain || uploading}
              test={() => void composer.run(true)}
              botUrl={state?.botUrl}
            />
            {composer.notice && (
              <p
                role="status"
                className="b144-notice wrap-anywhere rounded-md bg-inverse px-4 py-3 text-label text-inverse-foreground"
              >
                {composer.notice}
              </p>
            )}
            {noBot && (
              <Card>
                <p>Бот магазина не подключён</p>
              </Card>
            )}
            {state?.total === 0 && state.botUrl && (
              <Card>
                <p>Пока некому отправлять</p>
              </Card>
            )}
            {composer.query.isPending && (
              <Card>
                <p role="status">Загружаем число покупателей…</p>
                <div className="b144-skeleton h-5 w-[65%] rounded-sm bg-input" />
              </Card>
            )}
            {composer.query.isError && (
              <Card>
                <p role="alert">Не удалось загрузить.</p>
                <Button variant="secondary" onClick={() => void composer.query.refetch()}>
                  Повторить
                </Button>
              </Card>
            )}
            {state?.active && (
              <Card>
                <p role="status">Рассылка отправляется</p>
              </Card>
            )}
            {composer.error && (
              <p role="alert" className="text-small text-status-danger-foreground">
                {composer.error}
              </p>
            )}
            <BroadcastHistory
              rows={state?.rows ?? []}
              historyRef={composer.historyRef}
              remove={composer.requestDelete}
              zone={zone}
            />
            <StickyFooter floating>
              <Button full size="lg" className="shadow-float" disabled={sendDisabled} onClick={composer.requestSend}>
                {state?.active
                  ? "Рассылка отправляется"
                  : !state || composer.query.isError
                    ? "Отправить покупателям"
                    : `Отправить ${state.total} покупателям`}
              </Button>
            </StickyFooter>
            <ProductPicker
              store={store}
              identity={identity}
              open={composer.sheet}
              close={() => composer.setSheet(false)}
              selected={composer.input.productId}
              choose={composer.choose}
              returnFocus={composer.pickerTrigger}
            />
            <DialogContent
              open={!!composer.dialog}
              onOpenChange={(open) => {
                if (!open) composer.setDialog("");
              }}
              title={
                composer.dialog === "send"
                  ? `Отправить ${state?.total ?? 0} покупателям?`
                  : composer.dialog === "delete"
                    ? "Удалить у всех?"
                    : "Заменить сообщение?"
              }
              description={
                composer.dialog === "send"
                  ? "Покупатели получат это сообщение от бота магазина."
                  : composer.dialog === "delete"
                    ? "Уберём сообщение там, где Telegram позволяет."
                    : "Набранный текст заменится сообщением об акции."
              }
              confirm={composer.dialog === "send" ? "Отправить" : composer.dialog === "delete" ? "Удалить" : "Заменить"}
              cancel={composer.dialog === "replace" ? "Оставить" : "Отмена"}
              onConfirm={composer.confirm}
              loading={composer.busy}
            />
          </>
        )}
      </Screen>
    </div>
  );
}
