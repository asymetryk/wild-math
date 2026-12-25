import { mountLab } from '../../core/lab-frame.js';
import { harmonographLab } from './lab.js';

// The frame's API is also kept on window for the browser tests and for poking at in the console.
globalThis.wildMath = mountLab(document.getElementById('lab-root'), harmonographLab);
