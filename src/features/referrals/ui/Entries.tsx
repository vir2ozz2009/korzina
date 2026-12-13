import { useNavigate } from "@tanstack/react-router";
import { Gift, Users } from "lucide-react";
import { bootstrap } from "../../../app/bootstrap";
import { ListItem } from "../../../ui/ListItem";
import { useSellerReferrals } from "../api";
export function ReferralProfileLink() {
  const navigate = useNavigate();
  return bootstrap?.features.promotions ? (
    <ListItem
      size="lg"
      variant="plain"
      title="Бонусы за друзей"
      value={<></>}
      icon={<Users size={22} />}
      onClick={() => void navigate({ to: "/profile/referrals" })}
    />
  ) : null;
}
export function ReferralSellerLink({ open, store, account }: { open: () => void; store: string; account: string }) {
  const q = useSellerReferrals(store, account, true),
    program = q.data?.pages[0].program;
  const caption = program ? (program.terms ? (program.active ? "Действует" : "Пауза") : "Не включена") : undefined;
  return (
    <ListItem title="Бонусы за друзей" value={<></>} subtitle={caption} icon={<Gift size={22} />} onClick={open} />
  );
}
