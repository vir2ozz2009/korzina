import { useRouterState } from "@tanstack/react-router";
import { ChatInbox, ChatThread } from "../../../order-chat";
import { SellerOrdersShell } from "./SellerOrdersShell";

export function SellerChatScreen() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const inbox = path === "/seller/inbox";
  const number = Number(path.split("/").at(-2));
  return (
    <SellerOrdersShell
      title="Сообщения"
      chatNumber={inbox ? undefined : number}
      className={inbox ? "r5-region" : "r5-region r5-chat-screen"}
      tabs={inbox}
    >
      {(store, _money, _account, timeZone) =>
        inbox ? (
          <ChatInbox key={store} store={store} timeZone={timeZone} />
        ) : (
          <ChatThread key={`${store}:${number}`} store={store} number={number} timeZone={timeZone} />
        )
      }
    </SellerOrdersShell>
  );
}
