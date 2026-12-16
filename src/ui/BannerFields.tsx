import { Image } from "lucide-react";
import { useId, useState } from "react";
import { materialSwatchStyle } from "../shared/material-color";
import { BannerBackgroundPicker } from "./BannerBackgroundPicker";
import { bannerViewOf } from "./BannerCard";
import { Button } from "./Button";
import { Card } from "./Card";
import { ColorPicker } from "./ColorPicker";
import type { BannerView, MaterialVisual as Material } from "./material";

const choices: [BannerView, string][] = [
  ["side", "Фото сбоку"],
  ["full", "На весь баннер"],
  ["image", "Только фото"],
];
export function BannerFields({
  material: m,
  patch,
  onPhoto,
  onCrop,
  fits,
  error,
  count,
  photoError,
  autoColor,
  onColorInvalid,
  onPickerOpen,
}: {
  material: Material;
  patch: (p: Partial<Material>) => void;
  onPhoto: () => void;
  onCrop: () => void;
  fits: boolean;
  error: string;
  count: (s: string) => number;
  photoError: boolean;
  autoColor: string;
  onColorInvalid: (invalid: boolean) => void;
  onPickerOpen: (open: boolean) => void;
}) {
  const id = useId();
  const [picker, setPicker] = useState<"titleColor" | "textColor">();
  const view = bannerViewOf(m),
    imageOnly = view === "image";
  return (
    <>
      {m.photo && (
        <Card className="banner-view-field">
          <h2 className="text-title-3">Вид баннера</h2>
          <fieldset className="banner-views grid grid-cols-3 gap-2" aria-label="Вид баннера">
            {choices.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="banner-view-choice min-h-25 min-w-0 rounded-md border border-border bg-card p-1 text-center aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:p-[0.1875rem]"
                aria-pressed={view === value}
                onClick={() =>
                  patch({
                    bannerView: value,
                  })
                }
              >
                <span
                  className={`view-art view-${value} relative mb-2 block h-12 overflow-hidden rounded-sm ${value === "side" ? "bg-card" : "bg-input"}`}
                >
                  <img
                    className={`absolute object-cover ${value === "side" ? "inset-y-1 right-1 h-[calc(100%_-_0.5rem)] w-[44%] rounded-sm" : "inset-0 h-full w-full"}`}
                    src={m.photo}
                    alt=""
                  />
                  {value !== "image" && (
                    <span
                      className={`view-lines absolute left-2 h-2.5 border-y-[0.1875rem] ${value === "side" ? "bottom-[1.125rem] w-[35%] border-foreground" : "bottom-2.5 z-1 w-[48%] border-primary-foreground [filter:var(--material-view-shadow)]"}`}
                    />
                  )}
                </span>
                <span className="block min-h-8 text-small font-semibold">{label}</span>
              </button>
            ))}
          </fieldset>
          {view === "side" && (
            <BannerBackgroundPicker
              value={m.bannerBackground}
              onChange={(bannerBackground) => patch({ bannerBackground })}
            />
          )}
        </Card>
      )}
      <Card className="banner-photo-field">
        <h2 className="text-title-3">Фото</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Image size={18} />} name="photoId" onClick={onPhoto}>
            Загрузить фото
          </Button>
          {m.photo && (
            <Button variant="ghost" onClick={onCrop}>
              Изменить кадр
            </Button>
          )}
        </div>
        {imageOnly && <p className="text-small text-muted-foreground">Лучше широкое фото, примерно 2:1</p>}
        {m.photo && (
          <Button
            variant="ghost"
            onClick={() =>
              patch({
                photo: "",
                photoOrigin: "product",
              })
            }
          >
            Убрать фото
          </Button>
        )}
        {(error === "Добавьте фото" || (!m.photo && imageOnly)) && (
          <p role="alert" className="field-error text-small leading-5 text-status-danger-foreground">
            Добавьте фото
          </p>
        )}
        {photoError && (
          <p role="alert" className="field-error text-small leading-5 text-status-danger-foreground">
            Не удалось загрузить фото. Попробуйте ещё раз
          </p>
        )}
      </Card>
      {!imageOnly && (
        <Card className="banner-text-field bn-text-fields">
          {(["titleColor", "textColor"] as const).map((field, i) => {
            const text = i ? m.text : m.title;
            const limit = i ? 60 : 30;
            const label = i ? "Короткий текст" : "Заголовок";
            const fieldError =
              count(text) > limit
                ? `Не больше ${limit} символов`
                : !i && error === "Введите заголовок"
                  ? error
                  : undefined;
            return (
              <div key={field} className="bn-text-field">
                <div className="bn-label-row">
                  <label htmlFor={`${id}-${field}`}>{label}</label>
                  <button
                    type="button"
                    className="bn-color-trigger"
                    name={field}
                    aria-label={i ? "Цвет короткого текста" : "Цвет заголовка"}
                    onClick={() => {
                      onPickerOpen(true);
                      setPicker(field);
                    }}
                  >
                    <span className="bn-swatch" style={materialSwatchStyle(m[field] ?? autoColor)} />
                    <span>{m[field] ?? "Авто"}</span>
                  </button>
                </div>
                <textarea
                  id={`${id}-${field}`}
                  name={i ? "text" : "title"}
                  rows={i ? 2 : 1}
                  value={text}
                  aria-invalid={!!fieldError}
                  aria-describedby={`${id}-${field}-hint`}
                  onChange={(e) => patch({ [i ? "text" : "title"]: e.target.value })}
                />
                <small id={`${id}-${field}-hint`}>{fieldError ?? `${count(text)} / ${limit}`}</small>
              </div>
            );
          })}
          {!fits && (
            <p
              role="alert"
              className="field-error text-small leading-5 text-status-danger-foreground"
              id="banner-fit-error"
            >
              Текст не помещается — сократите
            </p>
          )}
        </Card>
      )}
      {picker && (
        <ColorPicker
          key={picker}
          title={picker === "titleColor" ? "Цвет заголовка" : "Цвет короткого текста"}
          value={m[picker] ?? null}
          auto={autoColor}
          onChange={(value) => patch({ [picker]: value })}
          onClose={() => {
            onPickerOpen(false);
            setPicker(undefined);
          }}
          onInvalid={onColorInvalid}
        />
      )}
    </>
  );
}
