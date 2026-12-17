import { Pencil } from "lucide-react";
import { useState } from "react";
import type { SavedAddress } from "../../../shared/contracts/profile";
import type { DeliveryAddress, Point } from "../../../shared/contracts/receiving";
import { Button } from "../../../ui/Button";
import { IconButton } from "../../../ui/IconButton";
import { Sheet } from "../../../ui/Sheet";
import { useEditAddress } from "../../profile";
import type { ReceivingState } from "../api";
import { savedChoices } from "./AddressChooser";
import { ManualAddressFields } from "./AddressFields";
import { AddressMapStep } from "./AddressMapStep";
import { AddressSearch } from "./AddressSearch";

export function AddressSheet({
  current,
  data,
  currency,
  save,
  pending,
  close,
  edit,
  editCurrent,
}: {
  current?: DeliveryAddress;
  data: ReceivingState;
  currency: string;
  save: (address: DeliveryAddress) => Promise<void>;
  pending: boolean;
  close: () => void;
  pickup?: () => void;
  edit?: boolean;
  editCurrent?: boolean;
}) {
  const choices = savedChoices(current, data);
  const [view, setView] = useState<"choose" | "search" | "details" | "map">(
    current && (edit || editCurrent) ? "details" : edit ? "search" : choices.length ? "choose" : "search",
  );
  const [draft, setDraft] = useState<DeliveryAddress>(
    edit || editCurrent ? (current ?? { mode: "delivery", address: "" }) : { mode: "delivery", address: "" },
  );
  const [record, setRecord] = useState<SavedAddress>();
  const [point, setPoint] = useState<Point>();
  const [locate, setLocate] = useState(false);
  const [error, setError] = useState("");
  const addressEdit = useEditAddress();
  const busy = pending || addressEdit.isPending;
  async function finish(address: DeliveryAddress) {
    setError("");
    try {
      if (record)
        await addressEdit.mutateAsync({
          key: crypto.randomUUID(),
          input: {
            action: "save",
            revision: data.addressesRevision,
            id: record.id,
            title: record.title,
            receiving: address,
          },
        });
      // Saving a record advances the cart revision; selection uses the freshly returned revision in the owner.
      await save(address);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось сохранить адрес");
    }
  }
  return (
    <Sheet
      open
      screen={view === "map"}
      form
      title={
        view === "choose"
          ? "Куда привезти"
          : view === "details"
            ? "Детали адреса"
            : view === "map"
              ? "Адрес на карте"
              : "Новый адрес"
      }
      onBack={view === "choose" ? undefined : () => setView(view === "details" || view === "map" ? "search" : "choose")}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <div className="space-y-3">
        {view === "choose" && (
          <>
            {choices.map((address) => (
              <div key={address.address} className="c34-address-choice">
                <button type="button" disabled={busy} onClick={() => void finish(address)}>
                  <span className="text-label">{address.address}</span>
                </button>
                <IconButton
                  aria-label={`Изменить ${address.address}`}
                  disabled={busy}
                  onClick={() => {
                    setRecord("id" in address ? address : undefined);
                    setDraft(address);
                    setView("details");
                  }}
                >
                  <Pencil size={20} />
                </IconButton>
              </div>
            ))}
            <Button
              full
              onClick={() => {
                setRecord(undefined);
                setDraft({ mode: "delivery", address: "" });
                setView("search");
              }}
            >
              Новый адрес
            </Button>
          </>
        )}
        {view === "search" && (
          <AddressSearch
            address={draft.address}
            change={(address) => setDraft({ mode: "delivery", address })}
            select={(place) => {
              setDraft({
                mode: "delivery",
                address: place.address.slice(0, 300),
                point: { lat: place.lat, lon: place.lon },
              });
              setView("details");
            }}
            blocked={false}
            pending={busy}
            manual={() => setView("details")}
            map={() => setView("map")}
            locate={() => {
              setLocate(true);
              setView("map");
            }}
            zone={false}
            save={() => setView("details")}
            maps={data.mapsEnabled}
          />
        )}
        {view === "details" && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void finish(draft);
            }}
          >
            <ManualAddressFields
              value={draft}
              manual={{ districts: [] }}
              required={data.requiredDetails}
              disabled={busy}
              onChange={setDraft}
            />
            <Button
              full
              type="submit"
              loading={busy}
              disabled={!draft.address.trim() || data.requiredDetails.some((field) => !draft[field]?.trim())}
            >
              Сохранить
            </Button>
          </form>
        )}
        {view === "map" && data.mapsEnabled && (
          <AddressMapStep
            initialCenter={data.delivery?.mapCenter ?? data.pickup?.point}
            address={draft.address}
            useTypedAddress={!!draft.address}
            point={point ?? draft.point}
            locateOnOpen={locate}
            setPoint={setPoint}
            rememberOutside={() => {}}
            currency={currency}
            pending={busy}
            enterAddress={() => setView("search")}
            save={(address, point) => {
              setDraft({ ...draft, address, point });
              setView("details");
            }}
          />
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}
