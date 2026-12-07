import { ImageOff } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { collectionStyle, pictureGeometry } from "../shared/material-art";
import type { MaterialVisual as Material } from "./material";
import { useMaterialProfile } from "./useMaterialProfile";

export function CollectionCard({
  material: m,
  onOpen,
  large = false,
}: {
  material: Material;
  onOpen?: () => void;
  large?: boolean;
}) {
  const host = useRef<HTMLElement | null>(null);
  const [size, setSize] = useState({
      width: 104,
      height: 138.667,
    }),
    [failed, setFailed] = useState("");
  const src = m.photo,
    hasPhoto = !!src && failed !== src,
    info = useMaterialProfile(src, m.photoProfile),
    uniform = hasPhoto && info.deviation <= 18;
  useLayoutEffect(() => {
    const read = () => {
      const width = host.current?.clientWidth || 104,
        height = host.current?.clientHeight || (width * 4) / 3;
      setSize((s) =>
        s.width === width && s.height === height
          ? s
          : {
              width,
              height,
            },
      );
    };
    const observer = new ResizeObserver(read);
    if (host.current) observer.observe(host.current);
    read();
    let active = true;
    document.fonts.ready.then(() => active && read());
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);
  const geometry = pictureGeometry(size.width, size.height, info, m.crop);
  const style = collectionStyle(uniform, hasPhoto, info);
  const contents = (
    <>
      {hasPhoto ? (
        <span
          className={`collection34-photo absolute inset-0 overflow-hidden ${uniform ? "top-[30%] [mask-image:linear-gradient(to_bottom,transparent,black_20%,black)]" : ""}`}
        >
          {uniform ? (
            <img
              className="absolute inset-0 h-full w-full max-h-none max-w-none object-contain object-bottom"
              src={src}
              alt=""
              onError={() => setFailed(src)}
              style={
                (m.crop.scale || 1) !== 1
                  ? {
                      transform: `scale(${m.crop.scale})`,
                      transformOrigin: `${m.crop.x * 100}% ${m.crop.y * 100}%`,
                    }
                  : undefined
              }
            />
          ) : (
            <img
              className="absolute max-h-none max-w-none object-fill"
              src={src}
              alt=""
              onError={() => setFailed(src)}
              style={{
                width: geometry.width,
                height: geometry.height,
                left: geometry.left,
                top: geometry.top,
              }}
            />
          )}
        </span>
      ) : (
        <ImageOff
          className="collection34-placeholder absolute top-[58%] left-1/2 -translate-x-1/2 text-subtle-foreground"
          size={28}
        />
      )}
      <span
        className={`collection34-title absolute top-2 right-1.5 left-1.5 whitespace-pre-wrap font-semibold [overflow-wrap:anywhere] ${large ? "text-material-grid" : "text-material-collection"} ${hasPhoto && !uniform ? "[text-shadow:var(--material-collection-shadow)]" : ""}`}
      >
        {m.title || "Название подборки"}
      </span>
    </>
  );
  const className = `collection-tile collection34 relative isolate block aspect-[3/4] w-full overflow-hidden rounded-md bg-input text-left ${uniform ? "collection34-product" : hasPhoto ? "collection34-photo-full" : "collection34-empty"}`;
  return onOpen ? (
    <button
      ref={(n) => {
        host.current = n;
      }}
      type="button"
      className={className}
      style={style}
      onClick={onOpen}
    >
      {contents}
    </button>
  ) : (
    <article
      ref={(n) => {
        host.current = n;
      }}
      className={className}
      style={style}
    >
      {contents}
    </article>
  );
}
