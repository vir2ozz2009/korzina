import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useToast } from "../../../../app/shell/ToastProvider";
import { refuseShowcaseAction, sellerShowcase } from "../../../../shared/showcase";
import { RecipientPicker, RegistryForm } from "../customers/PersonalRegistryScreen";

export function usePromoPersonalFlow(store: string, account: string, zone: string) {
  const [choosing, setChoosing] = useState(false);
  const [recipient, setRecipient] = useState<{ id: string; name: string }>();
  const client = useQueryClient();
  const toast = useToast();
  return {
    open: () => (sellerShowcase ? refuseShowcaseAction() : setChoosing(true)),
    content: (
      <>
        {choosing && (
          <RecipientPicker
            store={store}
            timeZone={zone}
            close={() => setChoosing(false)}
            choose={(person) => {
              setChoosing(false);
              setRecipient(person);
            }}
          />
        )}
        {recipient && (
          <RegistryForm
            key={recipient.id}
            store={store}
            id={recipient.id}
            name={recipient.name}
            timeZone={zone}
            visible={!choosing}
            onBack={() => setChoosing(true)}
            close={() => setRecipient(undefined)}
            onIssued={() => {
              toast("Скидка выдана. Покупатель увидит её в профиле");
              void client.invalidateQueries({ queryKey: ["seller-promotions", store, account] });
            }}
          />
        )}
      </>
    ),
  };
}
