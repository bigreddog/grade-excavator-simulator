import * as T from '../vendor/three.module.min.js';
import { SITE_SIZE, CELL_SIZE, TAU, random, smooth, clamp, sites } from './config.js';
import { roadX, Heightfield, TerrainView } from './terrain.js';
import { Batch, piece, material, vector } from './geometry.js';

function cloudTexture(rng) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 84; i++) {
    const x = 33 + rng() * 190;
    const spread = Math.sin((x - 26) / 205 * Math.PI);
    const y = 71 - (rng() - .28) * 58 * spread;
    const r = 9 + rng() * 26 * spread;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(255,249,230,.30)');
    gradient.addColorStop(.52, 'rgba(247,248,241,.15)');
    gradient.addColorStop(1, 'rgba(234,242,242,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export class World {
  constructor(scene, setup, settings, save) {
    this.scene = scene;
    this.setup = setup;
    this.info = sites[setup.site];
    this.settings = settings;
    this.field = new Heightfield(setup.site, setup.seed);
    this.field.restore(save?.ground);
    this.terrain = new TerrainView(scene, this.field, this.info, settings);
    this.solids = [];
    this.shadePoints = [];
    this.props = [];
    this.falling = Array.isArray(save?.falling) ? save.falling.filter(drop=>
      drop&&['x','y','z','vx','vy','vz','width','length','yaw','volume'].every(key=>Number.isFinite(drop[key]))&&drop.volume>0
    ).slice(0,100) : [];
    this.rng = random(setup.seed);
    this.createSky();
    this.createLandscape();
    this.createSite();
    this.createGroundDetail();
    this.rng = random(setup.seed ^ 0x346cc72);
    this.createMovables(save?.objects);
    this.createShadows();
    this.setLight(settings.light);
  }

  createSky() {
    const horizon = new T.Color(), zenith = new T.Color(), sunDir=new T.Vector3();
    this.skyMaterial = new T.ShaderMaterial({
      uniforms:{ horizon:{ value:horizon }, zenith:{ value:zenith }, sunDir:{ value:sunDir } },
      vertexShader:`varying vec3 vDirection; void main(){ vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader:`varying vec3 vDirection; uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sunDir;
        void main(){ vec3 d=normalize(vDirection); float h=max(0.0,d.y);
        float glow = pow(max(0.0,dot(d,sunDir)),18.0)*0.12;
        gl_FragColor = vec4(mix(horizon,zenith,pow(smoothstep(0.0,0.52,h),0.66))+vec3(1.0,0.71,0.36)*glow,1.0);
        #include <colorspace_fragment>
        }`,
      side:T.BackSide, depthWrite:false,
    });
    this.scene.add(new T.Mesh(new T.SphereGeometry(356, 24, 14), this.skyMaterial));
    const cloud = cloudTexture(random(this.setup.seed ^ 0x704));
    this.clouds = new T.Group();
    for (let i = 0; i < 17; i++) {
      const angle = i / 26 * TAU + this.rng() * .28, distance = 174 + this.rng() * 91;
      const sprite = new T.Sprite(new T.SpriteMaterial({ map:cloud, fog:false, transparent:true, depthWrite:false, opacity:.56 + this.rng() * .38 }));
      sprite.position.set(Math.sin(angle) * distance, 20 + this.rng() * 48, Math.cos(angle) * distance);
      sprite.scale.set(74 + this.rng() * 112, 16 + this.rng() * 20, 1);
      this.clouds.add(sprite);
    }
    this.sunDisc = new T.Mesh(new T.SphereGeometry(3.35, 18, 12), new T.MeshBasicMaterial({ color:0xfff1cc, fog:false }));
    this.scene.add(this.clouds, this.sunDisc);
    this.ambient = new T.HemisphereLight(0xffefd7, 0x7d7462, 1.48);
    this.sun = new T.DirectionalLight(this.info.light, 2.0);
    this.sun.castShadow = !!this.settings.shadows;
    this.sun.shadow.mapSize.set(this.settings.shadows === 2 ? 1536 : 1024, this.settings.shadows === 2 ? 1536 : 1024);
    Object.assign(this.sun.shadow.camera, { left:-21, right:21, top:21, bottom:-21, near:1, far:125 });
    this.sun.shadow.bias = -.0004;
    this.sun.shadow.normalBias = .047;
    this.scene.add(this.ambient, this.sun, this.sun.target);
  }

  setLight(mode) {
    this.light = mode;
    const horizon = this.skyMaterial.uniforms.horizon.value, zenith = this.skyMaterial.uniforms.zenith.value;
    horizon.setHex(this.info.horizon);
    zenith.setHex(this.info.zenith);
    const fog = new T.Color(this.info.fog);
    this.sun.color.setHex(this.info.light);
    this.sun.intensity = 1.94;
    this.ambient.intensity = 1.53;
    this.lightVector = vector(37, 34, 33);
    this.clouds.visible = true;
    this.sunDisc.visible = true;
    if (mode === 'morning') {
      horizon.lerp(new T.Color(0xf6d8b8), .55);
      zenith.lerp(new T.Color(0x899fbe), .38);
      this.lightVector.set(-53, 25, 30);
      this.sun.color.setHex(0xffd294);
      fog.lerp(horizon, .45);
    }
    if (mode === 'overcast') {
      horizon.setHex(0xc0c7ca); zenith.setHex(0x929fa8);
      this.sun.intensity = .45; this.ambient.intensity = 1.85;
      this.sunDisc.visible = false;
      fog.lerp(horizon, .8);
    }
    if (mode === 'dusk') {
      horizon.setHex(0xc48e79); zenith.setHex(0x4c5d83);
      fog.setHex(0xa58b87);
      this.lightVector.set(54, 11, 40);
      this.sun.color.setHex(0xffa272);
      this.sun.intensity = 1.14; this.ambient.intensity = .86;
    }
    this.skyMaterial.uniforms.sunDir.value.copy(this.lightVector).normalize();
    this.sunDisc.position.copy(this.lightVector).normalize().multiplyScalar(260);
    this.scene.fog = new T.Fog(fog, 37, 196);
  }

  followLight(x, z) {
    this.sun.target.position.set(x, 0, z);
    this.sun.position.copy(this.sun.target.position).add(this.lightVector);
  }

  createLandscape() {
    const isCity = this.setup.site === 'city', isCoast = this.setup.site === 'coast';
    const batch = new Batch(this.scene), rng = this.rng;
    const geom = new T.PlaneGeometry(476, 476, 83, 83);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), distance = Math.max(Math.abs(x), Math.abs(z));
      const h = Math.sin(x * .044 + z * .024 + 1.7) * 5 + Math.cos(z * .047 - x * .027) * 5.3;
      pos.setY(i, -1.7 + smooth(89, 134, distance) * (h + (isCity ? -1 : 5)) - (isCoast && x < -46 ? 6 : 0));
      if (distance < 94) pos.setY(i, -14);
      c.setHex(isCity ? 0x8c8d79 : 0x6b794c).multiplyScalar(.82 + rng() * .27);
      colors.set([c.r,c.g,c.b], i * 3);
    }
    geom.setAttribute('color', new T.BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    this.scene.add(new T.Mesh(geom, new T.MeshLambertMaterial({ vertexColors:true })));
    if (isCoast) {
      const sea = new T.Mesh(new T.PlaneGeometry(192, 470), new T.MeshPhongMaterial({ color:0x6695a0, shininess:36, specular:0x8097a0 }));
      sea.rotation.x = -Math.PI / 2; sea.position.set(-136, -2.52, 0); this.scene.add(sea);
      const ripples = new T.Mesh(new T.PlaneGeometry(184, 430), new T.MeshLambertMaterial({ color:0xb8cdca, opacity:.11, wireframe:true, transparent:true, depthWrite:false }));
      ripples.rotation.x = -Math.PI / 2; ripples.position.set(-134, -2.51, 0); this.scene.add(ripples);
    }
    for (let i = 0; i < (isCity ? 65 : 28); i++) {
      const x = (rng() - .5) * 280, z = (rng() - .5) * 253;
      if (Math.max(Math.abs(x), Math.abs(z)) < (isCity ? 68 : 100) || (isCoast && x < -41)) continue;
      const w = 3 + rng() * 9, h = isCity ? 5 + rng() ** 2 * 36 : 2 + rng() * 4;
      this.building(batch, x, z, w, h, 5 + rng() * 8, isCity);
    }
    batch.flush();
  }

  building(batch, x, z, w, h, d, tower) {
    const ground = this.field.height(x, z) - .45;
    const tone = [0x91968e, 0x8f8e84, 0xa59c8c, 0x7a8788][Math.floor(this.rng() * 4)];
    batch.piece('box', tone, x, ground + h / 2, z, w, h, d);
    batch.piece('box', 0x666d68, x, ground + h, z, w * 1.035, .24, d * 1.038);
    if (!tower) {
      for (const sign of [-1, 1]) batch.piece('box', 0x6a6655, x + sign * w * .27, ground + h + .55, z, w * .61, .19, d + .5, 0, -sign * .25);
      return;
    }
    const floors = Math.floor(h / 2.7), windows = Math.max(2, Math.floor(w / 1.85));
    for (let f = 1; f <= floors; f++) {
      const y = ground + f * 2.53 - .65;
      for (let j = 0; j < windows; j++) {
        const px = x + w * ((j + .5) / windows - .5);
        for (const sign of [-1, 1]) batch.piece('box', f % 4 === 1 ? 0x62747d : 0x748990, px, y, z + d / 2 * sign, w / windows * .64, .93, .035);
      }
      for (const sign of [-1,1]) batch.piece('box', 0x667783, x + sign * w / 2, y, z, .045, .86, d * .76);
    }
    this.solids.push({ x, z, y:ground, top:ground + h, hx:w / 2, hz:d / 2 });
  }

  createSite() {
    const batch = new Batch(this.scene), rng = this.rng, height = (x, z) => this.field.height(x, z);
    const amber = 0xd4a744, dark = 0x655b49, silver = 0x999e92;
    const detail = this.settings.low ? 1 : 2;
    const barrier = (x, z, yaw = 0) => {
      const y = height(x, z);
      batch.piece('box', 0x858478, x, y + .14, z, 2.75, .28, .58, yaw);
      batch.piece('box', 0xbead90, x, y + .47, z, 2.65, .42, .34, yaw);
      batch.piece('box', 0x646865, x, y + .69, z, 2.36, .12, .29, yaw);
      for (const shift of [-.91, .91]) batch.piece('box', 0xbb8b35, x + Math.cos(yaw) * shift, y + .52, z - Math.sin(yaw) * shift, .18, .17, .365, yaw, -.19);
      this.solids.push({ x,z,y,top:y+.77,hx:yaw ? .32 : 1.36,hz:yaw ? 1.36 : .32 });
      this.shadePoints.push([x-.29,z-.28,3.8,1.5,yaw]);
    };
    const cone = (x, z) => {
      const y = height(x, z);
      batch.piece('box', 0x695447, x,y+.031,z,.43,.062,.43);
      batch.piece('cone', 0xde7834, x,y+.26,z,.37,.45,.37);
      batch.piece('cone', 0xf1dfba, x,y+.31,z,.234,.073,.234);
    };
    const fence = (x, z, length, yaw) => {
      const intervals = Math.ceil(length / 2.7);
      const at = (u, h) => {
        const px = x + Math.cos(yaw) * u, pz = z + Math.sin(yaw) * u;
        return vector(px, height(px, pz) + h, pz);
      };
      for (let i = 0; i <= intervals; i++) {
        const u = i * length / intervals, p = at(u, .85);
        batch.piece('tube', silver, p.x,p.y,p.z,.065,1.7,.065);
        batch.piece('box', dark, p.x,p.y-.805,p.z,.34,.09,.28);
        if (!i) continue;
        const previous = (i - 1) * length / intervals;
        for (const h of [.28, 1.52]) batch.beam(at(previous,h), at(u,h), .045, silver);
        for (let j = 0; j < 5 * detail; j++) {
          const t = (u - previous) / (5 * detail);
          batch.beam(at(previous+j*t,.29), at(previous+(j+1)*t,1.51), .012, 0x828573);
          batch.beam(at(previous+(j+1)*t,.29), at(previous+j*t,1.51), .012, 0x91937f);
        }
        const mid = at((previous + u) / 2, 0);
        this.solids.push({ x:mid.x,z:mid.z,y:mid.y,top:mid.y+1.55,hx:yaw ? .075 : (u-previous)*.5,hz:yaw ? (u-previous)*.5 : .075 });
      }
    };
    const container = (x, z, color, side = 1) => {
      const y = height(x, z);
      batch.piece('box', color, x,y+1.26,z,6.12,2.52,2.46);
      batch.piece('box', 0xa6a692, x,y+2.55,z,6.2,.1,2.52);
      for (let i = 0; i < 23; i++) {
        const px = x - 2.9 + i * .26;
        for (const dir of [-1,1]) batch.piece('box', color, px,y+1.28,z+dir*1.249,.106,2.39,.082);
      }
      for (const dir of [-1,1]) {
        for (const dz of [-1.23,1.23]) batch.piece('box', dark, x+dir*3.03,y+1.26,z+dz,.13,2.55,.13);
        batch.piece('box', 0x8d917f, x+dir*3.08,y+.12,z,.13,.18,2.44);
      }
      batch.piece('box', 0xe7dcca, x + 1.89,y+1.87,z+side*1.305,.97,.37,.032);
      for (let j = 0; j < 5; j++) batch.piece('box', dark, x+1.55+j*.14,y+1.87,z+side*1.325,.072,.16,.012);
      this.solids.push({ x,z,y,top:y+2.58,hx:3.1,hz:1.28 });
      this.shadePoints.push([x-1.4,z-1.25,8.5,4.0,0]);
    };
    const crane = (x, z, h, reach) => {
      const y = height(x, z), wide = .99;
      const legs = [[-wide,-wide],[wide,-wide],[wide,wide],[-wide,wide]];
      for (const [dx,dz] of legs) batch.beam(vector(x+dx,y,z+dz), vector(x+dx,y+h+.6,z+dz), .16, amber);
      for (let r = 0; r < h; r += 2.2) {
        for (let i=0;i<4;i++) {
          const [a,b]=legs[i], [c,d]=legs[(i+1)%4];
          batch.beam(vector(x+a,y+r,z+b),vector(x+c,y+r,z+d),.10,amber);
          batch.beam(vector(x+a,y+r,z+b),vector(x+c,y+Math.min(r+2.2,h),z+d),.085,amber);
        }
      }
      batch.piece('box', 0x69716c, x-1.6,y+h-.54,z,1.22,1.28,1.64);
      batch.piece('box', 0x99a9a7, x-1.95,y+h-.35,z-.825,.61,.58,.055);
      for (const lz of [-.55,.55]) {
        batch.beam(vector(x-reach,y+h+.8,z+lz), vector(x+reach*.37,y+h+.8,z+lz), .12, amber);
        batch.beam(vector(x-reach,y+h+1.49,z+lz), vector(x+reach*.37,y+h+1.49,z+lz), .12, amber);
        for (let i=-reach;i<reach*.34;i+=1.75) {
          batch.beam(vector(x+i,y+h+.8,z+lz), vector(x+i+1.65,y+h+1.49,z+lz), .065, amber);
          batch.beam(vector(x+i,y+h+.8,z-.55), vector(x+i,y+h+.8,z+.55), .065, amber);
        }
      }
      batch.piece('box', 0x9d9474, x+reach*.34,y+h+.54,z,2.2,1.16,1.5);
      batch.beam(vector(x,y+h+1.49,z),vector(x,y+h+4.8,z),.17,amber);
      for (const k of [-.91,.32]) batch.beam(vector(x,y+h+4.7,z),vector(x+reach*k,y+h+1.47,z),.037,dark);
      batch.beam(vector(x-reach*.61,y+h+.79,z),vector(x-reach*.61,y+h-7,z),.037,dark);
      batch.piece('cylinder', dark,x-reach*.61,y+h-7,z,.29,.45,.29);
      this.solids.push({ x,z,y,top:y+h+2,hx:1.06,hz:1.06 });
    };
    const style = this.setup.site;
    container(13, 32, style === 'coast' ? 0x628e94 : 0x666f62, -1);
    container(23, 38, 0x937659, -1);
    if (style !== 'quarry') crane(-26, 59, style === 'city' ? 31 : 25.5, 23);
    if (style === 'city') {
      crane(30, 59, 20, 17);
      this.building(batch, -18, 52, 12, 12.5, 8, true);
      this.building(batch, 15, 56, 13, 16.3, 10, true);
      for (let i = 0; i < 8; i++) barrier(-12 + i * 2.86, 39);
    }
    if (style === 'quarry') {
      for (let i = 0; i < 6; i++) barrier(-23 + i * 2.86, 40);
      container(-13, 51, 0xa99965, -1);
    }
    if (style === 'coast') for (let i=0;i<21;i++) barrier(-28, -11+i*2.9, Math.PI/2);
    fence(5, 34, 4.7, 0);
    fence(-31, 45, 28, 0);
    fence(24, 42, 16, 0);
    fence(40, 42, 49, Math.PI/2);
    for (const [x,z] of [[4.7,10],[-5.7,13.3],[6.5,15],[9,22],[10.5,29],[-4.5,35],[5,30],[10.5,9.5],[11,35],[21,17],[-16,22]]) cone(x, z);
    for (const [x,z] of [[6.5,27],[-8,44],[29,34]]) barrier(x,z);
    for (let i=0;i<17;i++) {
      const x = 7+rng()*3.2, z=20+rng()*4, y=height(x,z);
      batch.piece('box', [0x796447,0xa38958,0xb29b6d][i%3], x,y+.09,z,1.04,.17,.19,rng()*.3);
    }
    for (let j=0;j<7;j++) {
      const x = 12.5 + j * 1.08, z = 25.4, y = height(x,z);
      batch.piece('pipe',0x96968b,x,y+.48,z,.96,.96,1.55);
      batch.piece('pipe',0x82877f,x,y+.48,z-.71,.98,.98,.14);
      this.solids.push({ x,z,y,top:y+.94,hx:.46,hz:.77 });
    }
    this.mapMarks = this.solids.filter(s => s.hx + s.hz > 2.8);
    batch.flush();
  }

  createGroundDetail() {
    const batch = new Batch(this.scene), rng = this.rng, low = this.settings.low;
    const sectors=new Map();
    this.pebbleChunks=new Map();
    this.terrainCells=SITE_SIZE/CELL_SIZE/32;
    const scatter=(x,z)=>{
      const key=Math.floor(x/31)+','+Math.floor(z/31);
      if(!sectors.has(key)) sectors.set(key,{batch:new Batch(this.scene),pebbles:[]});
      return sectors.get(key);
    };
    const stoneColors = [0x9c8b73,0x8b7b68,0xa89b8c,0x6b6458,0xc0b29b,0xaea292];
    for (let i = 0; i < (low ? 2300 : 4700); i++) {
      const radius = i < 1550 ? 39 : SITE_SIZE * .5;
      const x = (rng()-.5)*radius*2, z = (rng()-.5)*radius*2 + (i < 1550 ? 9 : 0);
      if (Math.abs(x)>95 || Math.abs(z)>95) continue;
      const size = .025 + rng() ** 3 * .173;
      const sector=scatter(x,z), color=stoneColors[i % stoneColors.length], key='pebble:'+color;
      sector.batch.piece('pebble',color,x,this.field.height(x,z)+size*.15,z,size*(.81+rng()),size*.57,size,rng()*TAU,rng()*.3);
      sector.pebbles.push({x,z,size,key,id:sector.batch.items.get(key).matrices.length-1});
    }
    const style = this.setup.site;
    for (let i = -11; i < this.info.trees; i++) {
      const x = i<0?(i*8.6+51)+(rng()-.5)*5:(rng()-.5)*184;
      const z = i<0?54+(i%4)*4+rng()*5:(rng()-.5)*184;
      const y=this.field.height(x,z);
      if ((Math.abs(x)<20 && z>-19 && z<48) || Math.abs(roadX(z)-x)<5.2 || y < -2.1) continue;
      const size = .62 + rng()*1.04;
      const height = size * (2.9 + rng()*2.9);
      const tint = style === 'quarry' ? [0x65714a,0x536148,0x777a4e] : [0x667e46,0x4c6642,0x768955,0x5e7847,0x8b9251];
      batch.piece('tube', 0x6a6048, x,y+height*.31,z,.17*size,height*.61,.18*size,rng());
      for (let j=0; j<(low?4:8); j++) {
        const angle=j*2.4, r=j === 0 ? 0 : size*(.46+rng()*.82);
        const dx=Math.sin(angle)*r, dz=Math.cos(angle)*r, cy=y+height*(.79+(j%3)*.10);
        batch.piece('foliage',tint[(i+j+100)%tint.length],x+dx,cy,z+dz,size*(1.17+rng()*.96),size*(1.34+rng()*.86),size*(1.15+rng()),rng()*TAU);
        if (j&&j<5) batch.beam(vector(x,y+height*.48,z),vector(x+dx,cy-.29,z+dz),.088*size,0x6a6048);

      }
      this.solids.push({ x,z,y,top:y+height*.68,hx:.17,hz:.17 });
      if (Math.abs(x)<53&&Math.abs(z)<61) this.shadePoints.push([x-height*.57,z-height*.52,size*4.4,size*3,-.56]);
    }
    for (let i=0; i < (low?780:1950); i++) {
      const x=(rng()-.5)*188,z=(rng()-.5)*188, y=this.field.height(x,z);
      if ((Math.abs(x)<14&&z>-11&&z<31)||Math.abs(roadX(z)-x) < 4.6||y < -2.3||rng()>.63) continue;
      const s=.072+rng()**2*.34;
      const colors=[0x747c47,0x798156,0x8d8a56,0xa0955e];
      for (let k=0;k<3;k++) batch.piece('needle',colors[(i+k)%4],x+(rng()-.5)*s,y+s*.42,z+(rng()-.5)*s,s*.26,s,s*.19,rng()*TAU,(rng()-.5)*.8);
    }
    batch.flush();
    const chunk=32*CELL_SIZE;
    for (const {batch,pebbles} of sectors.values()) {
      const meshes=batch.flush();
      for(const pebble of pebbles) {
        const size=this.terrainCells, x=Math.floor((pebble.x+SITE_SIZE/2)/chunk), z=Math.floor((pebble.z+SITE_SIZE/2)/chunk), key=z*size+x;
        pebble.mesh=meshes.get(pebble.key);
        if(!this.pebbleChunks.has(key)) this.pebbleChunks.set(key,[]);
        this.pebbleChunks.get(key).push(pebble);
      }
    }
  }

  refreshSurface() {
    const field=this.field;
    for (const chunk of field.dirty) {
      for (const pebble of this.pebbleChunks.get(chunk)||[]) {
        const {x,z,size,id,mesh}=pebble;
        mesh.instanceMatrix.array[id*16+13]=field.height(x,z)+size*.15;
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
    this.terrain.refresh();
  }

  createShadows() {
    if (this.settings.shadows) return;
    const c=document.createElement('canvas'); c.width=c.height=64;
    const ctx=c.getContext('2d'), gradient=ctx.createRadialGradient(32,32,1,32,32,32);
    gradient.addColorStop(0,'rgba(40,34,23,.68)');
    gradient.addColorStop(.51,'rgba(40,34,23,.49)');
    gradient.addColorStop(1,'rgba(40,34,23,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
    const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),color:0x9b9b8b,transparent:true,opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    const geo=new T.PlaneGeometry(1,1,4,4);
    geo.rotateX(-Math.PI/2);
    const batch=new T.InstancedMesh(geo,mat,this.shadePoints.length), o=new T.Object3D();
    for(let i=0;i<this.shadePoints.length;i++) {
      const [x,z,w,d,yaw]=this.shadePoints[i];
      o.position.set(x,this.field.height(x,z)+.11,z);o.rotation.set(0,yaw,0);o.scale.set(w,1,d);
      o.updateMatrix();batch.setMatrixAt(i,o.matrix);
    }
    batch.computeBoundingSphere(); this.scene.add(batch);
    this.shadows=Array.from({length:5},()=>{
      const mesh=new T.Mesh(geo.clone(),mat); mesh.frustumCulled=false; this.scene.add(mesh); return mesh;
    });
  }

  updateShadows(machine) {
    if (!this.shadows) return;
    const s=machine.spec.scale;
    const nodes=[
      [machine.root,vector(0,.15*s,0),3.7*s,5.25*s],
      [machine.boom,vector(0,0,machine.spec.boom*.32),1.2*s,2.4*s],
      [machine.boom,vector(0,0,machine.spec.boom*.74),1.1*s,2.1*s],
      [machine.stick,vector(0,0,machine.spec.stick*.6),.86*s,1.91*s],
      [machine.attachment.group,vector(0,-machine.length*.72,0),machine.width*1.52,machine.length*1.70],
    ];
    this.shadows[0].material.opacity=this.light==='overcast'?.26:.61;
    for (let i=0;i<nodes.length;i++) {
      const [group,local,w,d]=nodes[i], p=group.localToWorld(local), shadow=this.shadows[i];
      const y=this.field.height(p.x,p.z), offset=Math.max(0,p.y-y)/Math.max(14,this.lightVector.y);
      p.x-=this.lightVector.x*offset*.72;p.z-=this.lightVector.z*offset*.72;
      const yaw=machine.pose.yaw+(i?machine.pose.slew:0), sin=Math.sin(yaw), cos=Math.cos(yaw);
      const vertices=shadow.geometry.attributes.position, uv=shadow.geometry.attributes.uv;
      for(let j=0;j<vertices.count;j++) {
        const u=(uv.getX(j)-.5)*w, q=(.5-uv.getY(j))*d;
        const x=p.x+u*cos+q*sin, z=p.z+q*cos-u*sin;
        vertices.setXYZ(j,x,this.field.height(x,z)+.017,z);
      }
      vertices.needsUpdate=true;
    }
  }

  createMovables(saved = []) {
    const rng = this.rng;
    const add = (kind,x,z,size,i) => {
      const group = new T.Group();
      if (kind === 'rock') {
        const rock = piece(group, 'boulder', [0x847b70,0xa39a8b,0x726f61][i%3], 0,0,0,size*1.2,size*.83,size);
        rock.rotation.set(rng()*.4,rng()*TAU,rng()*.4);
        piece(group,'stone',0x908679,-size*.28,size*.08,size*.08,size*.61,size*.49,size*.62);
      }
      if (kind === 'pallet') {
        for (const dx of [-.39,0,.39]) piece(group,'box',0x806746,dx,0,0,.106,.14,1.12);
        for (let j=0;j<6;j++) {
          piece(group,'box',0xa48b60,0,.102,(j-2.5)*.19,1.13,.052,.155);
          if (j%2 === 0) piece(group,'box',0x846e49,0,-.076,(j-2.5)*.19,1.13,.05,.15);
        }
        for (let k=0;k<3;k++) {
          piece(group,'cylinder', i%2 ? 0x787c72 : 0xb3a081,(k-1)*.25,.285,0,.18,.27,.18);
          piece(group,'tube',0x605e4c,(k-1)*.25,.424,0,.083,.045,.083);
        }
      }
      if (kind === 'log') {
        for (let j=0;j<2;j++) {
          const log = piece(group,'tube',0x79674c,0,j*.24-.1,0,.42,1.8,.47);
          log.rotation.x=Math.PI/2;
          const cut = piece(group,'tube',0xb69b6b,0,j*.24-.1,-.905,.335,.021,.34);
          cut.rotation.x=Math.PI/2;
        }
      }
      group.traverse(object => { if (object.isMesh) object.castShadow = !!this.settings.shadows; });
      const base = kind === 'rock' ? size*.39 : kind === 'pallet' ? .113 : .33;
      const radius = kind === 'rock' ? size*.64 : kind === 'pallet' ? .69 : .86;
      const id = this.props.length;
      const record = Array.isArray(saved) && saved[id];
      const prop = { id, kind, group, x:record?.[0] ?? x, z:record?.[1] ?? z, yaw:record?.[2] ?? (kind === 'pallet' ? .15 : rng()*TAU), base, radius, integrity:record?.[3] ?? 1, broken:!!record?.[4], vy:0, held:false };
      prop.y=this.field.height(prop.x,prop.z)+base;
      group.visible=!prop.broken;
      this.props.push(prop); this.scene.add(group);
      this.positionProp(prop);
    };
    add('pallet', 6.1, 12.9, 1, 0);
    add('pallet', 7.3, 13.6, 1, 1);
    add('pallet', 7.8, 15, 1, 2);
    add('log', -5.8, 17.2, 1, 0);
    add('rock', -4.7, 10.1, .86, 0);
    add('rock', -7.5, 16.6, 1.2, 1);
    const count=this.setup.site === 'quarry' ? 74 : 31;
    for (let i=0;i<count;i++) {
      const x=(rng()-.5)*168,z=(rng()-.5)*160;
      if (Math.hypot(x,z)<13 || Math.abs(roadX(z)-x)<3.8 || this.field.height(x,z)<-2.29) continue;
      add('rock',x,z,.37+rng()**2*1.54,i);
    }
  }

  positionProp(p) {
    p.group.position.set(p.x,p.y,p.z);
    p.group.rotation.y=p.yaw;
  }

  serializeProps() {
    return this.props.map(p => [p.x,p.z,p.yaw,p.integrity,p.broken]);
  }

  contact(x,y,z,r,ignore = null) {
    for (const s of this.solids) {
      if (y+r <= s.y || y-r >= s.top) continue;
      if (Math.abs(x-s.x) < s.hx+r && Math.abs(z-s.z) < s.hz+r) return s;
    }
    for (const p of this.props) {
      if (p === ignore || p.held || p.broken) continue;
      if (Math.abs(y-p.y) < p.base+r && (x-p.x)**2+(z-p.z)**2 < (p.radius+r)**2) return p;
    }
    return null;
  }

  dropSoil(point, width, length, yaw, volume) {
    const field=this.field;
    if(point.y-field.height(point.x,point.z)<.2) return field.deposit(point.x,point.z,width,length,yaw,volume);
    this.falling.push({ x:point.x,y:point.y,z:point.z,vx:Math.sin(yaw)*.42,vy:0,vz:Math.cos(yaw)*.42,width,length,yaw,volume });
    return volume;
  }

  moveProps(dt) {
    for(let i=this.falling.length-1;i>=0;i--) {
      const soil=this.falling[i];
      soil.vy-=9.81*dt;soil.y+=soil.vy*dt;
      soil.x=clamp(soil.x+soil.vx*dt,-SITE_SIZE*.49,SITE_SIZE*.49);
      soil.z=clamp(soil.z+soil.vz*dt,-SITE_SIZE*.49,SITE_SIZE*.49);
      const h=this.field.height(soil.x,soil.z);
      if(soil.y>h+.055) continue;
      this.field.deposit(soil.x,soil.z,soil.width,soil.length,soil.yaw,soil.volume);
      this.effect?.(soil.x,h+.05,soil.z,2,false);
      this.falling.splice(i,1);
    }
    for (const prop of this.props) {
      if (prop.broken || prop.held) continue;
      const floor=this.field.height(prop.x,prop.z)+prop.base;
      if (prop.y > floor+.005) {
        prop.vy-=9.81*dt;
        prop.y=Math.max(floor, prop.y+prop.vy*dt);
      } else {
        prop.vy=0; prop.y=floor;
      }
      this.positionProp(prop);
    }
  }
}

export function destroyScene(scene) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  scene.traverse(object => {
    if (object.geometry && object.geometry.type !== 'BoxGeometry') geometries.add(object.geometry);
    if (!object.material || Array.isArray(object.material)) return;
    materials.add(object.material);
    if (object.material.map) textures.add(object.material.map);
    if (object.isLight && object.shadow) object.shadow.dispose();
  });
  geometries.forEach(geo => geo.dispose());
  materials.forEach(mat => mat.dispose());
  textures.forEach(tex => tex.dispose());
  scene.clear();
}
