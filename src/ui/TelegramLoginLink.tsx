import { Send } from "lucide-react";
import { interactive } from "./interactive";

export function TelegramLoginLink({ url, onClick }: { url: string; onClick: () => void }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={onClick}
      className={`${interactive} inline-flex min-h-(--control-lg) w-full items-center justify-center gap-2 rounded-pill bg-primary px-5 text-label text-primary-foreground`}
    >
      <Send size={18} />
      Войти через Telegram
    </a>
  );
}
