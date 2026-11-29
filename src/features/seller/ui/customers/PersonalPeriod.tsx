import { Input } from "../../../../ui/Input";
export function PersonalPeriod({
  period,
  setPeriod,
  today,
  date,
  setDate,
  throughDate,
}: {
  period: string;
  setPeriod: (value: string) => void;
  today: string;
  date: string;
  setDate: (value: string) => void;
  throughDate: string | null;
}) {
  return (
    <>
      <label className="block">
        Срок{" "}
        <select className="w-full min-h-11" value={period} onChange={(event) => setPeriod(event.target.value)}>
          <option value="7">7 дней</option>
          <option value="30">30 дней</option>
          <option value="custom">Своя дата</option>
          <option value="none">Без срока</option>
        </select>
      </label>
      {period === "custom" && (
        <Input
          label="Последний день"
          type="date"
          min={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      )}
      {throughDate && <p>Действует по {throughDate} включительно</p>}
    </>
  );
}
