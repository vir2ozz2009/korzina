// Cross-site Telegram Web frames cannot use the ordinary browser session cookie.
let embeddedSession: string | undefined;
let sessionEpoch = 0;
export const sellerSessionEpoch = () => sessionEpoch;
export const advanceSellerSessionEpoch = () => {
  sessionEpoch++;
};
export const setSellerSession = (token: string | undefined) => {
  embeddedSession = token;
};
export const sellerSessionHeaders = (): Record<string, string> =>
  embeddedSession ? { Authorization: `Bearer ${embeddedSession}` } : {};
