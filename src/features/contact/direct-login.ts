import { telegramLaunch } from "../../app/telegram/launch";
import { buyerSessionEpoch } from "../../shared/buyer-session-epoch";
import { type ContactLoginMode, saveTelegramAttempt, telegramReturnPath } from "../../shared/telegram-browser-attempt";
import { startBrowserLogin } from "./telegram-login";

export function createContactOpening(mode: ContactLoginMode, watchOrder?: number) {
  const context = `${telegramReturnPath()}:${buyerSessionEpoch()}`;
  const controller = new AbortController();
  const result = (async () => {
    const attempt = await startBrowserLogin(controller.signal, watchOrder);
    if (controller.signal.aborted || context !== `${telegramReturnPath()}:${buyerSessionEpoch()}`)
      throw new DOMException("Отменено", "AbortError");
    saveTelegramAttempt("contact", { ...attempt, mode });
    return attempt;
  })();
  // The sheet is lazy; attach a rejection handler before React loads it.
  void result.catch(() => {});
  const current = {
    context,
    result,
    cancel: () => {
      controller.abort();
      if (opening === current) opening = undefined;
    },
  };
  return current;
}
let opening: ReturnType<typeof createContactOpening> | undefined;
export function startContactLogin(mode: ContactLoginMode = "telegram", watchOrder?: number) {
  if (telegramLaunch || mode === "phone") return;
  if (opening?.context === `${telegramReturnPath()}:${buyerSessionEpoch()}`) return;
  opening?.cancel();
  saveTelegramAttempt("contact");
  opening = createContactOpening(mode, watchOrder);
}
export function takeContactOpening() {
  const current = opening;
  return current;
}
