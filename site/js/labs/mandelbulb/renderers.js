// The two ways the Mandelbulb lab makes its picture. Both send one ray per pixel and use the
// same arithmetic:
//
//   WebGL  a fragment shader on the graphics chip, fast enough to redraw while a finger moves;
//   CPU    shadeRay() from model.js in ordinary JavaScript, a few milliseconds at a time,
//          coarse blocks first. Used where WebGL is missing, too imprecise, software-only or lost.
//
// The shader below is model.js written again in GLSL: de() is estimateAt(), the loop in
// main() is march() and the rest of main() is shadeRay(). Keep them in step. The constants
// are pasted in from model.js.

import {
  BAILOUT, FAR, DR_MAX, TINY, MAX_ITERATIONS, STEP, NEAR_MISS, AMBIENT, TRAP_LOW, TRAP_HIGH, QUALITY, shadeRay,
} from './model.js';

const glsl = (x) => (Number.isInteger(x) && Math.abs(x) < 1e6 ? x.toFixed(1) : x.toExponential());
const MAX_STEPS = Math.max(...Object.values(QUALITY).map((q) => q.steps));

const VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

export const FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec3 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uDist;
uniform float uTan;
uniform float uBound;
uniform float uPower;
uniform float uIter;
uniform float uSteps;
uniform float uPixel;
uniform float uMinEps;
uniform vec3 uLight;
uniform float uShade;
uniform vec3 uBg;
uniform vec3 uStops[5];

const float BAILOUT = ${glsl(BAILOUT)};
const float FAR = ${glsl(FAR)};
const float DR_MAX = ${glsl(DR_MAX)};
const float TINY = ${glsl(TINY)};
const float STEP = ${glsl(STEP)};
const float NEAR_MISS = ${glsl(NEAR_MISS)};
const float AMBIENT = ${glsl(AMBIENT)};
const float TRAP_LOW = ${glsl(TRAP_LOW)};
const float TRAP_HIGH = ${glsl(TRAP_HIGH)};

float trapOut;

// estimateAt() in model.js
float de(vec3 c) {
  vec3 v = c;
  float dr = 1.0;
  float r = length(v);
  float trap = 4.0;
  bool escaped = false;
  for (int i = 1; i <= ${MAX_ITERATIONS}; i++) {
    if (!escaped) {
      if (r > BAILOUT) escaped = true;
      else if (i > 1) trap = min(trap, r);
    }
    if (float(i) >= uIter || r > FAR) break;
    float rn1 = 0.0;
    vec3 p = vec3(0.0);
    if (r > TINY) {
      rn1 = pow(r, uPower - 1.0);
      float rn = rn1 * r;
      float theta = uPower * acos(clamp(v.z / r, -1.0, 1.0));
      float phi = uPower * ((abs(v.x) + abs(v.y) > 0.0) ? atan(v.y, v.x) : 0.0);
      float s = rn * sin(theta);
      p = vec3(s * cos(phi), s * sin(phi), rn * cos(theta));
    }
    dr = uPower * rn1 * dr + 1.0;
    dr = min(dr, DR_MAX);
    v = p + c;
    r = length(v);
  }
  trapOut = trap;
  if (!escaped) return 0.0;
  return 0.5 * r * log(r / BAILOUT) / dr;
}

vec3 ramp(float t) {
  float x = clamp(t, 0.0, 1.0) * 4.0;
  vec3 c = uStops[0];
  for (int i = 0; i < 4; i++) {
    c = mix(c, uStops[i + 1], clamp(x - float(i), 0.0, 1.0));
  }
  return c;
}

void main() {
  vec3 rd = normalize(-uEye + (vUv.x * uRight + vUv.y * uUp) * uTan);
  vec3 ro = uEye * uDist;
  vec3 col = uBg;
  float b = dot(ro, rd);
  float disc = b * b - (uDist * uDist - uBound * uBound);
  if (disc > 0.0) {
    float root = sqrt(disc);
    float t0 = max(0.0, -b - root);
    float t1 = -b + root;
    // march() in model.js
    float t = t0;
    float d = 0.0;
    float eps = uMinEps;
    bool hit = false;
    bool outside = false;
    for (int i = 0; i < ${MAX_STEPS}; i++) {
      if (float(i) >= uSteps) break;
      d = de(ro + rd * t);
      eps = max(uMinEps, uPixel * t);
      if (d < eps) { hit = true; break; }
      t += d * STEP;
      if (t > t1) { outside = true; break; }
    }
    if (!hit && !outside && d < NEAR_MISS * eps) hit = true;
    if (hit) {
      // the rest of shadeRay() in model.js
      eps = max(uMinEps, uPixel * t);
      vec3 p = ro + rd * (t - eps);
      de(p);
      float trap = trapOut;
      float hh = 0.7 * eps;
      vec3 nor = vec3(1.0, -1.0, -1.0) * de(p + vec3(1.0, -1.0, -1.0) * hh)
        + vec3(-1.0, -1.0, 1.0) * de(p + vec3(-1.0, -1.0, 1.0) * hh)
        + vec3(-1.0, 1.0, -1.0) * de(p + vec3(-1.0, 1.0, -1.0) * hh)
        + vec3(1.0, 1.0, 1.0) * de(p + vec3(1.0, 1.0, 1.0) * hh);
      float nl = length(nor);
      nor = nl > 0.0 ? nor / nl : -rd;
      float reach = 0.02 * uBound + 3.0 * eps;
      float occluded = 0.0;
      float weight = 1.0;
      for (int k = 1; k <= 4; k++) {
        float away = float(k) * reach;
        occluded += weight * max(0.0, 1.0 - 2.0 * de(p + nor * away) / away);
        weight *= 0.6;
      }
      float open = clamp(1.0 - uShade * 0.6 * occluded, 0.04, 1.0);
      float lit = max(0.0, dot(nor, uLight));
      vec3 hv = uLight - rd;
      float hl = length(hv);
      if (hl > 0.0) hv /= hl;
      float gloss = 0.22 * pow(max(0.0, dot(nor, hv)), 24.0);
      float low = TRAP_LOW * (1.0 - 1.0 / uPower);
      vec3 base = ramp((trap - low) / (TRAP_HIGH - low));
      float bright = (AMBIENT + (1.0 - AMBIENT) * lit) * open;
      float fog = 0.3 * clamp((t - t0) / max(1e-9, t1 - t0), 0.0, 1.0);
      vec3 c = min(vec3(1.0), base * bright + gloss * open);
      col = mix(c, uBg, fog);
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/**
 * A WebGL renderer, or { error } saying in plain words why there is none.
 * With `strict`, a software-only WebGL is refused: the CPU renderer is the better fallback.
 */
export function createGlRenderer({ strict = true } = {}) {
  let canvas;
  let gl;
  try {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const options = { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: strict };
    gl = canvas.getContext('webgl', options) || canvas.getContext('experimental-webgl', options);
  } catch {
    gl = null;
  }
  if (!gl) return { error: strict ? 'this browser has no hardware WebGL' : 'this browser has no WebGL' };
  const precision = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
  if (!precision || precision.precision < 23) return { error: 'the graphics chip cannot do the arithmetic precisely enough' };

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vertex = compile(gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (vertex && fragment) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
  }
  if (!vertex || !fragment || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return { error: 'the graphics chip refused the drawing program' };
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.SCISSOR_TEST);
  const at = (name) => gl.getUniformLocation(program, name);
  const U = Object.fromEntries(['uEye', 'uRight', 'uUp', 'uDist', 'uTan', 'uBound', 'uPower', 'uIter', 'uSteps', 'uPixel', 'uMinEps', 'uLight', 'uShade', 'uBg', 'uStops']
    .map((name) => [name, at(name)]));
  const pixel = new Uint8Array(4);

  let lost = false;
  let whenLost = null;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    whenLost?.();
  });

  return {
    kind: 'webgl',
    canvas,
    get lost() { return lost || gl.isContextLost(); },
    onLost(fn) { whenLost = fn; },
    /** For tests: throw the context away, as a phone does when it is short of memory. */
    lose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },

    /** Prepare a picture of scene.size pixels a side. */
    begin(scene) {
      if (canvas.width !== scene.size) canvas.width = canvas.height = scene.size;
      gl.viewport(0, 0, scene.size, scene.size);
      gl.uniform3fv(U.uEye, scene.eye);
      gl.uniform3fv(U.uRight, scene.right);
      gl.uniform3fv(U.uUp, scene.up);
      gl.uniform1f(U.uDist, scene.dist);
      gl.uniform1f(U.uTan, scene.tan);
      gl.uniform1f(U.uBound, scene.bound);
      gl.uniform1f(U.uPower, scene.n);
      gl.uniform1f(U.uIter, scene.N);
      gl.uniform1f(U.uSteps, scene.steps);
      gl.uniform1f(U.uPixel, scene.pixel);
      gl.uniform1f(U.uMinEps, scene.minEps);
      gl.uniform3fv(U.uLight, scene.light);
      gl.uniform1f(U.uShade, scene.shade);
      gl.uniform3fv(U.uBg, scene.bg);
      gl.uniform3fv(U.uStops, scene.stops.flat());
    },

    /**
     * Draw rows y0 (inclusive) to y1 (exclusive), counted from the TOP of the picture, and
     * wait for the graphics chip to finish. Returns the milliseconds it took.
     */
    rows(y0, y1) {
      const size = canvas.width;
      const started = performance.now();
      gl.scissor(0, size - y1, size, y1 - y0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, size - y1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return performance.now() - started;
    },
  };
}

/** Block sizes of the CPU renderer's passes: coarse first, every pixel last. */
const STRIDES = [8, 4, 2, 1];

/** The fallback: shadeRay() for every pixel, in passes, a few milliseconds per call. */
export function createCpuRenderer() {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  let image = null;
  let data = null; // packed pixels
  let scene = null;
  let pass = 0;
  let y = 0;
  let busy = false;
  let shown = false; // the first pass of the current scene is complete
  const rgb = [0, 0, 0];

  function fill(size, x, yy, stride, value) {
    const x1 = Math.min(size, x + stride);
    const y1 = Math.min(size, yy + stride);
    for (let row = yy; row < y1; row++) data.fill(value, row * size + x, row * size + x1);
  }

  return {
    kind: 'cpu',
    canvas,
    get busy() { return busy; },
    /** False until the first coarse pass of the newest scene is done: keep showing the old picture until then. */
    get shown() { return shown; },
    get pass() { return pass; },
    passes: STRIDES.length,

    begin(next) {
      scene = next;
      if (!image || image.width !== scene.size) {
        canvas.width = canvas.height = scene.size;
        image = g.createImageData(scene.size, scene.size);
        data = new Uint32Array(image.data.buffer);
      }
      pass = 0;
      y = 0;
      busy = true;
      shown = false;
    },

    /** Spend about `ms` milliseconds. Returns true if there is something new to show. */
    work(ms) {
      if (!busy) return false;
      const { size } = scene;
      const end = performance.now() + ms;
      let finishedPass = false;
      while (busy) {
        const stride = STRIDES[pass];
        const skip = pass > 0 ? stride * 2 : 0; // pixels the pass before already did
        while (y < size) {
          for (let x = 0; x < size; x += stride) {
            if (skip && x % skip === 0 && y % skip === 0) continue;
            // Each block takes the colour of its top left pixel, so the last pass leaves every
            // pixel with its own ray.
            shadeRay(scene, ((x + 0.5) / size) * 2 - 1, 1 - ((y + 0.5) / size) * 2, rgb);
            const value = (255 << 24) | (Math.round(rgb[2] * 255) << 16) | (Math.round(rgb[1] * 255) << 8) | Math.round(rgb[0] * 255);
            fill(size, x, y, stride, value);
          }
          y += stride;
          if (performance.now() >= end) break;
        }
        if (y >= size) {
          finishedPass = true;
          shown = true;
          pass++;
          y = 0;
          if (pass >= STRIDES.length) { busy = false; pass = STRIDES.length - 1; }
        }
        if (performance.now() >= end) break;
      }
      if (shown) g.putImageData(image, 0, 0);
      return shown && (finishedPass || pass > 0);
    },
  };
}
