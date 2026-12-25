// The Julia lab's mathematics is the Mandelbrot lab's: the same rule z → z² + c, the same
// escape test and the same orbit walker, with the roles swapped. Here the constant c is
// fixed and the starting point varies. Everything is defined once, in ../mandelbrot/model.js.

import { createOrbitSim, escapeStep, juliaRadius2 } from '../mandelbrot/model.js';

export * from '../mandelbrot/model.js';

/** The start selected when the lab opens: close to the point where the rabbit's three lobes meet. */
export const DEFAULT_START = Object.freeze([-0.26, 0.47]);

/** The orbit walker for a Julia set: params carry the constant (cRe, cIm), the selection is the start. */
export const createJuliaSim = ({ params, selection = DEFAULT_START } = {}) => createOrbitSim({ kind: 'julia', params, selection });

/**
 * The first step at which the orbit of `start` under the constant c passes the escape radius
 * max(2, |c|), or -1 if it has not by step `limit`.
 */
export const juliaEscapeStep = (zRe, zIm, cRe, cIm, limit) => escapeStep(zRe, zIm, cRe, cIm, limit, juliaRadius2(cRe, cIm));

/**
 * Whether the Julia set of c is in one piece, as far as `limit` steps can tell: it is exactly
 * when the orbit of 0 stays bounded (Fatou and Julia), which is the Mandelbrot test for c.
 * Returns the escape step of that orbit, or -1.
 */
export const criticalEscapeStep = (cRe, cIm, limit) => escapeStep(0, 0, cRe, cIm, limit, 4);
