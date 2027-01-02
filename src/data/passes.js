// Plus passes and their prices, shared by the server (which charges exactly these amounts)
// and the client (which shows them). Amounts are in the currency's smallest unit: paise for
// INR, cents for USD. A pass is a one-time payment for a fixed term; it never renews.
//
// India: prices exclude 18% GST, which is added at checkout. International: USD, no GST.

export const CURRENCIES = Object.freeze({
  INR: Object.freeze({ code: "INR", symbol: "₹", locale: "en-IN", taxName: "GST", taxRate: 0.18, region: "India" }),
  USD: Object.freeze({ code: "USD", symbol: "$", locale: "en-US", taxName: null, taxRate: 0, region: "International" }),
});

// A price from its listed base amount. For INR, GST is charged on top of the base, so the
// buyer pays base + tax (18%, rounded to the paisa).
function price(base, currency) {
  const rate = CURRENCIES[currency].taxRate;
  const tax = Math.round(base * rate);
  return Object.freeze({ base, tax, total: base + tax });
}

export const PASSES = Object.freeze([
  Object.freeze({
    code: "plus-12m",
    name: "1-Year Access",
    termMonths: 12,
    termLabel: "12 months",
    bestValue: true,
    prices: Object.freeze({ INR: price(399900, "INR"), USD: price(9900, "USD") }),
  }),
  Object.freeze({
    code: "plus-3m",
    name: "3-Month Loop Pass",
    termMonths: 3,
    termLabel: "3 months",
    bestValue: false,
    prices: Object.freeze({ INR: price(189900, "INR"), USD: price(4900, "USD") }),
  }),
]);

export function findPass(code) {
  return PASSES.find((pass) => pass.code === code) ?? null;
}

// The cheapest pass in a currency, for "from" prices.
export function startingPass(currency = "INR") {
  return [...PASSES].sort((a, b) => a.prices[currency].total - b.prices[currency].total)[0];
}

// The "from" price in words: "₹1,899 + GST for 3 months" in India, "$49 for 3 months"
// elsewhere, and both when the visitor's currency isn't known yet (prerendered pages).
export function startingPriceText(currency) {
  const inr = startingPass("INR");
  const usd = startingPass("USD");
  const india = `${formatMoney(inr.prices.INR.base, "INR")} + GST for ${inr.termLabel}`;
  const abroad = `${formatMoney(usd.prices.USD.total, "USD")} for ${usd.termLabel}`;
  if (currency === "INR") return india;
  if (currency === "USD") return abroad;
  return `${india} (${formatMoney(usd.prices.USD.total, "USD")} outside India)`;
}

// "₹2,240.82", "$49": whole amounts without decimals, others with two.
export function formatMoney(minor, currency) {
  const { locale, code } = CURRENCIES[currency];
  const whole = minor % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(minor / 100);
}
