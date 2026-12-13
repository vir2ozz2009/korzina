import { useRouterState } from "@tanstack/react-router";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { ChatHeader } from "./ChatHeader";
import { ChatInbox, ChatThread } from "./ChatScreens";

export function BuyerInbox() {
  return (
    <Screen template="list" header={<Header title="Сообщения" />} className="r5-region">
      <ChatInbox />
    </Screen>
  );
}

export function BuyerChatScreen() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const number = Number(path.split("/").at(-2));
  return (
    <Screen
      template="feedback"
      className="r5-region r5-chat-screen"
      header={<ChatHeader number={number} />}
      contentClassName="r5-chat-content"
    >
      <ChatThread key={number} number={number} />
    </Screen>
  );
}
