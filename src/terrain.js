import * as T from '../vendor/three.module.min.js';
import { SITE_SIZE, CELL_SIZE, clamp, mix, random, smooth } from './config.js';

const CELLS = Math.round(SITE_SIZE / CELL_SIZE);
const GRID = CELLS + 1;
const HALF = SITE_SIZE / 2;
const CHUNK = 32;
const AREA = CELL_SIZE ** 2;
const index = (x, z) => z * GRID + x;
const coord = v => (v + HALF) / CELL_SIZE;

export const roadX = z => 18 + Math.sin(z * .047) * 5 + z * .024;

export function siteHeight(style, seed, x, z) {
  const phase = (seed % 1009) * .013;
  const n = Math.sin(x * .046 + phase) * Math.cos(z * .058 - phase) * .56
    + Math.cos(x * .109 + z * .084 + phase) * .37
    + Math.sin(x * .26 - z * .29 + phase * .7) * .11;
  const work = smooth(13, 49, Math.hypot(x * .91, (z - 11) * .72));
  const lane = 1 - smooth(2.4, 5, Math.abs(x - roadX(z)));
  let height = n * (.18 + 1.65 * work) * (1 - lane * .83);
  if (style === 'country') {
    height += Math.exp(-((x + 38) ** 2 / 470 + (z - 42) ** 2 / 710)) * 3.5 * work;
    height += Math.exp(-((x - 37) ** 2 / 800 + (z + 41) ** 2 / 650)) * 4.7 * work;
  }
  if (style === 'quarry') {
    const shelf = Math.max(0, -x * .79 + z * .21 - 21);
    height += (Math.floor(shelf / 10) + smooth(8.7, 10, shelf % 10)) * 1.65;
  }
  if (style === 'coast') {
    height -= smooth(25, 55, -x + z * .10) * 5.4;
    height += Math.sin(x * .118 + z * .067 + phase) ** 2 * work * .95;
  }
  const spoil = [[-9,24,1.22,5],[-15,33,1.85,7],[12,37,2.1,7],[6,-19,1.15,5]];
  for (const [px, pz, h, r] of spoil) {
    const d = Math.hypot(x - px, (z - pz) * .85) / r;
    height += h * Math.max(0, 1 - d) ** 1.45 * (1 + n * .15);
  }
  return height;
}

export function grainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const rng = random(32099);
  const img = ctx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const m = Math.sin(x * Math.PI / 64) * Math.sin(y * Math.PI / 128)
        + Math.cos((x + y) * Math.PI / 32) * .49 + Math.sin(y * Math.PI / 16) * .38;
      const c = 181 + (rng() - .5) * 61 + m * 13;
      const i = (y * 512 + x) * 4;
      img.data.set([c + 4, c, c - 3, 255], i);
    }
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 1450; i++) {
    const x = rng() * 512, y = rng() * 512, r = rng() ** 3 * 5 + .4;
    ctx.fillStyle = i % 2 ? '#f2e7d19c' : '#594d406f';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.65, r * .64, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export class Heightfield {
  constructor(style, seed) {
    this.style = style;
    this.seed = seed;
    this.base = new Float32Array(GRID * GRID);
    this.heights = new Float32Array(this.base.length);
    this.modified = new Set();
    this.dirty = new Set();
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const height = siteHeight(style, seed, x * CELL_SIZE - HALF, z * CELL_SIZE - HALF);
        this.base[index(x, z)] = height;
        this.heights[index(x, z)] = height;
      }
    }
  }

  restore(data) {
    if (!Array.isArray(data)) return;
    for (const item of data) {
      if(!Array.isArray(item)) continue;
      const [id,delta]=item;
      if (!Number.isInteger(id) || id < 0 || id >= this.heights.length || !Number.isFinite(delta)) continue;
      this.set(id % GRID, Math.floor(id / GRID), this.base[id] + clamp(delta, -10, 25));
    }
  }

  serialize() {
    return Array.from(this.modified, id => [id, +(this.heights[id] - this.base[id]).toFixed(3)]);
  }

  height(x, z) {
    const gx = clamp(coord(x), 0, CELLS - .001), gz = clamp(coord(z), 0, CELLS - .001);
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const a = this.heights[index(ix, iz)], b = this.heights[index(ix + 1, iz)];
    const c = this.heights[index(ix, iz + 1)], d = this.heights[index(ix + 1, iz + 1)];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  set(x, z, value) {
    const id = index(x, z);
    this.heights[id] = value;
    if (Math.abs(value - this.base[id]) < .001) this.modified.delete(id);
    else this.modified.add(id);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = clamp(Math.floor((x + dx) / CHUNK), 0, CELLS / CHUNK - 1);
        const cz = clamp(Math.floor((z + dz) / CHUNK), 0, CELLS / CHUNK - 1);
        this.dirty.add(cz * (CELLS / CHUNK) + cx);
      }
    }
  }

  footprint(x, z, width, length, yaw) {
    const cells = [];
    const radius = Math.hypot(width, length) / 2 + CELL_SIZE;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (let iz = Math.max(1, Math.floor(coord(z - radius))); iz <= Math.min(CELLS - 1, Math.ceil(coord(z + radius))); iz++) {
      for (let ix = Math.max(1, Math.floor(coord(x - radius))); ix <= Math.min(CELLS - 1, Math.ceil(coord(x + radius))); ix++) {
        const dx = ix * CELL_SIZE - HALF - x, dz = iz * CELL_SIZE - HALF - z;
        const u = (dx * cos - dz * sin) / (width / 2 + .22);
        const v = (dx * sin + dz * cos) / (length / 2 + .22);
        const w = 1 - u * u - v * v;
        if (w > 0) cells.push({ x:ix, z:iz, w, id:index(ix, iz) });
      }
    }
    return cells;
  }

  cut(x, z, width, length, yaw, target, limit, bite) {
    let volume = 0;
    for (const cell of this.footprint(x, z, width, length, yaw).sort((a, b) => b.w - a.w)) {
      const h = this.heights[cell.id];
      const depth = Math.max(0, Math.min(h - target, h - this.base[cell.id] + 8.5, bite * Math.sqrt(cell.w), (limit - volume) / AREA));
      if (depth < .001) continue;
      this.set(cell.x, cell.z, h - depth);
      volume += depth * AREA;
    }
    return volume;
  }

  deposit(x, z, width, length, yaw, volume) {
    const cells = this.footprint(x, z, width, length, yaw);
    const weight = cells.reduce((sum, cell) => sum + cell.w, 0);
    if (!weight) return 0;
    for (const cell of cells) this.set(cell.x, cell.z, this.heights[cell.id] + volume * cell.w / (weight * AREA));
    this.relax(cells);
    return volume;
  }

  compact(x, z, width, length, yaw, factor) {
    const cells = this.footprint(x, z, width, length, yaw);
    if (cells.length < 2) return;
    const average = cells.reduce((sum, c) => sum + this.heights[c.id], 0) / cells.length;
    for (const c of cells) this.set(c.x, c.z, mix(this.heights[c.id], average, factor));
  }

  relax(cells) {
    const spread = new Map(cells.map(c => [c.id, c]));
    for (let pass = 0; pass < 3; pass++) {
      for (const cell of [...spread.values()]) {
        for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const x = cell.x + dx, z = cell.z + dz, id = index(x, z);
          if (x <= 1 || x >= CELLS - 1 || z <= 1 || z >= CELLS - 1) continue;
          const dh = this.heights[cell.id] - this.heights[id] - CELL_SIZE * .78;
          if (dh > .02) {
            const amount = dh * .26;
            this.set(cell.x, cell.z, this.heights[cell.id] - amount);
            this.set(x, z, this.heights[id] + amount);
            spread.set(id, { x, z, id });
          }
        }
      }
    }
  }
}

export class TerrainView {
  constructor(scene, field, style, settings) {
    this.field = field;
    this.mat = new T.MeshLambertMaterial({ vertexColors:true, map:grainTexture() });
    this.palette = style.ground.map(value => new T.Color(value));
    this.c = new T.Color();
    this.chunks = [];
    this.group = new T.Group();
    scene.add(this.group);
    const stride = CELLS / CHUNK;
    for (let z = 0; z < stride; z++) {
      for (let x = 0; x < stride; x++) {
        const geometry = new T.PlaneGeometry(CHUNK * CELL_SIZE, CHUNK * CELL_SIZE, CHUNK, CHUNK);
        geometry.rotateX(-Math.PI / 2);
        geometry.translate((x * CHUNK + CHUNK / 2) * CELL_SIZE - HALF, 0, (z * CHUNK + CHUNK / 2) * CELL_SIZE - HALF);
        const positions = geometry.attributes.position;
        const uvs = geometry.attributes.uv;
        for (let i = 0; i < positions.count; i++) uvs.setXY(i, positions.getX(i) / 4.2 + .003, positions.getZ(i) / 4.2 + .007);
        geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(positions.count * 3), 3));
        const mesh = new T.Mesh(geometry, this.mat);
        mesh.receiveShadow = settings.shadows;
        mesh.frustumCulled = true;
        this.chunks.push({ x, z, geometry });
        this.group.add(mesh);
        this.updateChunk(this.chunks.length - 1);
      }
    }
    field.dirty.clear();
  }

  updateChunk(id) {
    const { x, z, geometry } = this.chunks[id];
    const pos = geometry.attributes.position, color = geometry.attributes.color, normal = geometry.attributes.normal;
    const { field } = this;
    for (let i = 0; i < pos.count; i++) {
      const gx = x * CHUNK + i % (CHUNK + 1), gz = z * CHUNK + Math.floor(i / (CHUNK + 1));
      const k = index(gx, gz), h = field.heights[k], px = pos.getX(i), pz = pos.getZ(i);
      pos.setY(i, h);
      const dx = field.heights[index(Math.max(0, gx - 1), gz)] - field.heights[index(Math.min(CELLS, gx + 1), gz)];
      const dz = field.heights[index(gx, Math.max(0, gz - 1))] - field.heights[index(gx, Math.min(CELLS, gz + 1))];
      const length = Math.hypot(dx, CELL_SIZE * 2, dz);
      normal.setXYZ(i, dx / length, CELL_SIZE * 2 / length, dz / length);
      const changed = Math.abs(h - field.base[k]);
      const noise = Math.sin(px * .38 + pz * .19) * Math.cos(pz * .28 - px * .21);
      const lane = 1 - smooth(2, 4.4, Math.abs(px - roadX(pz)));
      const verge = smooth(15, 34, Math.hypot(px, (pz - 9) * .67)) * smooth(-.29, .41, noise + Math.sin(px * .1 - pz * .14) * .45);
      const pass=(Math.sin(pz*.19+.72)*1.13+5.9);
      const rut=Math.exp(-((px-pass-1.18)**2)*3.1)+Math.exp(-((px-pass+1.18)**2)*3.1);
      const disturbed=rut*smooth(1,9,pz)*(1-smooth(24,46,pz))*(1-smooth(.02,.17,changed));
      const grass = verge * (1 - lane) * (1 - smooth(.02, .19, changed)) * (field.style === 'city' || field.style === 'quarry' ? .42 : .95);
      this.c.copy(this.palette[0]).lerp(this.palette[1], grass).lerp(this.palette[2], lane * .65);
      const variation = 1 + .064 * Math.sin(gx * 19.8 + gz * 43.1) + noise * .09;
      this.c.multiplyScalar(variation * (1-disturbed*.18) * (1 - smooth(.04, .72, changed) * (h < field.base[k] ? .27 : .12)));
      color.setXYZ(i, this.c.r, this.c.g, this.c.b);
    }
    pos.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  refresh() {
    for (const id of this.field.dirty) this.updateChunk(id);
    this.field.dirty.clear();
  }
}
