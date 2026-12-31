// Plus passes and their prices, shared by the server (which charges exactly these amounts)
// and the client (which shows them). Amounts are in the currency's smallest unit: paise for
// INR, cents for USD. A pass is a one-time payment for a fixed term; it never renews.
//
// India: prices exclude 18% GST, which is added at checkout. International: USD, no GST.

export const CURRENCIES = Object.freeze({
  INR: Object.freeze({ code: "INR", symbol: "₹", locale: "en-IN", taxName: "GST", taxRate: 0.18, region: "India" }),
  USD: Object.freeze({ code: "USD", symbol: "$", locale: "en-US", taxName: null, taxRate: 0, region: "International" }),
});

function price(base, currency) {
  const tax = Math.round(base * CURRENCIES[currency].taxRate);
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
  return [...PASSES].sort((a, b) => a.prices[currency].base - b.prices[currency].base)[0];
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

// Effective monthly cost before tax, as quoted: ₹633/mo, $16.33/mo. Rupees round to whole.
export function monthlyPrice(pass, currency) {
  const perMonth = pass.prices[currency].base / pass.termMonths;
  const minor = currency === "INR" ? Math.round(perMonth / 100) * 100 : Math.round(perMonth);
  return formatMoney(minor, currency);
}
