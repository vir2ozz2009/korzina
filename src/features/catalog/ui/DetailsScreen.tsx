import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect } from "react";

// Old direct links now show the same full information in the product.
export function DetailsScreen() {
  const { id } = useParams({ strict: false }) as { id: string };
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({
      to: "/p/$id",
      params: { id },
      search: (previous) => previous,
      replace: true,
      resetScroll: false,
    }).then(() => requestAnimationFrame(() => document.getElementById("product-details")?.scrollIntoView()));
  }, [id, navigate]);
  return null;
}
