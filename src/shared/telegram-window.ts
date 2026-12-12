// Reserve the browsing context inside the original click, before any network request.
export function telegramWindow() {
  const popup = window.open("about:blank", "_blank");
  if (!popup) throw new Error("Не удалось открыть Telegram. Разрешите открытие окна и повторите вход.");
  popup.opener = null;
  popup.document.title = "Вход через Telegram";
  const text = popup.document.createElement("p");
  text.textContent = "Открываем Telegram…";
  const back = popup.document.createElement("a");
  back.href = location.href;
  back.textContent = "Вернуться в магазин";
  popup.document.body.appendChild(text);
  popup.document.body.appendChild(back);
  return {
    open(url: string) {
      if (!popup.closed) popup.location.replace(url);
      else throw new Error("Окно входа закрыто. Повторите вход.");
    },
    close() {
      if (!popup.closed) popup.close();
    },
  };
}
