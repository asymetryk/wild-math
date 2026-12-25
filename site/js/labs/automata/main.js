import { mountLab } from '../../core/lab-frame.js';
import { automataLab } from './lab.js';

globalThis.wildMath = mountLab(document.getElementById('lab-root'), automataLab);
