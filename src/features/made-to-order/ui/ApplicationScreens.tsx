import { useParams } from "@tanstack/react-router";
import { ApplicationThread } from "./ApplicationThread";
export function BuyerApplicationScreen() {
  const { id } = useParams({ strict: false }) as { id: string };
  return <ApplicationThread key={id} id={id} />;
}
