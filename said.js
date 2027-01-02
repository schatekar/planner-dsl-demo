// Whether every size and roof shape the homeowner gave in words is in the file the
// model wrote. Code can tell that one is nowhere in it, so nobody's porch is dropped unseen;
// where it belongs is for the model to say.

const UNIT = String.raw`(?:mm|millimet(?:re|er)s?|cm|centimet(?:re|er)s?|m|met(?:re|er)s?)\b`;
const FEET = String.raw`(?:'|′|’|\s*(?:ft|foot|feet)\b\.?)`;
const INCHES = String.raw`(?:"|″|”|''|\s*(?:in|ins|inch|inches)\b)`;
const NUMBER = String.raw`\d+(?:[.,]\d+)?`;
const SIZES = new RegExp(
  [
    String.raw`(?<ft>${NUMBER})(?<fthalf>\s*(?:and a half|½))?${FEET}(?:\s*(?:and\s+)?(?<in>${NUMBER})(?<inhalf>\s*(?:and a half|½))?${INCHES})?`,
    String.raw`(?<n>${NUMBER})(?<half>\s*(?:and a half|½))?\s*(?<unit>${UNIT})`,
  ].join("|"),
  "gi",
);

/** The sizes in a description: each as it was written, and in millimetres. */
export function sizesIn(words) {
  const num = (s) => Number(s.replace(",", "."));
  const out = [];
  for (const m of words.matchAll(SIZES)) {
    // A number that is the end of something else ("P90 m", "12.5.3 m").
    if (/[\w.]/.test(words[m.index - 1] ?? "")) continue;
    const g = m.groups;
    let mm;
    if (g.ft) {
      const inches = g.in ? num(g.in) + (g.inhalf ? 0.5 : 0) : 0;
      mm = (num(g.ft) + (g.fthalf ? 0.5 : 0)) * 304.8 + inches * 25.4;
    } else {
      const each = /^(mm|milli)/i.test(g.unit) ? 1 : /^(cm|centi)/i.test(g.unit) ? 10 : 1000;
      mm = (num(g.n) + (g.half ? 0.5 : 0)) * each;
    }
    out.push({ text: m[0].trim(), mm: Math.round(mm), at: m.index });
  }
  return out;
}

// A roof's shape as people say it, and the file's word for it.
const ROOFS = [
  [/\blean[- ]to\b/i, "lean-to"],
  [/\bflat[- ]roof(?:ed)?\b|\broof is flat\b/i, "flat"],
  [/\bhipped\b|\bhip roof\b/i, "hip"],
  [/\bgabled?[- ]roof\b|\broof is (?:a )?gabled?\b/i, "gable"],
];

/**
 * The sizes and roof shapes in the description that are nowhere in what the model wrote: not in
 * the file, nor among what it could not place or asks about. A size given twice
 * (two rooms the same) is looked for once.
 */
export function leftOut(words, { dsl, not_captured = [], clarify = [] }) {
  const file = [...dsl.replace(/"[^"]*"/g, "").matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Math.abs(Number(m[0])));
  const others = [...not_captured, ...clarify].join("\n");
  const told = [...file, ...sizesIn(others).map((s) => s.mm)];
  const missing = sizesIn(words).filter((s) => !told.some((v) => Math.abs(v - s.mm) <= Math.max(10, s.mm * 0.01)));
  for (const [said, word] of ROOFS) {
    const m = said.exec(words);
    if (m && !new RegExp(`\\b${word}\\b`).test(dsl) && !said.test(others) && !others.includes(word)) missing.push({ text: m[0], roof: word, at: m.index });
  }
  return missing.map((s) => {
    // The words round it, for the model to find it by.
    const stop = words.lastIndexOf(". ", s.at);
    const from = Math.max(stop < 0 ? 0 : stop + 2, words.lastIndexOf("\n", s.at) + 1);
    const end = words.slice(s.at + s.text.length).search(/\.\s|\.?$|\n/);
    return { ...s, sentence: words.slice(from, s.at + s.text.length + Math.max(end, 0)).trim() };
  });
}

/** What to tell the model about them, or "" when nothing is missing. */
export function leftOutMessage(missing) {
  if (!missing.length) return "";
  const lines = missing.map((s) => `- "${s.text}" (${s.roof ? `\`roof ${s.roof}\`` : s.mm}) in: "${s.sentence}"`).join("\n");
  return `These things they gave are nowhere in your answer:\n${lines}\n\nWrite each where it belongs, with the thing it is the size of if that is missing too. One the DSL has no place for goes in \`not_captured\`, and one of two sizes that disagree in \`clarify\`, with the size in both cases.`;
}
