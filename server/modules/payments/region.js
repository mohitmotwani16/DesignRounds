// Which price a visitor pays. India pays in rupees with GST; everywhere else pays in
// dollars. The rule is decided here, on the server, from where the request comes from,
// so a visitor can't pick the cheaper or untaxed price by hand.
//
// On Vercel the edge sets x-vercel-ip-country from the connecting IP address and
// overwrites any copy the browser sends, so it can be trusted there (a VPN counts as
// where the VPN exits). Anywhere else the header could be forged, so it is ignored and
// DEV_COUNTRY (default IN) stands in, which also lets you try both prices locally.

export function requestCountry(req) {
  const country = process.env.VERCEL ? req.get("x-vercel-ip-country") : process.env.DEV_COUNTRY || "IN";
  const code = String(country ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

// An unknown country pays in dollars, as everyone outside India does.
export function currencyForCountry(country) {
  return country === "IN" ? "INR" : "USD";
}

export function requestCurrency(req) {
  return currencyForCountry(requestCountry(req));
}
