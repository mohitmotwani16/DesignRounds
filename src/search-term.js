// A site search term as it may be recorded in analytics. Search terms are short topic
// phrases, but people paste anything into a box, so the term is cut down before it
// leaves the page: lower-cased, email addresses and long digit runs (phone numbers, ids)
// removed, 60 characters at most. Pure, so the server tests can use it too.
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const LONG_DIGITS = /\d{6,}/g;

export function searchTerm(query) {
  return String(query ?? "")
    .toLowerCase()
    .replace(EMAIL, " ")
    .replace(LONG_DIGITS, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
}
