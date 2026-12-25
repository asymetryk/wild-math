import { mountLab } from '../../core/lab-frame.js';
import { grayScottLab } from './lab.js';

globalThis.wildMath = mountLab(document.getElementById('lab-root'), grayScottLab);
