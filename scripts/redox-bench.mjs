// ReDoS benchmark for the number-validation regex shape (iteration #68).
// Old: /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/  — \d+ and \d* can
// re-split the same digit run → quadratic backtracking on "digits+e+junk".
// New: /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/ — the dot is a
// literal gate; a trailing digit run has exactly one consumer → linear.
const OLD = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const NEW = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

// Language equivalence probe: same accept/reject set on 53 cases.
const cases = ["5", "5.", "5.5", ".5", "-5", "+5", "5e3", "5E-3", ".5e+2", "5.5.5", "abc", "", "5,5", "１２３", "--5", "5..", "e5", ".", "-", "+", "0", "00", "0.0", "1e", "1e+", "1e+5", "12.", ".12", "12.34e5", " 5", "5 ", "5\n", "NaN", "Infinity", "1e999", "0x10", "1_000", "٥", "12 345", "1.2.3e4", "-", "1.2e", "e", "1e5.5", ".e5", "5.5e5.5", "12345678901234567890", "1.", "..", ".e", "+.5", "-.5e-5"];
let mismatch = 0;
for (const c of cases) if (OLD.test(c) !== NEW.test(c)) { mismatch++; console.log("MISMATCH:", JSON.stringify(c), OLD.test(c), NEW.test(c)); }
console.log(`equivalence: ${mismatch === 0 ? "IDENTICAL language" : `${mismatch} mismatches!`} (${cases.length} cases)`);

// Hostile input: long digit run + e + junk → forces full backtrack exploration.
for (const n of [5000, 10000, 20000, 32767]) {
  const hostile = "7".repeat(n) + "e5x";
  for (const [name, re] of [["old", OLD], ["new", NEW]]) {
    const t0 = process.hrtime.bigint();
    re.test(hostile);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    console.log(`n=${n} ${name}: ${ms.toFixed(1)} ms`);
  }
}
