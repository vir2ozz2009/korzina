export function animateDone(root: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !root.animate) return;
  const animations: Animation[] = [];
  const play = (element: Element | null, frames: Keyframe[], duration: number, delay = 0) => {
    if (element) animations.push(element.animate(frames, { duration, delay, easing: "ease-out", fill: "both" }));
  };
  const draw = [
    { strokeDasharray: "1", strokeDashoffset: "1" },
    { strokeDasharray: "1", strokeDashoffset: "0" },
  ];
  play(root.querySelector(".r1-check-circle"), draw, 600);
  play(root.querySelector(".r1-check-tick"), draw, 300, 600);
  const photoDelays = [800, 900, 1000, 1100];
  root.querySelectorAll(".r1-done-photo").forEach((photo, index) => {
    play(photo, [{ opacity: 0 }, { opacity: 1 }], 100, photoDelays[index] ?? 1100);
  });
  for (const part of root.querySelectorAll(".r1-done-intro,.r1-done-details"))
    play(
      part,
      [
        { opacity: 0, transform: "translateY(0.5rem)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      300,
      900,
    );
  return () => {
    for (const animation of animations) animation.cancel();
  };
}
