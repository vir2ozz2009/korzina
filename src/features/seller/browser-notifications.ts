import { telegramLaunch } from "../../app/telegram/launch";
export const browserSettingsEvent = "korzina:browser-notifications";
let audio: AudioContext | undefined;
export function soundKey(store: string, account: string) {
  return `korzina:notification-sound:${account}:${store}`;
}
export function browserSound(store: string, account: string) {
  try {
    return localStorage.getItem(soundKey(store, account)) !== "off";
  } catch {
    return true;
  }
}
export function setBrowserSound(store: string, account: string, sound: boolean) {
  try {
    localStorage.setItem(soundKey(store, account), sound ? "on" : "off");
  } catch {
    /* Local storage may be unavailable. */
  }
  window.dispatchEvent(new Event(browserSettingsEvent));
}
export function browserPermission() {
  return telegramLaunch || typeof Notification !== "function" ? "unsupported" : Notification.permission;
}
export function soundLocked() {
  return !!audio && audio.state !== "running";
}
export async function enableBrowserSound() {
  try {
    audio ??= new AudioContext();
    await audio.resume();
  } catch {
    /* The settings keep the explicit unlock action. */
  }
  window.dispatchEvent(new Event(browserSettingsEvent));
}
export function browserAlert(
  store: string,
  account: string,
  shop: string,
  event: { id: string; kind: string; number: number },
) {
  const sound = browserSound(store, account),
    hidden = document.visibilityState !== "visible";
  const url = new URL(`/seller/orders/${event.number}`, location.origin);
  url.searchParams.set("shop", store);
  url.searchParams.set("store", store);
  if (event.kind === "receipt") url.searchParams.set("action", "receipt");
  if (hidden && browserPermission() === "granted") {
    const notification = new Notification(
      `${shop} · ${event.kind === "new" ? "новый заказ" : "новый чек по заказу"} №${event.number}`,
      { tag: event.id, silent: !sound },
    );
    notification.onclick = () => {
      notification.close();
      window.focus();
      location.assign(url.href);
    };
    return;
  }
  if (!sound) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") {
      window.dispatchEvent(new Event(browserSettingsEvent));
      return;
    }
    const tone = audio.createOscillator(),
      gain = audio.createGain();
    tone.connect(gain);
    gain.connect(audio.destination);
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0.07, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
    tone.start();
    tone.stop(audio.currentTime + 0.2);
  } catch {
    /* Orders continue without audio support. */
  }
}
