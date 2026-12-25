import { mountLab } from '../../core/lab-frame.js';
import { crackTheKeyLab } from './lab.js';

globalThis.wildMath = mountLab(document.getElementById('lab-root'), crackTheKeyLab);
