import { useRouterState } from "@tanstack/react-router";
import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { ChatInbox, ChatThread } from "./ChatScreens";

export function BuyerInbox() {
  return (
    <Screen template="list" header={<Header title="Сообщения" />} contentClassName="r1-inbox">
      <ChatInbox />
    </Screen>
  );
}

export function BuyerChatScreen() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const number = Number(path.split("/").at(-2));
  return (
    <Screen template="feedback" header={<Header title="Чат с магазином" />} contentClassName="r1-chat">
      <ChatThread key={number} number={number} />
    </Screen>
  );
}
