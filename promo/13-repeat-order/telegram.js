// Telegram preview with a local, non-interactive bot message.
const wallpaper =
  '<svg id="doodles" width="390" height="844" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">' +
  '<defs><pattern id="paper" width="157" height="169" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">' +
  '<path d="M10 20L38 9l-7 26-10-9-4 4 1-7 14-10-17 8Z M118 28q-13-12-20-2-6 11 18 21 20-10 17-19-4-10-15 0Z M56 42q8 3 6 10 4-8 11-8-8-4-7-11-3 9-10 9Z M80 122q16-16 24 2l-8 16-21-5Z M81 126l2 8m6-10 1 11m8-9-3 9M78 128q-10-5-16 7l13 3m28-11q12-2 11 10l-14 2"/>' +
  '<path d="M22 87q-7-10-10-6t11 8q-1-11 6-11t-7 11m-9 2 19-6 2 7-19 6zM17 98l4 12 16-5-4-12m-11-4 6 18M132 105q8 2 8 10 2-9 9-9-8-3-8-10-3 8-9 9ZM73 66q-14-10-17 4-1 6 17 19 16-11 16-18-2-14-16-5Z M19 143q-3-13 6-11t6 11q-3 8-9 10m-4-14 11-3 M43 114l5-1m-3-2 1 5 M56 12l4 5m-6 0 6-5 M124 145l4-2m-3-1 1 4"/>' +
  '<circle cx="40" cy="53" r="3"/><circle cx="134" cy="65" r="6"/><circle cx="86" cy="13" r="3"/><circle cx="135" cy="153" r="3"/><circle cx="55" cy="151" r="2"/><circle cx="99" cy="97" r="2"/>' +
  '</pattern></defs><rect width="390" height="844" stroke="none" fill="url(#paper)"/></svg>';

const chat =
  '<section id="chat">' +
  wallpaper +
  '<header><div class="back">' +
  path("M15 4 7 12l8 8", 27) +
  'Назад</div><b>Лавка у Марины</b><small>бот</small><img alt="" class="avatar" src="assets/mark.png"></header>' +
  '<div id="post"><div class="date">2 января</div>' +
  '<div class="message">Вы заказывали 26 декабря: хлеб на закваске, молоко 3,2%, гранола — 859 ₽<strong>Скидка 5% до 8 января</strong><time>10:00</time></div>' +
  '<div class="reply" id="reminder">Повторить заказ</div><div class="reply">Больше не напоминать</div></div>' +
  '<div class="composer">' +
  path("M8 12l7-7q5-3 6 1q1 2-2 5l-8 8q-6 6-9 0q-2-4 2-8l9-9M7 15l9-9") +
  "<div>Сообщение</div>" +
  path("M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM5 10a7 7 0 0 0 14 0M12 17v5") +
  "</div></section>";
