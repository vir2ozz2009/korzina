import { Copy, ExternalLink, Trash2 } from "lucide-react";
import type { SellerProduct } from "../../../../shared/contracts/seller-catalog";
import { Row, Section } from "../SellerSections";
export function ProductEditorActions({
  baseline,
  draftStatus,
  canWrite,
  busy,
  dirty,
  storefront,
  copy,
  remove,
}: {
  baseline: SellerProduct;
  draftStatus: SellerProduct["status"];
  canWrite: boolean;
  busy: boolean;
  dirty: boolean;
  storefront: string;
  copy: () => void;
  remove: () => void;
}) {
  return (
    <Section title="Действия" className="smm-editor-actions">
      {baseline.status !== "hidden" && draftStatus !== "hidden" && (
        <Row
          title="Посмотреть на витрине"
          Icon={ExternalLink}
          disabled={busy}
          onClick={() =>
            window.open(new URL(`/p/${encodeURIComponent(baseline.id)}`, storefront), "_blank", "noopener,noreferrer")
          }
        />
      )}
      {canWrite && (
        <>
          <Row title="Копировать товар" Icon={Copy} disabled={busy || dirty} onClick={copy} />
          <Row title="Удалить товар" Icon={Trash2} tone="danger" disabled={busy} onClick={remove} />
        </>
      )}
    </Section>
  );
}
