import { createRoot } from "react-dom/client";
import { SellerOrdersList } from "../../src/features/seller/ui/orders/SellerOrdersList";
Date.now=()=>Date.parse("2026-12-19T09:41:00+03:00");
const pathname="/seller/orders",active=window.count;
window.route={location:{pathname,href:pathname,search:{store:"marina"}},matches:[{staticData:{root:true}}]};
window.data={rev:active+1,active,counts:{placed:active},timeZone:"Europe/Moscow",
 orders:[45000,64000].slice(0,active).map((totalMinor,i)=>({
  stage:"placed",number:1042+i,currency:"RUB",name:"Анна",totalMinor,method:i?"delivery":"pickup",
  receivingAt:"2026-12-19T"+(12+i*2)+":00",paymentStatus:"unpaid",lines:2,revision:1
}))};
createRoot(document.getElementById('root')).render(<SellerOrdersList/>);
