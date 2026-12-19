// Two messages on the owner's lock screen. No account or external service is used.
const intro = `<div id="lock">
  <i class="wave violet"></i><i class="wave sky"></i><i class="wave indigo"></i>
  <div class="key">${path("M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 15v2", 25)}</div>
  <div id="clock">9:41</div>
  <div class="quick" id="lamp">${path("M7 2h10v5l-3 4v10h-4V11L7 7zM7 6h10M12 13v2", 24)}</div>
  <div class="quick" id="camera">${path("M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0", 26)}</div>
  </div>`;
const telegram =
  '<svg viewBox="0 0 32 32" width="22" height="22"><circle cx="16" cy="16" r="16" fill="#249FE2"/><path fill="white" d="M5.3 15.5 Q13 12.1 23.7 8 Q25 7.7 24.7 9.9 L22 23.7 C21.8 25 21.1 25.1 20.2 24.5 L13 19.3 Q12 18.7 13.1 17.8 L20.2 11.3 L11.2 17.2 Q10.4 17.9 9.4 17.6 L5.1 16.3 Z"/></svg>';
function notice(id, text, time) {
  return (
    '<section class="notice" id="' +
    id +
    '"><div class="avatar">О' +
    telegram +
    '</div><div class="copy"><strong>Ольга · сборщик</strong><p>' +
    text +
    "</p></div><small>" +
    time +
    "</small></section>"
  );
}
function createIntro() {
  phone("chat", intro);
  el("chat").insertAdjacentHTML(
    "beforeend",
    notice("request", "Марина, жду заказы<br>на сборку", "9:40") +
      notice("access", "Может, дашь мне доступ?<br>Тогда не придётся<br>пересылать каждый заказ", "9:41"),
  );
}
function opening(n) {
  const arrival = ease(n, 46, 56);
  const zoom = ease(n, -16, 0) - ease(n, 123, 138);
  style("request", {
    transform: "translateY(" + 161 * arrival + "px) scale(" + (1 + 0.15 * zoom * (1 - arrival)) + ")",
  });
  style("access", {
    opacity: clamp((n - 54) / 7),
    transform:
      "translateY(" +
      -28 * (1 - ease(n, 53, 65)) +
      "px) scale(" +
      (0.96 + ease(n, 53, 65) * (0.04 + 0.15 * zoom)) +
      ")",
  });
}
