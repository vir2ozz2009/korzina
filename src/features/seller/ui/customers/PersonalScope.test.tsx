import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { PersonalScope } from "./PersonalScope";

afterEach(cleanup);
function Example() {
  const [scope, setScope] = useState<"all" | "products" | "variants" | "categories">("products");
  const [ids, setIds] = useState(["p1"]);
  return (
    <PersonalScope
      {...{ scope, setScope, ids, setIds }}
      catalog={{ variants: [{ id: "v1", name: "1 л", productId: "p1", productName: "Молоко" }], categories: [] }}
    />
  );
}

it("requires confirmation before discarding the selected scope", () => {
  render(<Example />);
  fireEvent.click(screen.getByRole("button", { name: "Категории" }));
  expect(screen.getByText("Сбросить выбранные товары?")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Молоко" }).checked).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Категории" }));
  fireEvent.click(screen.getByRole("button", { name: "Сбросить" }));
  expect(screen.queryByRole("checkbox", { name: "Молоко" })).toBeNull();
});
