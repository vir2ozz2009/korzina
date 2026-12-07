export async function shareProduct(id: string, name: string, toast: (text: string) => void) {
  const url = new URL(`/p/${encodeURIComponent(id)}`, window.location.origin);
  const shop = new URLSearchParams(window.location.search).get("shop");
  if (shop) url.searchParams.set("shop", shop);
  const telegram = window.Telegram?.WebApp as { openTelegramLink?: (url: string) => void } | undefined;
  if (telegram?.openTelegramLink) {
    const shareUrl = new URL("https://t.me/share/url");
    shareUrl.searchParams.set("url", url.href);
    telegram.openTelegramLink(shareUrl.href);
    return;
  }
  try {
    if (navigator.share) await navigator.share({ title: name, url: url.href });
    else {
      await navigator.clipboard.writeText(url.href);
      toast("Ссылка скопирована");
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) toast("Не удалось поделиться ссылкой");
  }
}
