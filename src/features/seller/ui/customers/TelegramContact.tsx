export function TelegramContact({ username }: { username: string | null | undefined }) {
  if (!username || !/^[A-Za-z0-9_]{1,32}$/u.test(username)) return null;
  const href = `https://t.me/${username}`;
  return (
    <a
      href={href}
      className="inline-flex min-h-11 items-center text-primary-text wrap-anywhere"
      onClick={(event) => {
        const app = window.Telegram?.WebApp;
        if (app?.initData && app.openTelegramLink) {
          event.preventDefault();
          app.openTelegramLink(href);
        }
      }}
    >
      @{username}
    </a>
  );
}
