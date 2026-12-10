import { useEffect, useRef, useState } from "react";
import type { QuoteResponse } from "../../../shared/contracts/checkout";
export function useQuoteReview(quote: QuoteResponse | undefined, receiptQuote: QuoteResponse | undefined) {
  const [before, setBefore] = useState<QuoteResponse>();
  const last = useRef<QuoteResponse | undefined>(undefined);
  useEffect(() => {
    const previous = last.current ?? receiptQuote;
    if (
      previous &&
      quote &&
      previous.quoteRevision !== quote.quoteRevision &&
      (previous.totalMinor !== quote.totalMinor ||
        JSON.stringify(previous.paymentSettings) !== JSON.stringify(quote.paymentSettings))
    )
      setBefore(receiptQuote ?? previous);
    if (quote) last.current = quote;
  }, [quote, receiptQuote]);
  return { before, setBefore, needsAccept: !!(before && quote && before.quoteRevision !== quote.quoteRevision) };
}
