import type { ReactNode } from "react";

// Compact product copy from canvas 481370124939571200.
export function ProductListText({
  name,
  unit,
  price,
  onOpen,
  children,
}: {
  name: string;
  unit: string;
  price: string;
  onOpen?: () => void;
  children?: ReactNode;
}) {
  const copy = (
    <>
      <span className="product-name text-body-lg">{name}</span>
      <span className="product-meta text-meta" title={`${unit} · ${price}`}>
        <span className="unit">{unit} · </span>
        <b>{price}</b>
      </span>
    </>
  );
  return (
    <div className={onOpen ? "row-text" : "product-copy"}>
      {onOpen ? (
        <button type="button" className="product-open" onClick={onOpen}>
          {copy}
        </button>
      ) : (
        copy
      )}
      {children}
    </div>
  );
}
