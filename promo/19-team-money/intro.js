// A question, then the decision the owner can make. Three marks recur with their roles.
function intro() {
  const graphic = (type, icon) => '<div class="disc ' + type + '">' + icons[icon] + "</div>";
  el("lead").innerHTML =
    '<div id="symbols">' +
    graphic("box", "Package") +
    graphic("cash", "ReceiptText") +
    graphic("boss", "UsersRound") +
    '<div id="shield">' +
    icons.ShieldCheck +
    "</div></div>" +
    '<div id="headline">В магазине есть<br><em>сотрудники?</em></div>' +
    '<div id="sub">Назначьте каждому роль<br>и решите, кому что доступно.</div>';
}
const panels = [
  // first frame, last frame, top, palette, icon, role, action, scope or limit
  [137, 270, 304, "box", "Package", "Сборщик", "Собирает заказы<br>и отвечает в чате", "Нет доступа к деньгам"],
  [
    276,
    406,
    184,
    "cash",
    "ReceiptText",
    "Бухгалтер",
    "Подтверждает оплаты<br>и оформляет возвраты",
    "Не может менять товары",
  ],
  [
    436,
    531,
    231,
    "adjust",
    "SlidersHorizontal",
    "Настройка вручную",
    "Например, откройте Диме<br>только раздел «Товары»",
  ],
  [
    534,
    660,
    231,
    "boss",
    "Store",
    "Управляющий",
    "Отвечает за заказы, товары,<br>деньги и настройки",
    "Ведёт магазин за вас",
  ],
  [669, 746, 1190, "key", "ShieldCheck", "Только владелец", "Приглашает сотрудников<br>и меняет их права"],
  [753, 851, 1224, "control", "History", "Вы контролируете", "В истории действий видно,<br>кто и что сделал"],
];
function makePanels() {
  el("cards").innerHTML = panels
    .map(
      ([a, b, y, type, icon, role, detail, limit], i) =>
        '<section class="panel ' +
        type +
        '" id="cap' +
        i +
        '" style="top:' +
        y +
        'px"><header><i>' +
        icons[icon] +
        "</i><strong>" +
        role +
        "</strong></header>" +
        '<div class="detail">' +
        detail +
        "</div>" +
        (limit
          ? '<div class="limit">' + (i === 3 ? icons.Check : icons.LockKeyhole) + "<span>" + limit + "</span></div>"
          : "") +
        "</section>",
    )
    .join("");
}
function graphics(n) {
  const lift = ease(n, 124, 138);
  show("lead", n < 138);
  if (n < 138) {
    style("lead", { opacity: 1 - lift, transform: "translateY(" + -155 * lift + "px)" });
    for (const [i, node] of [...el("symbols").children].entries()) {
      const s = [3, 5, -5, 10][i];
      const pop = 1 - (1 - clamp((n - s) / 13)) ** 3;
      const slide = 1 - ease(n, s, s + 14);
      node.style.opacity = pop;
      node.style.transform =
        "translate(" + [142, -142, 0, 0][i] * slide + "px," + 27 * slide + "px) scale(" + (0.75 + 0.25 * pop) + ")";
    }
    const up = 1 - ease(n, 10, 21);
    style("sub", { opacity: 1 - up, transform: "translateY(" + 43 * up + "px)" });
  }
  panels.forEach(([from, to], i) => {
    const isActive = n >= from && n < to;
    show("cap" + i, isActive);
    if (!isActive) return;
    const out = ease(n, to - 9, to),
      on = 1 - (1 - clamp((n - from) / 12)) ** 3;
    const sign = i >= 4 ? 1 : -1;
    style("cap" + i, {
      opacity: Math.min(on * 1.5, 1 - out),
      transform:
        "translateY(" + sign * (120 * (1 - on) + 90 * out) + "px) scale(" + (0.95 + 0.05 * on - 0.035 * out) + ")",
    });
  });
}
