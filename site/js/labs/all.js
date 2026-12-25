// Every lab definition in one list, for the tests and for anything that needs to look across
// labs. A lab's lab.js must be importable without a browser: no DOM access at the top level,
// only inside createView and the functions it calls.

import { kuramotoLab } from './kuramoto/lab.js';
import { recurrencesLab } from './recurrences/lab.js';
import { mandelbrotLab } from './mandelbrot/lab.js';
import { juliaLab } from './julia/lab.js';
import { lorenzLab } from './lorenz/lab.js';
import { cliffordLab } from './clifford/lab.js';
import { phyllotaxisLab } from './phyllotaxis/lab.js';
import { superformulaLab } from './superformula/lab.js';
import { harmonographLab } from './harmonograph/lab.js';
import { grayScottLab } from './gray-scott/lab.js';
import { automataLab } from './automata/lab.js';
import { mandelbulbLab } from './mandelbulb/lab.js';
import { hopfLab } from './hopf/lab.js';
import { threeBodyLab } from './three-body/lab.js';
import { crackTheKeyLab } from './crack-the-key/lab.js';
import { tinyRsaLab } from './tiny-rsa/lab.js';

export const ALL_LABS = [
  kuramotoLab, recurrencesLab, mandelbrotLab, juliaLab, lorenzLab, cliffordLab,
  phyllotaxisLab, superformulaLab, harmonographLab, grayScottLab, automataLab,
  mandelbulbLab, hopfLab, threeBodyLab, crackTheKeyLab, tinyRsaLab,
];

export const labDefinition = (id) => ALL_LABS.find((lab) => lab.id === id) ?? null;
