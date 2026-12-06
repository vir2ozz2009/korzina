import { lazy, Suspense, useState } from "react";
import { imagePosition, imageSource, type ProductImageValue } from "./product-image";

const Caption = lazy(() => import("./CategoryCaption").then((m) => ({ default: m.CategoryCaption })));

export function CategoryPlaceholder({ name }: { name: string }) {
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase("ru-RU") || "К";
  return (
    <span
      aria-hidden="true"
      className="grid h-full w-full place-items-center bg-secondary text-title-3 text-muted-foreground"
    >
      {initial}
    </span>
  );
}

// Markup and geometry: approved CAT-HOME revision 480244437075767296.
export function CategoryCard({
  name,
  image,
  href,
  onOpen,
}: {
  name: string;
  image?: ProductImageValue | null;
  href?: string;
  onOpen?: () => void;
}) {
  const [failed, setFailed] = useState("");
  const source = imageSource(image ?? undefined);
  const content = (
    <>
      <span className="category-photo flex aspect-square w-full items-center justify-center overflow-hidden rounded-md bg-card text-subtle-foreground">
        {source.src && source.src !== failed ? (
          <img
            src={source.src}
            srcSet={source.srcSet}
            sizes="80px"
            className="pointer-events-none block h-full w-full object-cover"
            alt=""
            loading="lazy"
            onError={() => setFailed(source.src)}
            style={{ objectPosition: imagePosition(source.cropPosition) }}
          />
        ) : (
          <CategoryPlaceholder name={name} />
        )}
      </span>
      <span
        lang="ru"
        className='category-name line-clamp-2 min-h-[calc(2_*_var(--text-caption--line-height))] whitespace-normal break-normal [overflow-wrap:anywhere] [-webkit-hyphens:auto] [hyphens:auto] [hyphenate-character:"-"] [hyphenate-limit-chars:10_3_3] text-caption'
      >
        {/[а-яё]{10,}/iu.test(name) ? (
          <Suspense fallback={name}>
            <Caption name={name} />
          </Suspense>
        ) : (
          name || "Название"
        )}
      </span>
    </>
  );
  return onOpen ? (
    <button
      type="button"
      className="category-card flex w-19 min-w-0 flex-none flex-col gap-1.5 text-left text-foreground"
      onClick={onOpen}
      title={name}
    >
      {content}
    </button>
  ) : href ? (
    <a
      className="category-card flex w-19 min-w-0 flex-none flex-col gap-1.5 text-left text-foreground"
      href={href}
      title={name}
    >
      {content}
    </a>
  ) : (
    <article
      className="category-card flex w-19 min-w-0 flex-none flex-col gap-1.5 text-left text-foreground"
      aria-label={name || "Название"}
    >
      {content}
    </article>
  );
}
