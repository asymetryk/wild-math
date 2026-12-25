// Every lab's explorer content, in gallery order. The proofs page reads this list; each lab
// imports its own file directly.

import { kuramotoExplore } from './kuramoto.js';
import { recurrencesExplore } from './recurrences.js';
import { mandelbrotExplore } from './mandelbrot.js';
import { juliaExplore } from './julia.js';
import { lorenzExplore } from './lorenz.js';
import { cliffordExplore } from './clifford.js';
import { phyllotaxisExplore } from './phyllotaxis.js';
import { superformulaExplore } from './superformula.js';
import { harmonographExplore } from './harmonograph.js';
import { grayScottExplore } from './gray-scott.js';
import { automataExplore } from './automata.js';
import { mandelbulbExplore } from './mandelbulb.js';
import { hopfExplore } from './hopf.js';
import { threeBodyExplore } from './three-body.js';
import { crackTheKeyExplore } from './crack-the-key.js';
import { tinyRsaExplore } from './tiny-rsa.js';

export const EXPLORE = [
  kuramotoExplore, recurrencesExplore, mandelbrotExplore, juliaExplore, lorenzExplore,
  cliffordExplore, phyllotaxisExplore, superformulaExplore, harmonographExplore,
  grayScottExplore, automataExplore, mandelbulbExplore, hopfExplore, threeBodyExplore,
  crackTheKeyExplore, tinyRsaExplore,
];

export const exploreFor = (labId) => EXPLORE.find((content) => content.lab === labId) ?? null;
