import { Navigate } from "@tanstack/react-router";
export function ReceivingScreen() {
  return <Navigate to="/checkout/payment" search={(previous) => ({ shop: previous.shop })} replace />;
}
