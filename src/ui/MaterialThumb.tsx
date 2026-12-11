import { Img } from "./Img";
import type { MaterialVisual } from "./material";
import { photoThumb } from "./material-classes";

export function MaterialThumb({ material }: { material: MaterialVisual }) {
  return <Img src={material.photo} alt="" className={photoThumb} imageClassName="size-full object-cover" />;
}
