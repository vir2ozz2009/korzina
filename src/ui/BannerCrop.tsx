import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { bannerPhotoSize, pictureGeometry } from "../shared/material-art";
import { bannerViewOf } from "./BannerCard";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import type { MaterialVisual as Material } from "./material";
import { StickyFooter } from "./StickyFooter";
import { useMaterialProfile } from "./useMaterialProfile";
export function BannerCrop({
  material: m,
  frameWidth,
  onDone,
  onCancel,
}: {
  material: Material;
  frameWidth: number;
  onDone: (crop: Material["crop"]) => void;
  onCancel: () => void;
}) {
  const [crop, setCrop] = useState({
    ...m.crop,
    scale: m.crop.scale || 1,
  });
  const side = bannerViewOf(m) === "side";
  const photoSize = bannerPhotoSize(frameWidth, side);
  const [width, setWidth] = useState(photoSize.width);
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(
    new Map<
      number,
      {
        x: number;
        y: number;
      }
    >(),
  );
  const previous = useRef<{
    x: number;
    y: number;
    distance: number;
  } | null>(null);
  const p = useMaterialProfile(m.photo, m.photoProfile),
    g = pictureGeometry(width, photoSize.height, p, crop);
  useLayoutEffect(() => {
    const read = () => setWidth(frame.current?.clientWidth || photoSize.width);
    const observer = new ResizeObserver(read);
    if (frame.current) observer.observe(frame.current);
    read();
    return () => observer.disconnect();
  }, [photoSize.width]);
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const zoom = (n: number) =>
    setCrop((c) => ({
      ...c,
      scale: Math.min(3, Math.max(1, n)),
    }));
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
      <p className="text-meta text-muted-foreground">Двигайте фото пальцем, увеличивайте щипком</p>
      <div
        ref={frame}
        className="banner-crop-surface relative touch-none overflow-hidden rounded-xl bg-input after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:border-2 after:border-primary"
        style={{
          width: photoSize.width,
          height: photoSize.height,
          maxWidth: "100%",
          margin: "0 auto",
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
          });
          previous.current = sample();
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
          });
          const next = sample(),
            old = previous.current;
          if (next && old) {
            if (next.distance && old.distance) {
              zoom((crop.scale * next.distance) / old.distance);
            } else {
              setCrop((c) => ({
                ...c,
                x: g.width > width ? clamp(c.x - (next.x - old.x) / (g.width - width)) : 0.5,
                y: g.height > photoSize.height ? clamp(c.y - (next.y - old.y) / (g.height - photoSize.height)) : 0.5,
              }));
            }
          }
          previous.current = next;
        }}
        onPointerUp={(e) => stop(e.pointerId)}
        onPointerCancel={(e) => stop(e.pointerId)}
        onLostPointerCapture={(e) => stop(e.pointerId)}
      >
        <img
          className="pointer-events-none absolute max-h-none max-w-none select-none"
          src={m.photo}
          alt="Кадр баннера"
          draggable={false}
          style={{
            width: g.width,
            height: g.height,
            left: g.left,
            top: g.top,
          }}
        />
        {bannerViewOf(m) === "full" && (
          <div className="banner-crop-zone pointer-events-none absolute right-2 bottom-2 left-2 rounded-sm border border-dashed border-primary-foreground bg-foreground/20 px-3 py-4 text-left text-material-banner leading-5 text-primary-foreground [text-shadow:var(--material-banner-shadow)]">
            здесь будет текст
          </div>
        )}
      </div>
      <fieldset className="crop-accessible flex flex-wrap justify-center gap-2" aria-label="Переместить фото">
        <IconButton
          aria-label="Сдвинуть фото влево"
          onClick={() =>
            setCrop((c) => ({
              ...c,
              x: clamp(c.x + 0.08),
            }))
          }
        >
          <ArrowLeft size={20} />
        </IconButton>
        <IconButton
          aria-label="Сдвинуть фото вправо"
          onClick={() =>
            setCrop((c) => ({
              ...c,
              x: clamp(c.x - 0.08),
            }))
          }
        >
          <ArrowRight size={20} />
        </IconButton>
        <IconButton
          aria-label="Сдвинуть фото вверх"
          onClick={() =>
            setCrop((c) => ({
              ...c,
              y: clamp(c.y + 0.08),
            }))
          }
        >
          <ArrowUp size={20} />
        </IconButton>
        <IconButton
          aria-label="Сдвинуть фото вниз"
          onClick={() =>
            setCrop((c) => ({
              ...c,
              y: clamp(c.y - 0.08),
            }))
          }
        >
          <ArrowDown size={20} />
        </IconButton>
      </fieldset>
      <fieldset className="crop-accessible flex flex-wrap justify-center gap-2" aria-label="Масштаб">
        <IconButton aria-label="Уменьшить фото" disabled={crop.scale <= 1} onClick={() => zoom(crop.scale - 0.1)}>
          <Minus size={20} />
        </IconButton>
        <output className="self-center text-label">{Math.round(crop.scale * 100)}%</output>
        <IconButton aria-label="Увеличить фото" disabled={crop.scale >= 3} onClick={() => zoom(crop.scale + 0.1)}>
          <Plus size={20} />
        </IconButton>
      </fieldset>
      <Button
        full
        variant="secondary"
        onClick={() =>
          setCrop({
            x: 0.5,
            y: 0.5,
            scale: 1,
          })
        }
      >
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
