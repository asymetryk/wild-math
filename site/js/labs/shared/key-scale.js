// The honest scale-up: how long a search would take at real key sizes. Numbers only, no DOM,
// shared by the cipher labs and tested in tests/key-scale.test.js.
//
// Everything is done in base-ten logarithms, because 2 to the power 4096 does not fit in a
// JavaScript number. A duration is carried as log10 of its length in seconds.

export const LOG10_2 = Math.log10(2);
export const SECONDS_PER_YEAR = 365.25 * 86400; // the Julian year, 31,557,600 seconds
export const LOG10_YEAR = Math.log10(SECONDS_PER_YEAR);
export const UNIVERSE_YEARS = 13.8e9; // age of the universe, to three figures
export const LOG10_UNIVERSE = Math.log10(UNIVERSE_YEARS) + LOG10_YEAR;

// ---------- symmetric keys: try every key

/** log10 of the number of keys with this many bits: 2 to the power bits. */
export const keyCountLog10 = (bits) => bits * LOG10_2;

/**
 * log10 of the seconds an average search takes: half the keys, 2 to the power (bits − 1),
 * divided by the guesses made each second (given as a power of ten).
 */
export const symmetricLog10Seconds = (bits, log10Rate) => (bits - 1) * LOG10_2 - log10Rate;

/** log10 of the seconds the unluckiest search takes: every key. */
export const worstLog10Seconds = (bits, log10Rate) => bits * LOG10_2 - log10Rate;

/** The key size, in bits, whose average search lasts this long at this speed. */
export const bitsForDuration = (log10Seconds, log10Rate) => (log10Seconds + log10Rate) / LOG10_2 + 1;

/**
 * The same for a small search counted exactly: `keys` keys tried in order at `rate` guesses a
 * second. The average is (keys + 1) / 2 guesses when the right key is equally likely to be anywhere.
 */
export function smallSearch(keys, rate) {
  return { average: (keys + 1) / 2 / rate, worst: keys / rate };
}

// ---------- RSA: nobody tries keys, they factor the modulus

/** The factoring record the estimate is tied to: RSA-250, 829 bits, February 2020, about 2,700 core-years. */
export const RSA_RECORD = Object.freeze({ name: 'RSA-250', bits: 829, coreYears: 2700, year: 2020 });

/**
 * log10 of the general number field sieve's cost for a modulus of this many bits, from the
 * usual formula exp((64/9)^(1/3) · (ln N)^(1/3) · (ln ln N)^(2/3)). The formula leaves out a
 * term the theory does not pin down, so only ratios of it mean anything.
 */
export function sieveLog10(bits) {
  const lnN = bits * Math.LN2;
  return (Math.cbrt(64 / 9) * Math.cbrt(lnN) * Math.log(lnN) ** (2 / 3)) / Math.LN10;
}

/** log10 of how many times more work than the 829-bit record. */
export const rsaLog10Ratio = (bits) => sieveLog10(bits) - sieveLog10(RSA_RECORD.bits);

/** log10 of the core-years to factor a modulus of this size, scaled from the record. Orders of magnitude only. */
export const rsaLog10CoreYears = (bits) => Math.log10(RSA_RECORD.coreYears) + rsaLog10Ratio(bits);

/** log10 of the seconds that takes with this many cores (given as a power of ten). */
export const rsaLog10Seconds = (bits, log10Cores) => rsaLog10CoreYears(bits) + LOG10_YEAR - log10Cores;

/** log10 of the candidate divisors plain trial division would face: up to the square root of the modulus. */
export const trialDivisionLog10 = (bits) => (bits / 2) * LOG10_2;

/** log10 of the seconds trial division would need to try every candidate up to the square root, at 10^log10Rate divisions a second. */
export const trialDivisionLog10Seconds = (bits, log10Rate) => trialDivisionLog10(bits) - log10Rate;

/**
 * The largest RSA challenge number factored in public when the RSA lab was written: RSA-896,
 * September 2026, on graphics processors, reported as about 30 GPU-years. Its cost is in a
 * different unit from RSA_RECORD's core-years, so the estimate above is not scaled from it.
 * It is here so that the pages can say how far the two measurements are apart.
 */
export const RSA_GPU_RECORD = Object.freeze({ name: 'RSA-896', bits: 896, gpuYears: 30, year: 2026 });

/** log10 of how many of the scale's core-years one reported GPU-year of the 2026 run stands for. Very rough. */
export const gpuYearLog10CoreYears = () => rsaLog10CoreYears(RSA_GPU_RECORD.bits) - Math.log10(RSA_GPU_RECORD.gpuYears);

// ---------- saying a size in words

const SUPERSCRIPT = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export const superscript = (n) => String(n).split('').map((c) => SUPERSCRIPT[c] ?? c).join('');

/** A whole number with commas between the thousands, the same in every browser. */
export const group = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Two significant figures of a positive number below a million, as text. */
function twoFigures(value) {
  const rounded = Number(value.toPrecision(2));
  return rounded >= 1000 ? group(rounded) : String(rounded);
}

const NAMED = [[12, 'trillion'], [9, 'billion'], [6, 'million']];

/**
 * A positive quantity given by its log10, to two figures: "390", "600,000", "19 million" or
 * "5.4 × 10²¹". With `spoken`, powers are written out: "5.4 times 10 to the power 21".
 */
export function bigNumber(log10Value, { spoken = false } = {}) {
  if (!Number.isFinite(log10Value)) return 'an unknown number';
  if (log10Value < 15) {
    // Round first, so that 999,999 becomes "1 million" and never "1,000,000".
    const rounded = Number((10 ** log10Value).toPrecision(2));
    for (const [power, name] of NAMED) {
      if (rounded >= 10 ** power) return `${twoFigures(rounded / 10 ** power)} ${name}`;
    }
    return twoFigures(rounded);
  }
  let exponent = Math.floor(log10Value);
  let mantissa = Number((10 ** (log10Value - exponent)).toPrecision(2));
  if (mantissa >= 10) { mantissa = 1; exponent += 1; }
  return spoken ? `${mantissa} times 10 to the power ${exponent}` : `${mantissa} × 10${superscript(exponent)}`;
}

const SHORT_UNITS = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1], ['millisecond', 1e-3], ['microsecond', 1e-6]];

/** A duration given as log10 seconds, in the unit a person would use: "33 microseconds", "1.1 years", "5.4 × 10²¹ years". */
export function describeDuration(log10Seconds, options = {}) {
  if (!Number.isFinite(log10Seconds)) return 'an unknown time';
  if (log10Seconds < -6) return 'less than a microsecond';
  const log10Years = log10Seconds - LOG10_YEAR;
  if (log10Years >= 0) {
    const text = bigNumber(log10Years, options);
    return `${text} ${text === '1' ? 'year' : 'years'}`;
  }
  const seconds = 10 ** log10Seconds;
  const [unit, length] = SHORT_UNITS.find(([, size]) => seconds >= size) ?? SHORT_UNITS.at(-1);
  const text = twoFigures(seconds / length);
  return `${text} ${unit}${text === '1' ? '' : 's'}`;
}

/** "390 times the age of the universe", or null for anything shorter than twice that age. */
export function universeMultiple(log10Seconds, options = {}) {
  const ratio = log10Seconds - LOG10_UNIVERSE;
  return ratio >= LOG10_2 ? `${bigNumber(ratio, options)} times the age of the universe` : null;
}

// ---------- the ruler the meter draws

/** Marks on the ruler, shortest first. The 18 million years is one mark among the others. */
export const LANDMARKS = Object.freeze([
  { id: 'second', label: '1 second', log10Seconds: 0 },
  { id: 'day', label: '1 day', log10Seconds: Math.log10(86400) },
  { id: 'lifetime', label: 'a lifetime of 80 years', log10Seconds: Math.log10(80) + LOG10_YEAR },
  { id: 'eighteen', label: '18 million years', log10Seconds: Math.log10(18e6) + LOG10_YEAR },
  { id: 'universe', label: 'age of the universe', log10Seconds: LOG10_UNIVERSE },
].map(Object.freeze));

/** The ruler runs from a microsecond to 10 to the power 80 seconds, which holds every setting the labs offer. */
export const METER_RANGE = Object.freeze([-6, 80]);

/** Where a duration sits along the ruler, from 0 at the left end to 1 at the right. Clamped. */
export function meterFraction(log10Seconds, range = METER_RANGE) {
  const f = (log10Seconds - range[0]) / (range[1] - range[0]);
  return Number.isFinite(f) ? Math.min(1, Math.max(0, f)) : 0;
}
