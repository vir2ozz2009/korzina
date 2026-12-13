// Exact old values captured from the approved demo source; never match by substring.
export const demoDescriptionChanges = [
  {
    id: "product-01",
    previous: "Продукт для демонстрации витрины Korzina. Выберите подходящую фасовку.",
    value: "Томаты на ветке для повседневных покупок.",
  },
  {
    id: "product-05",
    previous:
      "Демонстрационный товар. Свежие ягоды к каше, йогурту и десертам. Свайпните фото: второй кадр содержит краткую информацию. Состав и изображения приведены для проверки интерфейса.",
    value: "Свежие ягоды к каше, йогурту и десертам.",
  },
  {
    id: "product-09",
    previous: "Продукт для демонстрации витрины Korzina. Выберите подходящую фасовку.",
    value: "Овощной микс для повседневных покупок.",
  },
  {
    id: "product-13",
    previous:
      "Демонстрационный товар. Для утреннего кофе, каши и выпечки. Свайпните фото: второй кадр содержит краткую информацию. Состав и изображения приведены для проверки интерфейса.",
    value: "Для утреннего кофе, каши и выпечки.",
  },
  {
    id: "product-17",
    previous: "Продукт для демонстрации витрины Korzina. Выберите подходящую фасовку.",
    value: "Куриное филе для повседневных покупок.",
  },
  {
    id: "product-21",
    previous:
      "Демонстрационный товар. Сливочная выпечка. Слегка разогрейте перед подачей. Свайпните фото: второй кадр содержит краткую информацию. Состав и изображения приведены для проверки интерфейса.",
    value: "Сливочная выпечка. Слегка разогрейте перед подачей.",
  },
  {
    id: "showcase-berry-frozen",
    previous: "Учебный товар демо-магазина. Можно выбрать фасовку, добавить в корзину и оформить пробный заказ.",
    value: "Свежие ягоды к каше, йогурту и десертам.",
  },
] as const;

export function updateDemoContent(storage: DurableObjectStorage) {
  const results: { id: string; field: string; status: string }[] = [];
  storage.transactionSync(() => {
    for (const change of demoDescriptionChanges) {
      const row = storage.sql
        .exec<{ name: string; description: string }>("SELECT name,description FROM products WHERE id=?", change.id)
        .toArray()[0];
      const value =
        change.previous === "Продукт для демонстрации витрины Korzina. Выберите подходящую фасовку." && row
          ? `${row.name} для повседневных покупок.`
          : change.value;
      const status = !row
        ? "missing"
        : row.description === value
          ? "current"
          : row.description !== change.previous
            ? "preserved"
            : "updated";
      if (status === "updated")
        storage.sql.exec(
          "UPDATE products SET description=? WHERE id=? AND description=?",
          value,
          change.id,
          change.previous,
        );
      results.push({ id: change.id, field: "description", status });
    }
    const row = storage.sql
      .exec<{ name: string }>("SELECT name FROM variants WHERE id='sku-03' AND product_id='product-01'")
      .toArray()[0];
    const status = !row
      ? "missing"
      : row.name === "2 × 500 г"
        ? "current"
        : row.name !== "Набор 2 × 500 г"
          ? "preserved"
          : "updated";
    if (status === "updated")
      storage.sql.exec(
        "UPDATE variants SET name='2 × 500 г' WHERE id='sku-03' AND product_id='product-01' AND name='Набор 2 × 500 г'",
      );
    results.push({ id: "sku-03", field: "name", status });
  });
  return results;
}
