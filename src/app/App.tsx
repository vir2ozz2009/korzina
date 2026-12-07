import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useReviewsReturn } from "../features/reviews";
import { queryClient, router } from "./router";

function ReviewsReturn() {
  useReviewsReturn();
  return null;
}
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ReviewsReturn />
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
