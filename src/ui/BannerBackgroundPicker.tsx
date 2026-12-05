import { type CSSProperties, useId } from "react";
import { bannerBackgroundOf, bannerBackgrounds } from "../shared/banner-background";
import type { BannerBackground } from "../shared/contracts/materials";

export function BannerBackgroundPicker({
  value,
  onChange,
}: {
  value?: BannerBackground;
  onChange: (id: BannerBackground) => void;
}) {
  const name = useId();
  return (
    <fieldset className="grid grid-cols-8 gap-1" aria-label="Цвет фона">
      <legend className="mb-2 text-label">Цвет фона</legend>
      {bannerBackgrounds.map((choice) => (
        <label key={choice.id} className="flex h-11 min-w-0 cursor-pointer items-center justify-center">
          <input
            type="radio"
            name={name}
            value={choice.id}
            aria-label={`Цвет фона: ${choice.label}`}
            checked={bannerBackgroundOf(value).id === choice.id}
            onChange={() => onChange(choice.id)}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="size-7 rounded-pill border border-border bg-(--swatch) peer-checked:ring-2 peer-checked:ring-primary peer-checked:ring-offset-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring"
            style={{ "--swatch": choice.color } as CSSProperties}
          />
        </label>
      ))}
    </fieldset>
  );
}
