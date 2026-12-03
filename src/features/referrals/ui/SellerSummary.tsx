import { formatMinor } from "../../../shared/money";
import { Card } from "../../../ui/Card";
import type { SellerPage } from "../api";
export function SellerSummary({ data }: { data: SellerPage }) {
  return (
    <Card className="ref-seller-summary">
      <h2 className="text-title-3">За всё время</h2>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {[
          ["Приглашённые", data.summary.invited],
          ["Состоявшиеся покупки", data.summary.purchases],
          ["Выданные награды", data.summary.rewards],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <strong className="block text-title-2">{value}</strong>
            <span className="text-small text-muted-foreground">{label}</span>
          </div>
        ))}
      </div>
      {"issuedMinor" in data.summary && "usedMinor" in data.summary && (
        <>
          {[
            ["Выдано на", data.summary.issuedMinor],
            ["Использовано на", data.summary.usedMinor],
          ].map(([label, value]) => (
            <div
              key={String(label)}
              className="ref-row flex items-center justify-between gap-3 [&+.ref-row]:border-t [&+.ref-row]:border-border [&+.ref-row]:pt-2.5"
            >
              <span>{String(label)}</span>
              <span className="shrink-0 text-right">{formatMinor(Number(value), data.currency)}</span>
            </div>
          ))}
        </>
      )}
    </Card>
  );
}
