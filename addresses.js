// The made-up addresses: the server's when no supplier is set (server/addresses.mjs),
// and the page's own where there is no server (the demo). Every one is invented.
const SAMPLES = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => ({ lines: [`${n} Example Close`], town: "Exampleton", postcode: "EX1 2AB", council: "Bromley" })),
  { lines: ["Made-up Cottage", "Example Lane"], town: "Exampleton", postcode: "EX1 2AC", council: "Bromley" },
  { lines: ["Flat 1", "20 Example Lane"], town: "Exampleton", postcode: "EX1 2AC", council: "Bromley" },
  { lines: ["Flat 2", "20 Example Lane"], town: "Exampleton", postcode: "EX1 2AC", council: "Bromley" },
  { lines: ["1 Faraway Road"], town: "Otherborough", postcode: "EX9 9ZZ", council: "Otherborough" },
].map((a, i) => ({ id: `sample_${i + 1}`, uprn: null, position: null, ...a }));

const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const whole = (a) => [...a.lines, a.town, a.postcode].join(", ");

/// `[{ id, text }]` for the start of an address or a postcode.
export function findSample(text) {
  const words = plain(text).split(" ");
  const squashed = plain(text).replaceAll(" ", "");
  return SAMPLES.filter((a) => {
    const has = plain(whole(a)).split(" ");
    return a.postcode.toLowerCase().replace(" ", "").startsWith(squashed) || words.every((w) => has.some((h) => (/^\d+$/.test(w) ? h === w : h.startsWith(w))));
  }).map((a) => ({ id: a.id, text: whole(a) }));
}

/// The address in full, or null.
export const pickSample = (id) => SAMPLES.find((s) => s.id === id) || null;
