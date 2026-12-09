import { Minus, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { pictureGeometry } from "../../../shared/material-art";
import { Button } from "../../../ui/Button";
import { CollectionCard } from "../../../ui/CollectionCard";
import { IconButton } from "../../../ui/IconButton";
import type { MaterialVisual } from "../../../ui/material";
import { StickyFooter } from "../../../ui/StickyFooter";
import { useMaterialProfile } from "../../../ui/useMaterialProfile";

const WIDTH = 240,
  HEIGHT = 320;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const percent = new Intl.NumberFormat("ru-RU", { style: "percent", maximumFractionDigits: 0 });

// The frame shows the real CollectionCard, so the editor and the storefront use one geometry.
export function CollectionCrop({
  material: m,
  onDone,
  onCancel,
}: {
  material: MaterialVisual;
  onDone: (crop: MaterialVisual["crop"]) => void;
  onCancel: () => void;
}) {
  const [crop, setCrop] = useState({ ...m.crop, scale: m.crop.scale || 1 });
  const info = useMaterialProfile(m.photo, m.photoProfile);
  const uniform = info.deviation <= 18;
  // Pixels the photo can travel inside the frame on each axis at the current zoom.
  const g = pictureGeometry(WIDTH, HEIGHT, info, crop);
  const range = uniform
    ? { x: (crop.scale - 1) * WIDTH, y: (crop.scale - 1) * HEIGHT * 0.7 }
    : { x: g.width - WIDTH, y: g.height - HEIGHT };
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const previous = useRef<{ x: number; y: number; distance: number } | null>(null);
  const zoom = (update: (scale: number) => number) =>
    setCrop((c) => ({ ...c, scale: Math.min(3, Math.max(0.1, update(c.scale))) }));
  const sample = () => {
    const list = [...pointers.current.values()];
    if (!list.length) return null;
    return {
      x: list.reduce((s, v) => s + v.x, 0) / list.length,
      y: list.reduce((s, v) => s + v.y, 0) / list.length,
      distance: list.length === 2 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0,
    };
  };
  const stop = (id: number) => {
    pointers.current.delete(id);
    previous.current = sample();
  };
  return (
    <div className="space-y-4">
      <p className="text-meta text-muted-foreground">Двигайте фото пальцем, увеличивайте щипком или кнопками</p>
      <div className="relative mx-auto" style={{ width: WIDTH, maxWidth: "100%" }}>
        <CollectionCard material={{ ...m, crop }} />
        <div
          className="collection-crop-surface absolute inset-x-0 top-0 aspect-[3/4] cursor-grab touch-none rounded-md border-2 border-primary active:cursor-grabbing"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            previous.current = sample();
          }}
          onPointerMove={(e) => {
            if (!pointers.current.has(e.pointerId)) return;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const next = sample(),
              old = previous.current;
            if (next && old) {
              if (next.distance && old.distance) zoom((scale) => (scale * next.distance) / old.distance);
              else
                setCrop((c) => ({
                  ...c,
                  x: range.x !== 0 ? clamp(c.x - (next.x - old.x) / range.x) : c.x,
                  y: range.y !== 0 ? clamp(c.y - (next.y - old.y) / range.y) : c.y,
                }));
            }
            previous.current = next;
          }}
          onPointerUp={(e) => stop(e.pointerId)}
          onPointerCancel={(e) => stop(e.pointerId)}
          onLostPointerCapture={(e) => stop(e.pointerId)}
        />
      </div>
      <fieldset className="crop-accessible flex flex-wrap justify-center gap-2" aria-label="Масштаб">
        <IconButton
          aria-label="Уменьшить фото"
          disabled={crop.scale <= 0.1}
          onClick={() => zoom((scale) => scale - 0.1)}
        >
          <Minus size={20} />
        </IconButton>
        <output className="self-center text-label">{percent.format(crop.scale)}</output>
        <IconButton aria-label="Увеличить фото" disabled={crop.scale >= 3} onClick={() => zoom((scale) => scale + 0.1)}>
          <Plus size={20} />
        </IconButton>
      </fieldset>
      <Button full variant="secondary" onClick={() => setCrop({ x: 0.5, y: 0.5, scale: 1 })}>
        По центру
      </Button>
      <StickyFooter>
        <div className="flex gap-2">
          <Button className="flex-1 px-3" variant="secondary" onClick={onCancel}>
            Отмена
          </Button>
          <Button className="flex-1 px-3" onClick={() => onDone(crop)}>
            Готово
          </Button>
        </div>
      </StickyFooter>
    </div>
  );
}
