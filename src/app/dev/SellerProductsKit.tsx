import { useState } from "react";
import { IconSquare } from "../../ui/IconSquare";
import { KitSection } from "../../ui/KitSection";
import { ListItem } from "../../ui/ListItem";
import { ProductImage } from "../../ui/ProductImage";
import { ProductListText } from "../../ui/ProductListText";
import { RatingStar } from "../../ui/RatingStar";
import { SortableList } from "../../ui/SortableList";

export function SellerProductsKit() {
  const [items, setItems] = useState([
    { id: "tomato", name: "Томаты на ветке" },
    { id: "berry", name: "Голубика свежая" },
  ]);
  return (
    <KitSection title="Товары продавца · 16.5">
      <div className="seller-products-165 space-y-3">
        <ListItem
          size="lg"
          title="Отзывы"
          icon={
            <IconSquare>
              <RatingStar filled size={16} />
            </IconSquare>
          }
          onClick={() => undefined}
        />
        <SortableList
          items={items}
          total={items.length}
          disabled={false}
          onMove={(_id, _before, next) => setItems(next)}
          render={(item, index) => (
            <>
              <span className="position text-caption">{index + 1}</span>
              <ProductImage image="/seed/tomato-photo-800.webp" alt="" className="order-photo" />
              <ProductListText name={item.name} unit="500 г" price="45 000 ₫" />
            </>
          )}
        />
      </div>
    </KitSection>
  );
}
