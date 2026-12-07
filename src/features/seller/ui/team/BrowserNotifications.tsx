import { useEffect, useState } from "react";
import { Button } from "../../../../ui/Button";
import { Card } from "../../../../ui/Card";
import { Checkbox } from "../../../../ui/Checkbox";
import {
  browserPermission,
  browserSettingsEvent,
  browserSound,
  enableBrowserSound,
  setBrowserSound,
  soundLocked,
} from "../../browser-notifications";
export function BrowserNotifications({ store, account }: { store: string; account: string }) {
  const [permission, setPermission] = useState(browserPermission),
    [sound, setSound] = useState(() => browserSound(store, account)),
    [locked, setLocked] = useState(soundLocked),
    [requesting, setRequesting] = useState(false),
    [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => {
      setPermission(browserPermission());
      setSound(browserSound(store, account));
      setLocked(soundLocked());
      setOnline(navigator.onLine);
    };
    window.addEventListener(browserSettingsEvent, update);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(browserSettingsEvent, update);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("storage", update);
    };
  }, [store, account]);
  async function request() {
    if (permission !== "default" || requesting) return;
    setRequesting(true);
    try {
      await Notification.requestPermission();
    } finally {
      setPermission(browserPermission());
      setRequesting(false);
    }
  }
  return (
    <Card className="browser-notifications">
      <h2 className="text-title-3">В этом браузере</h2>
      <Checkbox
        label="Звук новых заказов и чеков"
        checked={sound}
        disabled={!online}
        onChange={(e) => {
          setBrowserSound(store, account, e.target.checked);
          setSound(e.target.checked);
          if (e.target.checked) void enableBrowserSound();
        }}
      />
      {sound && locked && (
        <Button variant="secondary" full disabled={!online} onClick={() => void enableBrowserSound()}>
          Нажмите, чтобы включить звук
        </Button>
      )}
      <div className="border-t border-border pt-3 space-y-3" aria-live="polite">
        {permission === "default" && (
          <Button full variant="secondary" disabled={!online} loading={requesting} onClick={() => void request()}>
            Разрешить уведомления
          </Button>
        )}
        {permission === "granted" && <p className="text-label">Уведомления разрешены</p>}
        {permission === "denied" && (
          <>
            <p className="text-label">Уведомления запрещены в браузере</p>
            <p className="text-small text-muted-foreground">Измените разрешение в настройках браузера.</p>
          </>
        )}
        {permission === "unsupported" && <p className="text-label">Браузер не поддерживает уведомления</p>}
        <p className="text-small text-muted-foreground">Уведомления работают, пока кабинет открыт.</p>
      </div>
      {!online && (
        <p role="status" className="text-small">
          Нет сети. Настройки недоступны.
        </p>
      )}
    </Card>
  );
}
