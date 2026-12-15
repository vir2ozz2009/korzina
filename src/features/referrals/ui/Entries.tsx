import { useNavigate } from "@tanstack/react-router";
import { Users } from "lucide-react";
import { bootstrap } from "../../../app/bootstrap";
import { ListItem } from "../../../ui/ListItem";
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
