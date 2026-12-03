import { SellerCashbackEntry } from "../../../cashback";
import { SellerFavoriteEntry } from "../../../favorite-product";
import { ReferralSellerLink } from "../../../referrals";
export function PromotionPrograms({
  store,
  account,
  open,
}: {
  store: string;
  account: string;
  open: (path: string) => void;
}) {
  return (
    <>
      <SellerCashbackEntry store={store} account={account} open={() => open("/seller/cashback")} />
      <SellerFavoriteEntry store={store} account={account} open={() => open("/seller/favorite-product")} />
      <ReferralSellerLink store={store} account={account} open={() => open("/seller/referrals")} />
    </>
  );
}
