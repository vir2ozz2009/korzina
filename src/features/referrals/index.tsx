import { useNavigate } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { bootstrap } from "../../app/bootstrap";
import { ListItem } from "../../ui/ListItem";
import { useSellerReferrals } from "./api";
export function ReferralProfileLink() {
  const navigate = useNavigate();
  return bootstrap?.features.promotions ? (
    <ListItem
      title="Бонусы за друзей"
      icon={<Gift size={22} />}
      onClick={() => void navigate({ to: "/profile/referrals" })}
    />
  ) : null;
}
export function ReferralSellerLink({ open, store, account }: { open: () => void; store: string; account: string }) {
  const q = useSellerReferrals(store, account, true),
    program = q.data?.pages[0].program;
  const caption = program ? (program.terms ? (program.active ? "Действует" : "Пауза") : "Не включена") : undefined;
  return <ListItem title="Бонусы за друзей" subtitle={caption} icon={<Gift size={22} />} onClick={open} />;
}

export { clearReferralAttempts } from "./session";

export { CartReferral } from "./ui/CartReferral";
