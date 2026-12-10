import { LocateFixed, MapPin } from "lucide-react";
import type { Point } from "../../../shared/contracts/receiving";
import { Button } from "../../../ui/Button";
import { ListItem } from "../../../ui/ListItem";
import { SearchField } from "../../../ui/SearchField";
import { useAddressSuggestions } from "../address-api";
import { ManualDeliveryStatus } from "./AddressDelivery";

type Place = Point & { address: string };

export function AddressSearch({
  address,
  change,
  select,
  blocked,
  pending,
  manual,
  map,
  locate,
  zone,
  save,
  pickup,
  maps = true,
}: {
  address: string;
  change: (address: string) => void;
  select: (place: Place) => void;
  blocked: boolean;
  pending: boolean;
  manual: () => void;
  map: () => void;
  locate: () => void;
  zone: boolean;
  save: () => void;
  pickup?: () => void;
  maps?: boolean;
}) {
  const { query, searching } = useAddressSuggestions(address);
  const suggestions = query.data ?? [];
  const offerSave = zone && !searching && (query.isError || query.data?.length === 0);
  const offerManual = !offerSave && !blocked && (!zone || !!address.trim());
  return (
    <>
      <SearchField value={address} label="Улица, дом, город" disabled={pending} onChange={change} />
      {!!address.trim() && (
        <Button full variant="secondary" disabled={pending} onClick={save}>
          Сохранить как написано
        </Button>
      )}
      {searching && (
        <p role="status" className="text-meta">
          Ищем адрес…
        </p>
      )}
      {!!suggestions.length && (
        <ul aria-label="Подсказки адреса" className="rounded-xl bg-secondary p-1">
          {suggestions.map((place) => (
            <li key={JSON.stringify(place)}>
              <ListItem
                title={place.address}
                icon={<MapPin size={20} />}
                variant="compact"
                onClick={pending ? undefined : () => select(place)}
              />
            </li>
          ))}
        </ul>
      )}
      {!zone && !searching && (query.isError || query.data?.length === 0) && (
        <p role="status" className="text-meta">
          {query.isError ? "Подсказки пока недоступны." : "Совпадений нет."} Можно ввести адрес вручную.
        </p>
      )}
      {offerSave && !blocked && (
        <>
          <p role="status" className="text-meta">
            {query.isError ? "Подсказки пока недоступны." : "Совпадений нет."} Можно сохранить набранный текст.
          </p>
          <ManualDeliveryStatus />
          <Button full loading={pending} onClick={save}>
            Сохранить адрес вручную
          </Button>
        </>
      )}
      {blocked && (
        <p role="status" className="text-meta text-status-danger-foreground">
          Этот адрес уже проверен и находится вне зоны.
        </p>
      )}
      <div className="space-y-2">
        {maps && (
          <>
            <Button full variant="secondary" disabled={pending} onClick={map}>
              Указать на карте
            </Button>
            <Button full variant="secondary" disabled={pending} icon={<LocateFixed size={18} />} onClick={locate}>
              Определить мою позицию
            </Button>
          </>
        )}
        {blocked && pickup && (
          <Button full variant="secondary" disabled={pending} onClick={pickup}>
            Выбрать самовывоз
          </Button>
        )}
        {offerManual && (
          <Button full variant="ghost" disabled={pending} onClick={manual}>
            Ввести адрес вручную
          </Button>
        )}
      </div>
    </>
  );
}
