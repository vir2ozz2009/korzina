import { MessageSquare, User } from "lucide-react";
import { Avatar } from "./Avatar";
import { IconButton } from "./IconButton";
import type { StoreHeaderProps } from "./StoreHeader";

export function StoreHeaderActions({
  profile,
  onChat,
  chatUnread,
  onProfile,
}: Pick<StoreHeaderProps, "profile" | "onChat" | "chatUnread" | "onProfile">) {
  return (
    <>
      {onChat && (
        <IconButton
          aria-label={chatUnread ? `Сообщения, непрочитанных: ${chatUnread}` : "Сообщения"}
          badge={chatUnread}
          background="card"
          className="[&>span]:top-0"
          onClick={onChat}
        >
          <MessageSquare size={22} />
        </IconButton>
      )}
      {onProfile && (
        <IconButton aria-label="Профиль" background="card" onClick={onProfile}>
          {profile ? <Avatar {...profile} /> : <User size={22} />}
        </IconButton>
      )}
    </>
  );
}
