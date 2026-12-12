import { lazy, Suspense, useState } from "react";
import { type ContactLoginMode, readTelegramAttempt, saveTelegramAttempt } from "../../shared/telegram-browser-attempt";
import { EmptyState } from "../../ui/EmptyState";
import type { Contact } from "./api";
import { startContactLogin } from "./direct-login";

const Sheet = lazy(() => import("./ContactSheet").then((module) => ({ default: module.ContactSheet })));

export function ContactSheet({
  mode,
  close,
  watchOrder,
  autoStart,
}: {
  mode: ContactLoginMode | undefined;
  close: () => void;
  watchOrder?: number;
  autoStart?: boolean;
}) {
  const [resume, setResume] = useState(() => readTelegramAttempt("contact"));
  const activeMode = mode ?? resume?.mode;
  if (!activeMode) return null;
  return (
    <Suspense fallback={null}>
      <Sheet
        mode={activeMode}
        autoStart={autoStart}
        watchOrder={watchOrder}
        resume={resume}
        close={() => {
          saveTelegramAttempt("contact");
          setResume(undefined);
          close();
        }}
      />
    </Suspense>
  );
}

export { useContact } from "./api";

const PhoneContent = lazy(() => import("./PhoneForm").then((module) => ({ default: module.PhoneForm })));
export function PhoneForm(props: { contact: Contact; close: () => void }) {
  return (
    <Suspense fallback={null}>
      <PhoneContent {...props} />
    </Suspense>
  );
}

export { startContactLogin } from "./direct-login";
export function PhoneExit() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="b1-phone-exit" onClick={() => setOpen(true)}>
        У меня нет Telegram
      </button>
      {open && <ContactSheet mode="phone" close={() => setOpen(false)} />}
    </>
  );
}

export function LoginRequired({ retry }: { retry: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <EmptyState
        title="Войдите в магазин"
        action="Войти"
        onAction={() => {
          startContactLogin();
          setOpen(true);
        }}
      />
      <PhoneExit />
      <ContactSheet
        mode={open ? "telegram" : undefined}
        close={() => {
          setOpen(false);
          retry();
        }}
      />
    </>
  );
}
