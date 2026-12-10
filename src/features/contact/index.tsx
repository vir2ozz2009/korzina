import { lazy, Suspense, useState } from "react";
import { type ContactLoginMode, readTelegramAttempt, saveTelegramAttempt } from "../../shared/telegram-browser-attempt";
import type { Contact } from "./api";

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
