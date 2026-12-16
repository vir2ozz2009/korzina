import { useBlocker } from "@tanstack/react-router";
import { useId, useState } from "react";
import { materialHueStyle, materialSwatchStyle } from "../shared/material-color";
import { Button } from "./Button";
import { Input } from "./Input";
import { Sheet } from "./Sheet";

function hsv(h: number, s: number, v: number) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))))
      .toString(16)
      .padStart(2, "0");
  };
  return ("#" + f(5) + f(3) + f(1)).toUpperCase();
}
function fromHex(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max === 0 ? 0 : d / max, max];
}
export function ColorPicker({
  title,
  value,
  auto,
  onChange,
  onClose,
  onInvalid,
}: {
  title: string;
  value: string | null;
  auto: string;
  onChange: (v: string | null) => void;
  onClose: () => void;
  onInvalid: (v: boolean) => void;
}) {
  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: () => {
      onInvalid(false);
      onClose();
      return true;
    },
  });
  const [buffer, setBuffer] = useState(value ?? auto);
  const [parts, setParts] = useState(fromHex(value ?? auto));

  const helpId = useId();
  const invalid = !/^#[0-9a-f]{6}$/i.test(buffer);
  const apply = (p: number[]) => {
    setParts(p);
    const c = hsv(p[0], p[1], p[2]);
    setBuffer(c);
    onInvalid(false);
    onChange(c);
  };
  function point(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    apply([
      parts[0],
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ]);
  }
  const close = () => {
    onInvalid(false);
    onClose();
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => {
        if (!o) close();
      }}
      title={title}
      form
    >
      <div className="bn-color-picker">
        <div className="bn-color-value">
          <span className="bn-swatch" style={materialSwatchStyle(value ?? auto)} />
          <strong>{value ?? "Авто"}</strong>
        </div>
        <p id={helpId} className="sr-only">
          Стрелки влево и вправо меняют насыщенность, вверх и вниз — яркость. Shift увеличивает шаг. Home и End —
          крайние значения насыщенности, Page Up и Page Down — яркости.
        </p>
        <div
          tabIndex={0}
          role="slider"
          aria-label="Насыщенность и яркость"
          aria-describedby={helpId}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(parts[1] * 100)}
          aria-valuetext={`Насыщенность ${Math.round(parts[1] * 100)}%, яркость ${Math.round(parts[2] * 100)}%`}
          className="bn-color-pad"
          onKeyDown={(e) => {
            const step = e.shiftKey ? 0.1 : 0.01;
            let [, s, v] = parts;
            switch (e.key) {
              case "ArrowLeft":
                s -= step;
                break;
              case "ArrowRight":
                s += step;
                break;
              case "ArrowUp":
                v += step;
                break;
              case "ArrowDown":
                v -= step;
                break;
              case "Home":
                s = 0;
                break;
              case "End":
                s = 1;
                break;
              case "PageUp":
                v = 1;
                break;
              case "PageDown":
                v = 0;
                break;
              default:
                return;
            }
            e.preventDefault();
            apply([parts[0], Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, v))]);
          }}
          style={materialHueStyle(parts[0])}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            point(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) point(e);
          }}
        >
          <span
            style={{
              left: parts[1] * 100 + "%",
              top: (1 - parts[2]) * 100 + "%",
            }}
          />
        </div>
        <label>
          Оттенок
          <input
            aria-label="Оттенок"
            type="range"
            min="0"
            max="359"
            value={parts[0]}
            className="bn-hue"
            onChange={(e) => apply([+e.target.value, parts[1], parts[2]])}
          />
        </label>
        <Input
          label="Код цвета"
          value={buffer}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          error={invalid ? "Введите цвет в формате #RRGGBB" : undefined}
          onChange={(e) => {
            const s = e.target.value;
            setBuffer(s);
            const valid = /^#[0-9a-f]{6}$/i.test(s);
            onInvalid(!valid);
            if (valid) {
              onChange(s.toUpperCase());
              setParts(fromHex(s));
            }
          }}
        />
        <Button
          full
          variant="secondary"
          onClick={() => {
            onChange(null);
            setBuffer(auto);
            setParts(fromHex(auto));
            onInvalid(false);
          }}
        >
          Авто
        </Button>
      </div>
    </Sheet>
  );
}
