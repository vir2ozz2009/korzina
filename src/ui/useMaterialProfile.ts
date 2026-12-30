import { useEffect, useState } from "react";
import { defaultMaterialProfile, type PhotoProfile } from "../shared/material-photo";

const cache = new Map<string, PhotoProfile>();
export function useMaterialProfile(src: string, saved?: PhotoProfile) {
  const [loaded, setLoaded] = useState<{ src: string; profile: PhotoProfile }>();
  useEffect(() => {
    if (!src || saved || cache.has(src)) return;
    let active = true;
    const img = new Image();
    // Как у видимого img: размеры доступны и без CORS. Закрытый canvas ниже
    // оставляет нейтральные цвета, но не превращает широкое фото в квадрат.
    img.onload = () => {
      void import("../shared/material-photo").then(({ materialProfile }) => {
        if (!active) return;
        try {
          const profile = materialProfile(img, img.naturalWidth, img.naturalHeight);
          cache.set(src, profile);
          setLoaded({ src, profile });
        } catch {
          setLoaded({
            src,
            profile: { ...defaultMaterialProfile, width: img.naturalWidth, height: img.naturalHeight },
          });
        }
      });
    };
    img.src = src;
    return () => {
      active = false;
      img.onload = null;
    };
  }, [src, saved]);
  return saved ?? cache.get(src) ?? (loaded?.src === src ? loaded.profile : defaultMaterialProfile);
}
