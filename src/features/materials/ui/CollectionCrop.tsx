import { useState } from "react";
import type { MaterialDraft } from "../../../shared/contracts/materials";
import { Button } from "../../../ui/Button";
export function CollectionCrop({
  src,
  crop,
  onDone,
  onCancel,
}: {
  src: string;
  crop: MaterialDraft["crop"];
  onDone: (crop: MaterialDraft["crop"]) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(crop);
  return (
    <div className="space-y-3">
      <p className="text-meta text-muted-foreground">Перетащите рамку, чтобы выбрать видимую часть фото</p>
      <div
        className="mx-auto aspect-[3/4] w-60 max-w-full touch-none overflow-hidden rounded-lg border-2 border-primary"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            const b = e.currentTarget.getBoundingClientRect();
            setValue({
              ...value,
              x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)),
              y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)),
            });
          }
        }}
      >
        <img
          src={src}
          alt="Кадр подборки"
          className="h-full w-full object-cover"
          style={{ objectPosition: `${value.x / 0.01}% ${value.y / 0.01}%` }}
        />
      </div>
      <label className="block text-label">
        По горизонтали
        <input
          aria-label="Положение по горизонтали"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={value.x}
          onChange={(e) => setValue({ ...value, x: Number(e.target.value) })}
        />
      </label>
      <label className="block text-label">
        По вертикали
        <input
          aria-label="Положение по вертикали"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={value.y}
          onChange={(e) => setValue({ ...value, y: Number(e.target.value) })}
        />
      </label>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Отмена
        </Button>
        <Button onClick={() => onDone(value)}>Готово</Button>
      </div>
    </div>
  );
}
