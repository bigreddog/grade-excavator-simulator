import * as T from '../vendor/three.module.min.js';

const geometries = new Map(), materials = new Map();
const up = new T.Vector3(0, 1, 0), direction = new T.Vector3();
export const vector = (x, y, z) => new T.Vector3(x, y, z);
export function material(color) {
  if (!materials.has(color)) materials.set(color, new T.MeshLambertMaterial({ color }));
  return materials.get(color);
}
export function geometry(key) {
  if (!geometries.has(key)) {
    const shapes = {
      box: () => new T.BoxGeometry(1, 1, 1),
      cylinder: () => new T.CylinderGeometry(.5, .5, 1, 14),
      tube: () => new T.CylinderGeometry(.5, .5, 1, 8),
      cone: () => new T.CylinderGeometry(.18, .5, 1, 9),
      needle: () => new T.CylinderGeometry(.03, .5, 1, 9),
      stone: () => new T.IcosahedronGeometry(.63, 1),
      pebble: () => new T.IcosahedronGeometry(.62, 0),
      foliage: () => {
        const g=new T.IcosahedronGeometry(.64,2), p=g.attributes.position;
        for(let i=0;i<p.count;i++) {
          const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
          const size=1+Math.sin(x*11+y*15+z*13)*.045+Math.sin(y*17-z*14)*.033;
          p.setXYZ(i,x*size,y*size,z*size);
        }
        g.computeVertexNormals();
        return g;
      },
      pipe: () => new T.LatheGeometry([
        new T.Vector2(.47,-.5),new T.Vector2(.5,-.47),new T.Vector2(.5,.47),new T.Vector2(.47,.5),
        new T.Vector2(.36,.5),new T.Vector2(.35,.47),new T.Vector2(.35,-.47),new T.Vector2(.36,-.5),new T.Vector2(.47,-.5),
      ],20).rotateX(Math.PI/2),
      boulder: () => new T.DodecahedronGeometry(.68, 0),
      ball: () => new T.SphereGeometry(.5, 13, 9),
    };
    geometries.set(key, shapes[key]());
  }
  return geometries.get(key);
}
export function piece(parent, shape, color, x, y, z, w, h, d) {
  const mesh = new T.Mesh(geometry(shape), typeof color === 'number' ? material(color) : color);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  parent.add(mesh);
  return mesh;
}
export function beam(parent, a, b, diameter, color, shape = 'tube') {
  const mesh = piece(parent, shape, color, 0, 0, 0, diameter, 1, diameter);
  placeBeam(mesh, a, b);
  return mesh;
}
export function placeBeam(mesh, a, b) {
  direction.subVectors(b, a);
  mesh.position.copy(a).addScaledVector(direction, .5);
  mesh.scale.y = direction.length();
  mesh.quaternion.setFromUnitVectors(up, direction.normalize());
}
export function profile(parent, points, width, color, bevel = .035) {
  const shape = new T.Shape();
  points.forEach(([z, y], i) => i ? shape.lineTo(z, y) : shape.moveTo(z, y));
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, { depth:width - bevel * 2, bevelEnabled:bevel > 0, bevelSize:bevel, bevelThickness:bevel, bevelSegments:1, steps:1, curveSegments:8 });
  g.translate(0, 0, -width / 2 + bevel);
  g.rotateY(-Math.PI / 2);
  const mesh = new T.Mesh(g, material(color));
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export class Batch {
  constructor(scene) { this.scene = scene; this.items = new Map(); this.tmp = new T.Object3D(); }
  piece(shape, color, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) {
    const key = shape + ':' + color;
    if (!this.items.has(key)) this.items.set(key, { shape, color, matrices:[] });
    this.tmp.position.set(x, y, z);
    this.tmp.scale.set(w, h, d);
    this.tmp.rotation.set(rx, ry, rz);
    this.tmp.updateMatrix();
    this.items.get(key).matrices.push(this.tmp.matrix.clone());
  }
  beam(a, b, width, color, depth = width) {
    const key = 'box:' + color;
    if (!this.items.has(key)) this.items.set(key, { shape:'box', color, matrices:[] });
    this.tmp.scale.set(width, 1, depth);
    placeBeam(this.tmp, a, b);
    this.tmp.updateMatrix();
    this.items.get(key).matrices.push(this.tmp.matrix.clone());
  }
  flush() {
    const meshes=new Map();
    for (const [key,{shape, color, matrices}] of this.items) {
      const mesh = new T.InstancedMesh(geometry(shape), material(color), matrices.length);
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      meshes.set(key,mesh);
    }
    this.items.clear();
    return meshes;
  }
}

export function mergeFixedMeshes(root, mergeGeometries) {
  const groups=[];
  root.traverse(node=>{ if (!node.isMesh) groups.push(node); });
  for (const group of groups) {
    const byMaterial=new Map();
    for (const mesh of group.children) {
      if (!mesh.isMesh||mesh.isInstancedMesh||mesh.material.map||mesh.material.transparent||mesh.material.side===T.DoubleSide||mesh.userData.dynamic) continue;
      const key=mesh.material;
      if (!byMaterial.has(key)) byMaterial.set(key,[]);
      byMaterial.get(key).push(mesh);
    }
    for (const [mat,meshes] of byMaterial) {
      if (meshes.length<3) continue;
      const local=meshes.map(mesh=>{
        mesh.updateMatrix();
        const g=mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        g.applyMatrix4(mesh.matrix);
        return g;
      });
      const merged=mergeGeometries(local);
      local.forEach(g=>g.dispose());
      if (!merged) continue;
      const combined=new T.Mesh(merged,mat);
      combined.castShadow=meshes.some(mesh=>mesh.castShadow);
      group.remove(...meshes); group.add(combined);
    }
  }
}
