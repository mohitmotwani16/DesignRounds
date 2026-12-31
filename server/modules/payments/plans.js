import { CURRENCIES, findPass } from "../../../src/data/passes.js";
import { isProduction } from "../../flags.js";

// What the server sells. Passes and prices come from src/data/passes.js (shared with the
// page that shows them); a request can only name a pass and a currency, never an amount.
// Outside production there is also a ₹1 pass, for tests and manual checks.
const TEST_PASS = Object.freeze({
  code: "plus-test",
  name: "Plus test pass",
  termMonths: 1,
  prices: Object.freeze({ INR: Object.freeze({ base: 100, tax: 0, total: 100 }) }),
});

export function passFor(code) {
  if (code === TEST_PASS.code) return isProduction ? null : TEST_PASS;
  return findPass(code);
}

// The price of a pass in a currency, or null if it isn't sold in that currency.
export function priceFor(pass, currency) {
  if (!pass || !Object.prototype.hasOwnProperty.call(CURRENCIES, currency)) return null;
  return pass.prices[currency] ?? null;
}

export const SUPPORTED_CURRENCIES = Object.keys(CURRENCIES);
