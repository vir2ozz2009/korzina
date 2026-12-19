const no=()=>null;
const current={name:'Лавка у Марины',role:'owner',slug:'marina',timeZone:'Europe/Moscow',permissions:['orders','assembly','payments','products','publish','chat'],promotions:true};
module.exports=new Proxy({
  useViewport:()=>false,useRouter:()=>({}),useRouterState:({select})=>select(window.route),useBack:()=>no,useNavigate:()=>no,
  useCabinet:()=>({data:{current}}),QueryBoundary:({children,query})=>children(query.data),
  useSellerOrderList:()=>({list:{data:window.data},more:{variables:'none'}}),
  useSellerOrderCommand:()=>({}),workdayFocus:{safeParse:()=>({})},useVisibleClock:()=>Date.now(),
  useSellerOrderBadge:()=>({data:{count:window.data.active}}),sellerTab:()=>'/seller/orders',sellerHistory:{visit:no},HttpError:class extends Error {},
  useR6Return:no,useChatBadge:()=>({data:{count:0}}),sellerShowcase:false
},{get:(target,key)=>key in target?target[key]:no});
