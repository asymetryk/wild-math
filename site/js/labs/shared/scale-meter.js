// The scale-up meter: one ruler of time, from a microsecond to far past the age of the
// universe, with a few landmarks above it and the lab's own markers below. It only needs a
// canvas 2D context, so it has no DOM code of its own. The numbers come from key-scale.js.

import { LANDMARKS, METER_RANGE, meterFraction } from './key-scale.js';

export const METER_ROW = 14; // height of one row of labels, in pixels
const PAD = 10;
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** The height the meter needs for this many markers. */
export const meterHeight = (markers = 2, landmarks = LANDMARKS.length) => 6 + landmarks * METER_ROW + 16 + markers * (METER_ROW + 2) + 6;

/**
 * Draw the meter. `markers` are { log10Seconds, label, colour }, drawn below the ruler in the
 * order given. `colours` are { text, faint, line }. Returns where everything was put, in
 * pixels, so the caller (and the tests) can check nothing fell off the edge.
 */
export function drawScaleMeter(g, { width, markers = [], landmarks = LANDMARKS, range = METER_RANGE, colours = {} }) {
  const ink = { text: '#e8ecf8', faint: 'rgba(232, 236, 248, 0.5)', line: 'rgba(163, 174, 203, 0.45)', ...colours };
  const left = PAD;
  const right = width - PAD;
  const xAt = (log10Seconds) => left + meterFraction(log10Seconds, range) * (right - left);
  const axisY = 6 + landmarks.length * METER_ROW + 6;
  const placed = { axisY, landmarks: [], markers: [] };

  /** Text just to the right of x, pulled back to the left when it would run off the ruler. */
  const label = (text, x, y) => {
    const w = g.measureText(text).width;
    const start = Math.max(left, Math.min(x + 4, right - w));
    g.textAlign = 'left';
    g.fillText(text, start, y);
    return start;
  };

  g.lineWidth = 1;
  g.textBaseline = 'middle';

  // the ruler, with a small tick every ten powers of ten
  g.strokeStyle = ink.line;
  g.beginPath();
  g.moveTo(left, axisY);
  g.lineTo(right, axisY);
  for (let power = Math.ceil(range[0] / 10) * 10; power <= range[1]; power += 10) {
    g.moveTo(xAt(power), axisY - 3);
    g.lineTo(xAt(power), axisY + 3);
  }
  g.stroke();

  // landmarks: a staircase of labels going down to the right, each with a line to the ruler
  g.font = `500 11px ${SANS}`;
  landmarks.forEach((mark, row) => {
    const x = xAt(mark.log10Seconds);
    const y = 6 + row * METER_ROW + METER_ROW / 2;
    g.strokeStyle = ink.line;
    g.beginPath();
    g.moveTo(x, y - 4);
    g.lineTo(x, axisY);
    g.stroke();
    g.fillStyle = mark.id === 'eighteen' ? ink.text : ink.faint;
    const textX = label(mark.label, x, y);
    placed.landmarks.push({ id: mark.id, x, y, textX });
  });

  // the lab's markers: a pointer on the ruler and a line of text under it
  g.font = `600 11.5px ${SANS}`;
  markers.forEach((marker, row) => {
    const x = xAt(marker.log10Seconds);
    const y = axisY + 16 + row * (METER_ROW + 2) + METER_ROW / 2;
    g.strokeStyle = g.fillStyle = marker.colour ?? ink.text;
    g.beginPath();
    g.moveTo(x, axisY + 2);
    g.lineTo(x, y - 5);
    g.stroke();
    g.beginPath();
    g.moveTo(x, axisY + 1);
    g.lineTo(x - 4, axisY + 8);
    g.lineTo(x + 4, axisY + 8);
    g.closePath();
    g.fill();
    const textX = label(marker.label, x, y);
    placed.markers.push({ x, y, textX });
  });
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  return placed;
}
