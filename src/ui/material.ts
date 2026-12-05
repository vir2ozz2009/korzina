import type { MaterialDraft } from "../shared/contracts/materials";
import type { PhotoProfile } from "../shared/material-photo";
export type BannerView = MaterialDraft["bannerView"];
export type MaterialVisual = Pick<
  MaterialDraft,
  "title" | "text" | "crop" | "bannerView" | "photoOrigin" | "action"
> & {
  photo: string;
  photoProfile?: PhotoProfile;
};
