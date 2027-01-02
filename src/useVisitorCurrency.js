import { useEffect, useState } from "react";
import { api } from "./api.js";
import { CURRENCIES } from "./data/passes.js";

// The currency this visitor pays in. The server decides from where they connect (VPN
// included): India pays in rupees, everyone else in dollars, and checkout charges the same
// way. Prerendered pages can't know this, so it is asked once the page has loaded:
// null while asking, "INR" or "USD" once known, "unknown" if the server couldn't be reached.
export function useVisitorCurrency() {
  const [currency, setCurrency] = useState(null);
  useEffect(() => {
    let live = true;
    api.paymentPricing()
      .then((result) => { if (live) setCurrency(CURRENCIES[result.currency] ? result.currency : "unknown"); })
      .catch(() => { if (live) setCurrency("unknown"); });
    return () => { live = false; };
  }, []);
  return currency;
}
