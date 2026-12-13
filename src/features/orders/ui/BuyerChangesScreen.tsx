import { Navigate, useParams } from "@tanstack/react-router";
import { buyerOrderSearch } from "../../../shared/shop-api";
// Keep old notification links, with the answer in the order itself.
export function BuyerChangesScreen() {
  const { number } = useParams({ from: "/orders/$number/changes" });
  return (
    <Navigate
      to="/orders/$number"
      params={{ number }}
      search={(previous) => ({ ...buyerOrderSearch(previous), focus: "composition" })}
      replace
    />
  );
}
