import { useNavigate } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { Header } from "../../../app/shell/Header";
import { IconButton } from "../../../ui/IconButton";

export function CheckoutHeader() {
  const navigate = useNavigate();
  return (
    <Header
      title="Оформление"
      headingLevel={1}
      background="background"
      actions={
        <IconButton aria-label="Сообщения" onClick={() => void navigate({ to: "/chats" })}>
          <MessageCircle size={22} aria-hidden />
        </IconButton>
      }
    />
  );
}
