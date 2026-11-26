/** Set plain text as a book would: curled quotes, real dashes and ellipses. */
export function typeset(text: string) {
  return text
    .replace(/(^|[\s([{\u2014\u2013-])"/g, "$1\u201c")
    .replace(/"/g, "\u201d")
    .replace(/(^|[\s([{\u2014\u2013\u201c-])'/g, "$1\u2018")
    .replace(/'/g, "\u2019")
    .replace(/ ?-- ?/g, "\u2014")
    .replace(/\.\.\./g, "\u2026");
}

export function roman(n: number) {
  const marks: [number, string][] = [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [value, mark] of marks) for (; n >= value; n -= value) out += mark;
  return out;
}
