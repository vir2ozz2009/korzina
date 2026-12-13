import { Header } from "../../../app/shell/Header";
import { Screen } from "../../../app/shell/Screen";
import { RegularProfile } from "./Buyer";
export function RegularProfileScreen() {
  return (
    <Screen template="form" header={<Header title="Регулярный заказ" />}>
      <RegularProfile />
    </Screen>
  );
}
