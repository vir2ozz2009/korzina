import { useState } from "react";
import type { SellerGroup } from "../../../../shared/contracts/seller-catalog";
import { CategoryCard } from "../../../../ui/CategoryCard";
import { Input } from "../../../../ui/Input";
import { Section } from "../SellerSections";
import { CatalogPhotoSection } from "./CatalogPhotoSection";
import { CategoryPhotoEditor } from "./CategoryPhotoEditor";
import type { useGroupDraft } from "./GroupFields";
export function CategoryFields({
  draft,
  initial,
  disabled,
  error,
}: {
  draft: ReturnType<typeof useGroupDraft>;
  initial?: SellerGroup;
  disabled: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const own = draft.photos.items[0];
  const image = own
    ? { src: own.src ?? "", cropPosition: draft.photos.previewPosition }
    : (initial?.automaticImage ?? null);
  return (
    <div className="space-y-3">
      <section
        className="smm-live-category category-live flex justify-center pb-2 [&>.category-card]:w-[calc((100%_-_2rem)/4.4)] [&_.category-photo]:rounded-full"
        aria-label="Живой вид плитки"
      >
        <CategoryCard name={draft.name} image={image} />
      </section>
      <Section title="Основное">
        <Input
          label="Название"
          value={draft.name}
          disabled={disabled}
          maxLength={120}
          onChange={(e) => draft.setName(e.target.value)}
          error={error}
        />
      </Section>
      <CatalogPhotoSection
        photos={draft.photos}
        name={draft.name}
        kind="category"
        disabled={disabled}
        open={open}
        onOpenChange={setOpen}
        editor={<CategoryPhotoEditor draft={draft} disabled={disabled} />}
      />
    </div>
  );
}
