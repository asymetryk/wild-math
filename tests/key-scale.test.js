// The scale-up arithmetic shared by the cipher labs, checked against whole-number (BigInt)
// arithmetic done the long way, and the meter that draws it, checked with a recording canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOG10_2, SECONDS_PER_YEAR, LOG10_YEAR, LOG10_UNIVERSE, keyCountLog10, symmetricLog10Seconds, worstLog10Seconds,
  bitsForDuration, smallSearch, RSA_RECORD, sieveLog10, rsaLog10Ratio, rsaLog10CoreYears, rsaLog10Seconds,
  trialDivisionLog10, trialDivisionLog10Seconds, RSA_GPU_RECORD, gpuYearLog10CoreYears, group, superscript, bigNumber, describeDuration, universeMultiple, LANDMARKS, METER_RANGE, meterFraction,
} from '../site/js/labs/shared/key-scale.js';
import { drawScaleMeter, meterHeight } from '../site/js/labs/shared/scale-meter.js';

const close = (actual, expected, relative, message) => assert.ok(Math.abs(actual / expected - 1) < relative, `${message ?? ''} got ${actual}, expected about ${expected}`);
/** The average search in whole seconds, by exact integer arithmetic: 2^(bits−1) keys at 10^power a second. */
const exactSeconds = (bits, power) => (2n ** BigInt(bits - 1)) / (10n ** BigInt(power));
const exactYears = (bits, power) => exactSeconds(bits, power) / BigInt(SECONDS_PER_YEAR);

test('a year is 31,557,600 seconds and the logarithms agree with it', () => {
  assert.equal(SECONDS_PER_YEAR, 31557600);
  assert.equal(BigInt(SECONDS_PER_YEAR), 365n * 86400n + 21600n);
  close(10 ** LOG10_YEAR, 31557600, 1e-12);
  close(10 ** (LOG10_UNIVERSE - LOG10_YEAR), 13.8e9, 1e-12);
  close(10 ** keyCountLog10(16), 65536, 1e-12);
});

test('the symmetric table of the plan is reproduced, against exact integer arithmetic', () => {
  // 16 bits at a billion a second: 2^15 / 10^9 s = 32.768 microseconds
  close(10 ** symmetricLog10Seconds(16, 9), 32768 / 1e9, 1e-9);
  assert.equal(describeDuration(symmetricLog10Seconds(16, 9)), '33 microseconds');
  assert.equal(describeDuration(symmetricLog10Seconds(16, 18)), 'less than a microsecond');
  // 56 bits: 2^55 = 36,028,797,018,963,968, so 36,028,797 whole seconds, which is 1.14 years
  assert.equal(2n ** 55n, 36028797018963968n);
  assert.equal(exactSeconds(56, 9), 36028797n);
  close(10 ** symmetricLog10Seconds(56, 9), 36028797.018963968, 1e-9);
  assert.equal(describeDuration(symmetricLog10Seconds(56, 9)), '1.1 years');
  assert.equal(describeDuration(symmetricLog10Seconds(56, 18)), '36 milliseconds');
  // 80 bits: 19 million years at 10^9, 7 days at 10^18
  assert.equal(exactYears(80, 9), 19154273n);
  close(10 ** (symmetricLog10Seconds(80, 9) - LOG10_YEAR), 19154273.76, 1e-7);
  assert.equal(describeDuration(symmetricLog10Seconds(80, 9)), '19 million years');
  assert.equal(exactSeconds(80, 18) / 86400n, 6n, 'six whole days and most of a seventh');
  assert.equal(describeDuration(symmetricLog10Seconds(80, 18)), '7 days');
  // 128 bits: 5 × 10^21 years, and 5 × 10^12 at 10^18
  const years128 = exactYears(128, 9);
  assert.equal(String(years128).length, 22, 'a 22-digit number of years');
  assert.equal(String(years128).slice(0, 3), '539');
  close(10 ** (symmetricLog10Seconds(128, 9) - LOG10_YEAR - 21), Number(years128) / 1e21, 1e-9);
  assert.equal(describeDuration(symmetricLog10Seconds(128, 9)), '5.4 × 10²¹ years');
  assert.equal(describeDuration(symmetricLog10Seconds(128, 18)), '5.4 trillion years');
  // 256 bits: about 2 × 10^60 years, and 2 × 10^51 at 10^18
  const years256 = exactYears(256, 9);
  assert.equal(String(years256).length, 61);
  assert.equal(String(years256).slice(0, 2), '18');
  assert.equal(describeDuration(symmetricLog10Seconds(256, 9)), '1.8 × 10⁶⁰ years');
  assert.equal(describeDuration(symmetricLog10Seconds(256, 18)), '1.8 × 10⁵¹ years');
});

test('every added bit doubles the time, exactly, at every size and speed', () => {
  for (const power of [3, 9, 18, 21]) {
    for (let bits = 8; bits < 4096; bits += bits < 300 ? 1 : 97) {
      const step = symmetricLog10Seconds(bits + 1, power) - symmetricLog10Seconds(bits, power);
      assert.ok(Math.abs(step - LOG10_2) < 1e-9, `${bits} bits at 10^${power}`);
    }
  }
  assert.ok(Math.abs(worstLog10Seconds(40, 9) - symmetricLog10Seconds(40, 9) - LOG10_2) < 1e-12, 'the worst case is twice the average');
  // ten times the speed takes one off the logarithm and no more
  assert.ok(Math.abs(symmetricLog10Seconds(128, 10) - symmetricLog10Seconds(128, 9) + 1) < 1e-12);
});

test('18 million years is about an 80-bit key at a billion a second and about 110 bits at a billion billion', () => {
  const eighteen = LANDMARKS.find((mark) => mark.id === 'eighteen').log10Seconds;
  close(10 ** eighteen, 18e6 * 31557600, 1e-9);
  assert.equal(Math.round(bitsForDuration(eighteen, 9)), 80);
  assert.equal(Math.round(bitsForDuration(eighteen, 18)), 110);
  // and the inverse really is the inverse
  for (const bits of [8, 56, 128, 256]) assert.ok(Math.abs(bitsForDuration(symmetricLog10Seconds(bits, 9), 9) - bits) < 1e-9);
  // by integers: 2^79 keys at 10^9 a second is more than 18 million years, 2^78 is less
  assert.ok(exactYears(80, 9) > 18000000n && exactYears(79, 9) < 18000000n);
  // at 10^18 a second a 128-bit key still takes about 390 times the age of the universe
  assert.equal(universeMultiple(symmetricLog10Seconds(128, 18)), '390 times the age of the universe');
  assert.equal(exactYears(128, 18) / 13800000000n, 390n);
  assert.equal(universeMultiple(symmetricLog10Seconds(80, 9)), null, 'nothing is said below twice the age of the universe');
});

test('a small search is counted exactly', () => {
  assert.deepEqual(smallSearch(256, 8), { average: 16.0625, worst: 32 });
  assert.deepEqual(smallSearch(16, 2), { average: 4.25, worst: 8 });
  // the average of 1, 2, …, K is (K + 1) / 2
  for (const keys of [1, 2, 16, 26, 1024]) {
    let total = 0;
    for (let guess = 1; guess <= keys; guess++) total += guess;
    assert.equal(smallSearch(keys, 1).average, total / keys);
  }
});

test('the RSA estimate reproduces the plan’s table and is tied to the 2020 record', () => {
  assert.deepEqual({ ...RSA_RECORD }, { name: 'RSA-250', bits: 829, coreYears: 2700, year: 2020 });
  assert.equal(rsaLog10Ratio(829), 0);
  close(10 ** rsaLog10CoreYears(829), 2700, 1e-9);
  // the formula by hand for 1024 bits: ln N = 1024 ln 2 = 709.78, cube root 8.9203, ln ln N = 6.5650, to the 2/3 is 3.5058
  const lnN = 1024 * Math.log(2);
  close(sieveLog10(1024) * Math.log(10), 1.9229994 * 8.92027 * 3.50583, 1e-4);
  close(lnN, 709.7827, 1e-6);
  // about 200 times the record, 5 × 10^5 core-years, about 5 hours with a billion cores
  assert.ok(10 ** rsaLog10Ratio(1024) > 150 && 10 ** rsaLog10Ratio(1024) < 260, String(10 ** rsaLog10Ratio(1024)));
  assert.ok(Math.abs(rsaLog10CoreYears(1024) - Math.log10(5e5)) < 0.15);
  const hours = 10 ** rsaLog10Seconds(1024, 9) / 3600;
  assert.ok(hours > 3.5 && hours < 6.5, String(hours));
  // 2048 bits: about 2 × 10^11 times, 6 × 10^14 core-years, 600,000 years with a billion cores
  assert.ok(Math.abs(rsaLog10Ratio(2048) - Math.log10(2e11)) < 0.15, String(rsaLog10Ratio(2048)));
  assert.ok(Math.abs(rsaLog10CoreYears(2048) - Math.log10(6e14)) < 0.15);
  assert.ok(Math.abs(rsaLog10Seconds(2048, 9) - LOG10_YEAR - Math.log10(6e5)) < 0.15);
  // 4096 bits: about 2 × 10^23 times, 5 × 10^26 core-years, 5 × 10^17 years with a billion cores
  assert.ok(Math.abs(rsaLog10Ratio(4096) - Math.log10(2e23)) < 0.15, String(rsaLog10Ratio(4096)));
  assert.ok(Math.abs(rsaLog10CoreYears(4096) - Math.log10(5e26)) < 0.15);
  assert.ok(Math.abs(rsaLog10Seconds(4096, 9) - LOG10_YEAR - Math.log10(5e17)) < 0.15);
});

test('RSA time rises with size, but by far less than doubling per bit, and is nowhere near 2^4096', () => {
  for (let bits = 512; bits <= 8192; bits += 61) {
    const step = rsaLog10Seconds(bits + 1, 9) - rsaLog10Seconds(bits, 9);
    assert.ok(step > 0, `${bits}: more bits is more work`);
    assert.ok(step < LOG10_2 / 10, `${bits}: one more bit multiplies the work by ${10 ** step}, far less than 2`);
  }
  // doubling the key from 2048 to 4096 bits adds about 12 powers of ten, not 617
  const added = rsaLog10Seconds(4096, 9) - rsaLog10Seconds(2048, 9);
  assert.ok(added > 10 && added < 14, String(added));
  assert.ok(rsaLog10CoreYears(4096) < keyCountLog10(4096) / 40, 'the estimate is a vanishing fraction of 2^4096');
  // trial division, the way a toy would do it, faces about 2^2048 candidate divisors
  close(trialDivisionLog10(4096), 2048 * LOG10_2, 1e-12);
  assert.equal(describeDuration(trialDivisionLog10(4096) - 9), '1 × 10⁶⁰⁰ years');
});

test('4096 bits never yields Infinity or NaN, in numbers or in words', () => {
  for (const bits of [8, 256, 1024, 4096, 16384]) {
    for (const value of [keyCountLog10(bits), symmetricLog10Seconds(bits, 9), worstLog10Seconds(bits, 3), rsaLog10Seconds(bits, 9), trialDivisionLog10(bits), meterFraction(symmetricLog10Seconds(bits, 9))]) {
      assert.ok(Number.isFinite(value), `${bits} bits`);
    }
    for (const text of [describeDuration(symmetricLog10Seconds(bits, 9)), describeDuration(rsaLog10Seconds(bits, 0)), bigNumber(keyCountLog10(bits)), bigNumber(keyCountLog10(bits), { spoken: true })]) {
      assert.ok(!/NaN|Infinity|undefined/.test(text) && text.length > 0, `${bits} bits: ${text}`);
    }
  }
  assert.equal(bigNumber(keyCountLog10(4096)), '1 × 10¹²³³');
  assert.equal(bigNumber(keyCountLog10(4096), { spoken: true }), '1 times 10 to the power 1233');
  assert.equal(String(2n ** 4096n).length, 1234, 'which is right: 2^4096 has 1,234 digits');
  assert.equal(describeDuration(NaN), 'an unknown time');
  assert.equal(describeDuration(Infinity), 'an unknown time');
});

test('sizes are put into words a person would use', () => {
  assert.equal(group(65536), '65,536');
  assert.equal(group(999), '999');
  assert.equal(group(1234567), '1,234,567');
  assert.equal(superscript(-21), '⁻²¹');
  assert.equal(bigNumber(Math.log10(390)), '390');
  assert.equal(bigNumber(Math.log10(600000)), '600,000');
  assert.equal(bigNumber(Math.log10(999999)), '1 million');
  assert.equal(bigNumber(Math.log10(19154273)), '19 million');
  assert.equal(bigNumber(Math.log10(5.39e12)), '5.4 trillion');
  assert.equal(bigNumber(21 + Math.log10(5.39)), '5.4 × 10²¹');
  assert.equal(bigNumber(21 + Math.log10(9.99)), '1 × 10²²', 'a mantissa that rounds to ten moves up a power');
  assert.equal(describeDuration(0), '1 second');
  assert.equal(describeDuration(Math.log10(8.5)), '8.5 seconds');
  assert.equal(describeDuration(Math.log10(17.07)), '17 seconds');
  assert.equal(describeDuration(Math.log10(90)), '1.5 minutes');
  assert.equal(describeDuration(Math.log10(2 * 3600)), '2 hours');
  assert.equal(describeDuration(Math.log10(9 * 86400)), '9 days');
  assert.equal(describeDuration(LOG10_YEAR), '1 year');
  assert.equal(describeDuration(LOG10_YEAR + Math.log10(600000)), '600,000 years');
  assert.equal(describeDuration(symmetricLog10Seconds(128, 9), { spoken: true }), '5.4 times 10 to the power 21 years');
});

test('the ruler holds every setting the labs offer, with its landmarks in order', () => {
  assert.deepEqual(LANDMARKS.map((mark) => mark.id), ['second', 'day', 'lifetime', 'eighteen', 'universe']);
  for (let i = 1; i < LANDMARKS.length; i++) assert.ok(LANDMARKS[i].log10Seconds > LANDMARKS[i - 1].log10Seconds);
  close(10 ** LANDMARKS[1].log10Seconds, 86400, 1e-12);
  close(10 ** (LANDMARKS[2].log10Seconds - LOG10_YEAR), 80, 1e-12);
  close(10 ** (LANDMARKS[4].log10Seconds - LOG10_YEAR), 13.8e9, 1e-12);
  // the slowest and fastest real settings of the lab: 256 bits at 10^3, 8 bits at 10^21
  assert.ok(symmetricLog10Seconds(256, 3) < METER_RANGE[1]);
  assert.equal(meterFraction(symmetricLog10Seconds(8, 21)), 0, 'faster than a microsecond sits at the left end');
  assert.equal(meterFraction(-6), 0);
  assert.equal(meterFraction(80), 1);
  assert.equal(meterFraction(37), 0.5);
  assert.equal(meterFraction(1e9), 1);
  assert.equal(meterFraction(NaN), 0);
  for (const mark of LANDMARKS) assert.ok(meterFraction(mark.log10Seconds) > 0 && meterFraction(mark.log10Seconds) < 0.3);
});

/** A stand-in for a canvas context that records what was written and where. */
function recorder(charWidth = 6.2) {
  const texts = [];
  const lines = [];
  const g = new Proxy({ measureText: (text) => ({ width: text.length * charWidth }), fillText: (text, x, y) => texts.push({ text, x, y }), moveTo: (x, y) => lines.push({ x, y }), lineTo: (x, y) => lines.push({ x, y }) }, {
    get: (target, name) => (name in target ? target[name] : () => {}),
    set: () => true,
  });
  return { g, texts, lines };
}

test('the meter draws every landmark and marker inside its width, in order along the ruler', () => {
  for (const width of [200, 320, 344, 640]) {
    const { g, texts, lines } = recorder();
    const markers = [
      { log10Seconds: symmetricLog10Seconds(256, 3), label: 'real 256-bit key: 1.8 × 10⁶⁶ years', colour: '#fff' },
      { log10Seconds: Math.log10(8.5), label: 'this toy: 8.5 seconds', colour: '#0ff' },
    ];
    const placed = drawScaleMeter(g, { width, markers });
    assert.deepEqual(texts.map((t) => t.text), [...LANDMARKS.map((mark) => mark.label), ...markers.map((marker) => marker.label)]);
    assert.deepEqual(placed.landmarks.map((mark) => mark.id), LANDMARKS.map((mark) => mark.id));
    for (let i = 1; i < placed.landmarks.length; i++) {
      assert.ok(placed.landmarks[i].x > placed.landmarks[i - 1].x, 'later landmarks are further right');
      assert.ok(placed.landmarks[i].y > placed.landmarks[i - 1].y, 'and one row lower, so their labels cannot collide');
    }
    assert.ok(placed.markers[0].x > placed.landmarks.at(-1).x, 'the real key is far beyond the age of the universe');
    assert.ok(placed.markers[1].x < placed.landmarks[1].x, 'the toy is between a second and a day');
    for (const t of texts) {
      assert.ok(t.x >= 0 && t.x + t.text.length * 6.2 <= width + 1e-9 || t.text.length * 6.2 > width - 20, `“${t.text}” fits in ${width} px (starts at ${t.x})`);
      assert.ok(t.y > 0 && t.y < meterHeight(markers.length));
    }
    for (const point of lines) assert.ok(point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= meterHeight(markers.length));
    assert.ok(placed.markers.every((marker) => marker.y > placed.axisY) && placed.landmarks.every((mark) => mark.y < placed.axisY));
  }
});

test('the meter moves a marker when the number changes, and clamps one that is off the ruler', () => {
  const at = (log10Seconds) => drawScaleMeter(recorder().g, { width: 320, markers: [{ log10Seconds, label: 'x' }] }).markers[0].x;
  assert.ok(at(symmetricLog10Seconds(129, 9)) > at(symmetricLog10Seconds(128, 9)));
  assert.ok(Math.abs((at(40) - at(30)) - (at(20) - at(10))) < 1e-9, 'equal ratios are equal distances');
  assert.equal(at(-30), 10);
  assert.equal(at(500), 310);
});

test('trial division at a real size: the square root of N candidates, shared out over the stated rate', () => {
  // a 4096-bit N has divisors to try up to 2^2048; at 10^9 a second on each of 10^9 computers that is 2^2048 / 10^18 seconds
  close(trialDivisionLog10Seconds(4096, 18), 2048 * LOG10_2 - 18, 1e-12);
  assert.equal(trialDivisionLog10Seconds(4096, 0), trialDivisionLog10(4096));
  // by whole-number arithmetic: 2^32 / 10^3 = 4,294,967 seconds for a 64-bit N at a thousand a second
  close(10 ** trialDivisionLog10Seconds(64, 3), Number((2n ** 32n) / 1000n), 1e-6);
  assert.equal(describeDuration(trialDivisionLog10Seconds(64, 3)), '50 days');
  assert.ok(trialDivisionLog10Seconds(1024, 18) > rsaLog10Seconds(1024, 9) + 100, 'far worse than the sieve at every real size');
  for (const bits of [512, 1024, 2048, 4096]) assert.ok(Number.isFinite(trialDivisionLog10Seconds(bits, 21)));
});

test('the 2026 GPU factoring run is recorded apart from the calibration, and the gap between them is stated honestly', () => {
  assert.deepEqual({ ...RSA_GPU_RECORD }, { name: 'RSA-896', bits: 896, gpuYears: 30, year: 2026 });
  assert.throws(() => { RSA_GPU_RECORD.bits = 1; }, TypeError);
  assert.deepEqual({ ...RSA_RECORD }, { name: 'RSA-250', bits: 829, coreYears: 2700, year: 2020 }, 'the calibration point is unchanged');
  // the scale puts 896 bits at about 1.8 × 10^4 core-years: 6 to 7 times the 829-bit run
  close(10 ** rsaLog10CoreYears(896), 1.8e4, 0.1);
  assert.ok(10 ** rsaLog10Ratio(896) > 5.5 && 10 ** rsaLog10Ratio(896) < 7.5, String(10 ** rsaLog10Ratio(896)));
  // so one reported GPU-year stands for roughly 600 of the scale's core-years
  close(10 ** gpuYearLog10CoreYears(), 10 ** rsaLog10CoreYears(896) / 30, 1e-12);
  assert.ok(10 ** gpuYearLog10CoreYears() > 450 && 10 ** gpuYearLog10CoreYears() < 750, String(10 ** gpuYearLog10CoreYears()));
});
