import type { BannerBackground, MaterialDraft } from "../shared/contracts/materials";
import type { PhotoProfile } from "../shared/material-photo";
export type BannerView = MaterialDraft["bannerView"];
export type MaterialVisual = Pick<
  MaterialDraft,
  "title" | "text" | "crop" | "bannerView" | "photoOrigin" | "action"
> & {
  titleColor?: string | null;
  textColor?: string | null;
  photo: string;
  bannerBackground?: BannerBackground;
  photoProfile?: PhotoProfile;
};
