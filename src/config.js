export const SITE_SIZE = 192;
export const CELL_SIZE = 0.6;
export const TAU = Math.PI * 2;
export const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));
export const smooth = (lo, hi, n) => {
  const x = clamp((n - lo) / (hi - lo), 0, 1);
  return x * x * (3 - 2 * x);
};
export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const sites = {
  country: {
    name: 'Country Works', region: 'HARTLEY VALLEY', description: 'Open farmland, a gravel access road and room to cut your own grade.',
    soil: 'Sandy loam', ground: [0x9a7954, 0x6b7947, 0xc3a883], horizon: 0xc7d7da, zenith: 0x719cb8, fog: 0xbdcbd0,
    firmness: 0.77, trees: 125, label: 'Rolling farmland', icon: 'mountain', light: 0xffe6bb,
  },
  city: {
    name: 'City Foundation', region: 'EASTWORKS DISTRICT', description: 'A tight foundation site between concrete barriers and a working skyline.',
    soil: 'Compacted fill', ground: [0x8e8070, 0x626e50, 0xb6aaa0], horizon: 0xd4d8d6, zenith: 0x7898ae, fog: 0xc1ccce,
    firmness: 1.13, trees: 21, label: 'Urban construction', icon: 'building', light: 0xffead5,
  },
  quarry: {
    name: 'Granite Quarry', region: 'IRONRIDGE PIT', description: 'Stepped rock faces and large boulders made for the hydraulic breaker.',
    soil: 'Shale and stone', ground: [0x8e8278, 0x62644a, 0xbdb7ac], horizon: 0xd5d2ca, zenith: 0x8097b0, fog: 0xc8c6c2,
    firmness: 1.45, trees: 48, label: 'Rock excavation', icon: 'layers', light: 0xffddaa,
  },
  coast: {
    name: 'Coastal Cut', region: 'SOUTH POINT', description: 'Soft coastal sand, scrub-covered dunes and a seawall to work along.',
    soil: 'Coastal sand', ground: [0xb69b77, 0x76845d, 0xc9bd9e], horizon: 0xd8e3dd, zenith: 0x6ba3ba, fog: 0xc8dad7,
    firmness: 0.52, trees: 48, label: 'Coastal earthworks', icon: 'waves', light: 0xffedc4,
  },
};

export const machines = {
  g06: { name:'G06 Compact', class:'Compact', mass:5.8, scale:.69, speed:1.55, power:45, boom:3.26, stick:2.23, capacity:.43, color:0xd19c35 },
  g14: { name:'G14 Utility', class:'Utility', mass:14.6, scale:.88, speed:1.62, power:90, boom:3.72, stick:2.62, capacity:.77, color:0xad983b },
  g22: { name:'G22 Tracked', class:'Medium', mass:22.4, scale:1, speed:1.55, power:129, boom:4.15, stick:3.04, capacity:1.16, color:0xd79529 },
  g38: { name:'G38 Heavy', class:'Heavy', mass:38.2, scale:1.25, speed:1.33, power:225, boom:4.94, stick:3.72, capacity:1.82, color:0xba8131 },
};

export const tools = {
  trench: { name:'Trenching Bucket', group:'Earthmoving', description:'Toothed narrow profile for deep cuts and utility trenches.', width:.65, length:.91, capacity:.62, kind:'bucket', icon:'bucket' },
  gp: { name:'General Purpose Bucket', group:'Earthmoving', description:'Toothed bucket for cutting, carrying and dumping soil.', width:1.13, length:1.06, capacity:1, kind:'bucket', icon:'bucket' },
  grade: { name:'Grading Bucket', group:'Earthmoving', description:'Wide straight edge for trimming and spreading soil.', width:1.78, length:.86, capacity:.88, kind:'bucket', icon:'grade' },
  rock: { name:'Rock Bucket', group:'Earthmoving', description:'Reinforced shell and long teeth for hard, stony ground.', width:1.19, length:1.14, capacity:1.08, kind:'bucket', icon:'bucket' },
  breaker: { name:'Hydraulic Breaker', group:'Hydraulic tools', description:'Press the chisel into rock and hold auxiliary power to break it.', width:.38, length:1.48, kind:'breaker', icon:'hammer' },
  forks: { name:'Pallet Forks', group:'Material handling', description:'Slide both tines into a pallet, then lift with the boom.', width:1.12, length:1.24, kind:'forks', icon:'forks' },
  grapple: { name:'Sorting Grapple', group:'Material handling', description:'Close the jaws with auxiliary power over logs, stones or pallets.', width:1.05, length:1.03, kind:'grapple', icon:'grip' },
  auger: { name:'Earth Auger', group:'Hydraulic tools', description:'Hold auxiliary power at the surface to bore a post hole.', width:.54, length:1.65, kind:'auger', icon:'drill' },
  plate: { name:'Plate Compactor', group:'Hydraulic tools', description:'Run the vibrating plate against the ground to flatten loose fill.', width:1.05, length:.64, kind:'plate', icon:'grade' },
};

export const toolSizes = { narrow: .79, standard: 1, wide: 1.24 };
export const BASE_SETUP = { site:'country', seed:27486, machine:'g22', tool:'gp', size:'standard', tilt:true };
export const BASE_OPTIONS = { quality:'auto', sound:false, follow:true, pattern:'ISO', light:'afternoon', sensitivity:1, touch:false };
