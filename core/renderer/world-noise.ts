// Noise for a 3D world's own shaders (stains, puddles, clouds, brush strokes). Computing several octaves of noise for
// every pixel is what a render without a graphics card spends most of its time on; baked once into a tiling 3D texture
// it is one read. It says nothing about the look: what the noise is used for is the world's.
import * as THREE from "three";

export type NoiseOptions = {
  /** Texels along each side. */
  size?: number;
  /** Cells of the lowest octave along each side: the noise repeats after `cells` units of the shader's coordinate. */
  cells?: number;
  octaves?: number;
  seed?: number;
};

/** A tiling noise in 0..1, averaging about one half: `uniform highp sampler3D`, read with `noise3` (NOISE_GLSL). */
export const bakeNoise = ({ size = 64, cells = 8, octaves = 3, seed = 1 }: NoiseOptions = {}) => {
  const data = new Uint8Array(size ** 3);
  const sum = new Float32Array(size ** 3);
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells * 2 ** o;
    const gain = 0.5 ** o;
    total += gain;
    // One value at each corner of the octave's grid, from an integer hash (the same in every tab and on every machine).
    const grid = new Float32Array(n ** 3);
    for (let i = 0; i < grid.length; i++) {
      let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(seed + o * 7919, 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
      h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
      grid[i] = ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
    }
    const at = Array.from({ length: size }, (_, i) => {
      const p = (i * n) / size;
      const a = Math.floor(p);
      const t = p - a;
      return { a, b: (a + 1) % n, t: t * t * (3 - 2 * t) };
    });
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    for (let z = 0, k = 0; z < size; z++)
      for (let y = 0; y < size; y++) {
        const [Y, Z] = [at[y], at[z]];
        const rows = [(Z.a * n + Y.a) * n, (Z.a * n + Y.b) * n, (Z.b * n + Y.a) * n, (Z.b * n + Y.b) * n];
        for (let x = 0; x < size; x++, k++) {
          const X = at[x];
          const [p, q, r, s] = rows.map((row) => mix(grid[row + X.a], grid[row + X.b], X.t));
          sum[k] += gain * mix(mix(p, q, Y.t), mix(r, s, Y.t), Z.t);
        }
      }
  }
  for (let k = 0; k < data.length; k++) data[k] = Math.round((sum[k] / total) * 255);
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
};

/** For the top of a fragment shader; `cells` as given to bakeNoise. */
export const NOISE_GLSL = "float noise3(highp sampler3D map, vec3 p, float cells) { return texture(map, p / cells).r; }\n";
