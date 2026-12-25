import { mountLab } from '../../core/lab-frame.js';
import { tinyRsaLab } from './lab.js';

globalThis.wildMath = mountLab(document.getElementById('lab-root'), tinyRsaLab);
