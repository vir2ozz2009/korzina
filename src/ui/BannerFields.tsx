import { Image } from "lucide-react";
import { viewShadeStyle } from "../shared/material-art";
import { BannerBackgroundPicker } from "./BannerBackgroundPicker";
import { bannerViewOf } from "./BannerCard";
import { Button } from "./Button";
import { Card } from "./Card";
import { Input } from "./Input";
import type { BannerView, MaterialVisual as Material } from "./material";
import { TextArea } from "./TextArea";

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
}: {
  material: Material;
  patch: (p: Partial<Material>) => void;
  onPhoto: () => void;
  onCrop: () => void;
  fits: boolean;
  error: string;
  count: (s: string) => number;
  photoError: boolean;
}) {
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
                  {value === "full" && <span className="absolute inset-0" style={viewShadeStyle()} />}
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
        <Card className="banner-text-field">
          <Input
            name="title"
            label="Заголовок"
            value={m.title}
            onChange={(e) =>
              patch({
                title: e.target.value,
              })
            }
            hint={`${count(m.title)} / 30`}
            error={count(m.title) > 30 ? "Не больше 30 символов" : error === "Введите заголовок" ? error : undefined}
          />
          <TextArea
            name="text"
            label="Короткий текст"
            placeholder="Необязательно"
            value={m.text}
            onChange={(e) =>
              patch({
                text: e.target.value,
              })
            }
            error={count(m.text) > 60 ? "Не больше 60 символов" : undefined}
          />
          <p className="text-small text-muted-foreground">{count(m.text)} / 60</p>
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
    </>
  );
}
