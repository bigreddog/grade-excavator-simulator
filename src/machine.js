import * as T from '../vendor/three.module.min.js';
import { beam, geometry, material, mergeFixedMeshes, piece, placeBeam, profile, vector } from './geometry.js';
import { clamp, damp, machines, tools, toolSizes, SITE_SIZE } from './config.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const STEEL = 0x383c3b, DARK = 0x242729, RUBBER = 0x202426, PIN = 0x626664, CHROME = 0xbec5bd;
const SILVER = 0x909389, GLASS = 0x9cb6b5, SOIL = 0x795b3f;
const STEP = 1 / 60;

function labelTexture(text, background, color, size=48) {
  const c=document.createElement('canvas');
  c.width=256; c.height=80;
  const ctx=c.getContext('2d');
  ctx.fillStyle=background; ctx.fillRect(0,0,256,80);
  ctx.font=`900 ${size}px system-ui`; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillStyle=color; ctx.fillText(text, 128, 40);
  const texture=new T.CanvasTexture(c); texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function label(parent, text, x,y,z, width,height, yaw, background='#222627', color='#e5c27b') {
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:labelTexture(text,background,color),side:T.DoubleSide}));
  mesh.position.set(x,y,z); mesh.rotation.y=yaw; parent.add(mesh);
}

function axle(parent, x,y,z, width, radius, color=DARK) {
  const mesh=piece(parent,'cylinder',color,x,y,z,radius*2,width,radius*2);
  mesh.rotation.z=Math.PI / 2;
  return mesh;
}

function tube(parent, points, radius, color) {
  const curve=new T.CatmullRomCurve3(points.map(point => vector(...point)));
  const mesh=new T.Mesh(new T.TubeGeometry(curve,points.length*3,radius,6),material(color));
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, diameter, color=DARK) {
  const segments=[
    piece(parent,'cylinder',color,0,0,0,diameter,1,diameter),
    piece(parent,'cylinder',CHROME,0,0,0,diameter*.58,1,diameter*.58),
    piece(parent,'cylinder',STEEL,0,0,0,diameter*1.07,1,diameter*1.07),
  ];
  segments.forEach(segment=>{segment.userData.dynamic=true;});
  return segments;
}

function adjustCylinder(parts, a, b, fraction=.62) {
  const split=a.clone().lerp(b,fraction);
  placeBeam(parts[0], a, split);
  placeBeam(parts[1], split, b);
  placeBeam(parts[2], a.clone().lerp(b,fraction-.035),a.clone().lerp(b,fraction+.012));
}

function makeTracks(base, paint, scale) {
  const tracks=[];
  const sides=[1,-1];
  for (const sign of sides) {
    const x=sign*1.02*scale, width=.63*scale, w=1.57*scale, radius=.38*scale, y=.435*scale;
    const steel=profile(base,[[-w-radius,y],[-w-radius*.6,y-radius*.7],[-w,y-radius],[w,y-radius],[w+radius*.7,y-radius*.68],[w+radius,y],[w+radius*.65,y+radius*.72],[w,y+radius],[-w,y+radius],[-w-radius*.68,y+radius*.75]],width,STEEL,.045);
    steel.position.x=x;
    const band=profile(base,[[-w-radius*.48,y],[-w,y-radius*.53],[w,y-radius*.53],[w+radius*.48,y],[w,y+radius*.55],[-w,y+radius*.55]],width+.028,DARK,.022);
    band.position.x=x;
    for (const z of [-w,-w*.62,-w*.31,0,w*.31,w*.62,w]) {
      const r=Math.abs(z)===w ? radius*.77 : radius*.52;
      axle(base,x,y-(Math.abs(z)===w?0:radius*.34),z,width+.056,r,0x414442);
      const ox=x+sign*(width/2+.033);
      axle(base,ox,y-(Math.abs(z)===w?0:radius*.34),z,.047,r*.60,0x626457);
      axle(base,ox+sign*.024,y-(Math.abs(z)===w?0:radius*.34),z,.042,r*.21,0x323535);
    }
    const length=4*w+2*Math.PI*radius;
    const count=Math.floor(length/(.247*scale));
    const links=new T.InstancedMesh(geometry('box'),material(0x505150),count);
    links.castShadow=true;
    const ribs=new T.InstancedMesh(geometry('box'),material(0x74736b),count);
    base.add(links,ribs);
    tracks.push({ x,width,w,radius,y,length,count,links,ribs,offset:0 });
    for (const z of [-1.22,1.22]) piece(base,'box',paint,x,y+.31*scale,z*scale,width*.7,.065,.66*scale);
  }
  return tracks;
}

const trackTransform=new T.Object3D();
function drawTrack(track, velocity, dt) {
  const { x,width,w,radius,y,length,count,links,ribs }=track;
  track.offset=(track.offset + velocity*dt + length) % length;
  if (!velocity && track.ready) return;
  for (let i=0;i<count;i++) {
    let path=(i*length/count+track.offset)%length;
    let cy,cz,r;
    if (path<2*w) { cy=y+radius; cz=-w+path; r=0; }
    else if ((path-=2*w)<Math.PI*radius) {
      r=path/radius; cy=y+radius*Math.cos(r); cz=w+radius*Math.sin(r);
    } else if ((path-=Math.PI*radius)<2*w) {
      r=Math.PI; cy=y-radius; cz=w-path;
    } else {
      r=(path-2*w)/radius+Math.PI; cy=y+radius*Math.cos(r); cz=-w+radius*Math.sin(r);
    }
    trackTransform.position.set(x,cy,cz);
    trackTransform.rotation.set(r,0,0);
    trackTransform.scale.set(width*1.07,.062,length/count*.91);
    trackTransform.updateMatrix();
    links.setMatrixAt(i,trackTransform.matrix);
    trackTransform.position.y+=Math.cos(r)*.038;
    trackTransform.position.z+=Math.sin(r)*.038;
    trackTransform.scale.set(width*.98,.025,length/count*.23);
    trackTransform.updateMatrix();
    ribs.setMatrixAt(i,trackTransform.matrix);
  }
  links.instanceMatrix.needsUpdate=ribs.instanceMatrix.needsUpdate=true;
  if (!track.ready) { links.computeBoundingSphere(); ribs.computeBoundingSphere(); }
  track.ready=true;
}

function makeCab(upper, paint, size, id) {
  const cab=new T.Group();
  cab.scale.setScalar(size);
  upper.add(cab);
  const exterior=new T.Group(), interior=new T.Group();
  cab.add(exterior, interior);
  const frame=0x343936, trim=0x4b5048;
  const front=1.99, rear=-.73, left=1.49, right=.085, low=1.89, high=3.73;
  const windowMat=new T.MeshBasicMaterial({ color:GLASS, transparent:true, opacity:.095, side:T.DoubleSide, depthWrite:false });
  const a=vector(left,low,front), b=vector(right,low,front), c=vector(right,high,front-.22), d=vector(left,high,front-.22);
  for (const [p,q,r,s] of [[a,b,c,d],[a,d,vector(left,high,rear),vector(left,low,rear)],[b,c,vector(right,high,rear),vector(right,low,rear)]]) {
    const mesh=new T.Mesh(new T.BufferGeometry(),windowMat);
    mesh.geometry.setAttribute('position',new T.Float32BufferAttribute([...p,...q,...r,...p,...r,...s],3));
    mesh.renderOrder=10; cab.add(mesh);
  }
  for (const x of [left,right]) {
    beam(cab,vector(x,low-.1,front),vector(x,high+.075,front-.226),.104,frame,'box');
    beam(cab,vector(x,low-.15,rear),vector(x,high,rear),.176,frame,'box');
    beam(cab,vector(x,low,.43),vector(x,high,.43),.069,trim,'box');
    beam(cab,vector(x,low,front),vector(x,low,rear),.095,frame,'box');
    beam(cab,vector(x,high,front-.22),vector(x,high,rear),.14,frame,'box');
  }
  const sill=piece(cab,'box',0x2d302e,.79,low,front,1.46,.136,.15);
  sill.rotation.x=.12;
  piece(cab,'box',frame,.79,high,front-.22,1.59,.16,.19);
  piece(cab,'box',0x3c4038,.79,high+.075,.52,1.59,.15,2.67);
  piece(cab,'box',0x6a6957,.79,high-.012,.58,1.29,.061,2.23);
  piece(cab,'box',paint,.79,1.68,.64,1.52,.42,2.85);
  piece(cab,'box',STEEL,.79,1.85,.62,1.38,.13,2.54);
  piece(exterior,'box',frame,left+.035,2.02,.52,.085,.12,.43);
  piece(exterior,'box',PIN,left+.08,2.03,.54,.044,.053,.29);
  for (const z of [-.50,.79,1.51]) piece(exterior,'box',paint,left+.06,1.47,z,.17,.165,.33);

  // The wiper and external mirror stay attached to the rotating cab.
  beam(cab,vector(.25,1.96,2.025),vector(.43,2.74,1.929),.025,STEEL,'box');
  beam(cab,vector(.41,2.32,1.978),vector(.49,3.05,1.889),.025,0x242927,'box');
  beam(cab,vector(left-.01,3.45,1.73),vector(left+.39,3.18,1.97),.077,DARK);
  const mirror=piece(cab,'box',DARK,left+.42,3.06,1.99,.26,.45,.106);
  mirror.rotation.y=-.14;
  const reflection=piece(cab,'box',0x869b9c,left+.421,3.06,1.938,.205,.384,.02);
  reflection.rotation.y=-.14;
  piece(exterior,'box',DARK,.79,high+.16,1.338,.65,.11,.44);
  for (const x of [.40,1.18]) {
    piece(exterior,'box',DARK,x,high-.07,front-.018,.32,.2,.17);
    piece(exterior,'box',0xe8dfba,x,high-.07,front+.075,.23,.102,.018);
  }

  piece(interior,'box',0x36382f,.82,1.947,1.87,1.32,.14,.24);
  const softDash=piece(interior,'box',0x54554b,.79,2.035,1.83,1.32,.064,.30);
  softDash.rotation.x=.09;
  for (let j=0;j<7;j++) piece(interior,'box',DARK,1.014+j*.03,2.079,1.83,.015,.006,.12);
  for (let j=0;j<7;j++) piece(interior,'box',DARK,.301+j*.03,2.079,1.83,.015,.006,.12);
  const screen=new T.Group();
  screen.position.set(.21,2.237,1.765); screen.scale.setScalar(.81); screen.rotation.y=-.17; screen.rotation.x=.125;
  interior.add(screen);
  piece(screen,'box',DARK,0,0,0,.371,.244,.082);
  const panel=document.createElement('canvas'); panel.width=256; panel.height=164;
  const panelTexture=new T.CanvasTexture(panel); panelTexture.colorSpace=T.SRGBColorSpace;
  const screenFace=new T.Mesh(new T.PlaneGeometry(.317,.193),new T.MeshBasicMaterial({map:panelTexture,side:T.DoubleSide}));
  screenFace.position.z=-.046; screenFace.rotation.y=Math.PI; screen.add(screenFace);
  for (let j=0;j<4;j++) piece(screen,'box',j===3?0xb6974e:0x79796a,-.115+j*.077,-.108,-.052,.035,.012,.013);
  const sticks=[];
  for (const x of [.35,1.24]) {
    piece(interior,'box',0x333632,x,2.094,.87,.26,.32,.8);
    piece(interior,'box',0x555748,x,2.255,.89,.255,.065,.76);
    piece(interior,'cylinder',RUBBER,x,2.3,1.108,.172,.07,.17);
    const pivot=new T.Group(); pivot.position.set(x,2.31,1.112); interior.add(pivot); sticks.push(pivot);
    for (let j=0;j<4;j++) piece(pivot,'cylinder',0x292d2c,0,.015+j*.028,0,.146-j*.021,.021,.146-j*.021);
    beam(pivot,vector(0,.088,0),vector(.008,.22,.036),.052,STEEL);
    const grip=piece(pivot,'ball',0x262b29,.007,.244,.051,.101,.153,.102);
    grip.rotation.x=-.24;
    piece(pivot,'ball',0xb99c60,.009,.275,.093,.041,.045,.02);
  }
  piece(interior,'box',0x383932,.79,2.006,.17,.52,.16,.51);
  const seat=piece(interior,'box',0x323330,.79,2.3,-.153,.54,.65,.14);
  seat.rotation.x=-.11;
  for (const x of [.64,.95]) {
    const pedal=piece(interior,'box',0x535951,x,1.966,1.63,.18,.061,.32);
    pedal.rotation.x=-.19;
    for (let i=0;i<5;i++) piece(interior,'box',DARK,x,2.001,1.51+i*.047,.159,.017,.024);
  }
  label(exterior,id.toUpperCase(),left+.092,1.71,1.38,.28,.11,Math.PI/2,'#262824','#eac073');
  return { cab, interior, sticks, panel, panelTexture };
}

function makeAttachment(parent, id, width, length, paint, tilt) {
  const group=new T.Group(), holder=new T.Group();
  parent.add(holder); holder.add(group);
  const head=0x57534a, edge=0x917d5e;
  const jaw=[];
  const contact=[];
  const cutting=[];
  const tooth=width>1.3 ? 6 : width>.95 ? 5 : 3;
  const extend=(z,y)=>[z*length,y*length];
  axle(holder,0,0,0,width*.34,.145,STEEL);
  if (tilt) {
    const pitch=piece(holder,'cylinder',STEEL,0,-.112,0,width*.35,.25,width*.35);
    pitch.castShadow=true;
    piece(holder,'cylinder',paint,0,-.247,0,width*.44,.10,width*.44);
    piece(holder,'cylinder',PIN,0,-.319,0,width*.37,.058,width*.37);
    group.position.y=-.35;
  } else {
    piece(holder,'box',STEEL,0,-.105,0,width*.39,.195,.28);
    group.position.y=-.17;
  }
  if (tools[id].kind === 'bucket') {
    const rim=[[-.48,-.10],[-.64,-.22],[-.73,-.46],[-.68,-.68],[-.48,-.84],[-.13,-.94],[.34,-.88],[.53,-.79],[.06,-.67],[-.17,-.55],[-.25,-.28],[-.19,-.12]];
    profile(group,rim.map(p=>extend(...p)),width,head,.023);
    for (const sign of [-1,1]) {
      const side=profile(group,[[-.48,-.10],[-.67,-.23],[-.74,-.54],[-.64,-.72],[-.45,-.85],[-.12,-.93],[.44,-.90],[.53,-.79],[.13,-.47],[-.13,-.25],[-.19,-.10]].map(p=>extend(...p)),.083,head,.016);
      side.position.x=sign*(width*.5-.013);
      const wear=profile(group,[[-.68,-.53],[-.59,-.76],[-.40,-.86],[-.15,-.93],[.22,-.91],[.24,-.86],[-.19,-.86],[-.44,-.77],[-.6,-.60]].map(p=>extend(...p)),.063,edge,.01);
      wear.position.x=sign*(width*.51);
      axle(group,sign*width*.35,-.118*length,-.305*length,.111,.056,SILVER);
      contact.push(vector(sign*width*.46,-.53*length,-.65*length),vector(sign*width*.46,-.78*length,-.45*length));
    }
    for (let j=0;j<4;j++) {
      const stiffener=profile(group,[[-.56,-.115],[-.73,-.45],[-.72,-.63],[-.52,-.65],[-.64,-.45],[-.49,-.13]].map(p=>extend(...p)),.051,0x747063,.009);
      stiffener.position.x=width*(j/4-.375);
    }
    piece(group,'box',edge,0,-.878*length,.345*length,width*1.04,.061*length,.247*length).rotation.x=.1;
    const teeth=id==='grade'?2:tooth;
    for (let j=0;j<teeth;j++) {
      const x=width*((j+.5)/teeth-.5);
      const tip=id==='grade'?.53:id==='rock'?.71:.63;
      if (id!=='grade') {
        const toothMesh=profile(group,[[.339,-.875],[.48,-.935],[tip,-.947],[tip,-.904],[.53,-.859],[.36,-.818]].map(p=>extend(...p)),Math.min(width/tooth*.64,.135),0x9b8768,.013);
        toothMesh.position.x=x;
      }
      cutting.push(vector(x,-.926*length,tip*length));
    }
  }
  if (id==='breaker') {
    const h=length;
    profile(group,[[-.14,-.02],[-.21,-.13],[-.22,-h*.61],[-.1,-h*.72],[.13,-h*.72],[.21,-h*.63],[.21,-.12],[.14,-.02]],width*.81,paint,.032);
    piece(group,'box',DARK,0,-h*.19,-.176,width*.79,.28,.125);
    piece(group,'cylinder',STEEL,0,-h*.73,0,width*.51,h*.18,width*.51);
    piece(group,'cylinder',CHROME,0,-h*.86,0,width*.34,h*.25,width*.34);
    const bit=piece(group,'needle',PIN,0,-h*.98,0,width*.34,h*.10,width*.34);
    bit.rotation.z=Math.PI;
    cutting.push(vector(0,-h*1.025,0));
    contact.push(vector(0,-h*.76,0));
  }
  if (id==='forks') {
    const h=length*.58;
    piece(group,'box',STEEL,0,-h*.32,0,width*1.13,.098,.155);
    piece(group,'box',PIN,0,-h*.88,.013,width*1.07,.093,.14);
    for (const x of [-width*.35,width*.35]) {
      const fork=profile(group,[[-.083,-.12],[-.125,-h+.069],[-.016,-h-.06],[length*.90,-h-.048],[length,-h-.013],[length,-h+.015],[.13,-h+.032],[.034,-h+.12],[.042,-.13]],.114,STEEL,.016);
      fork.position.x=x;
      for (const z of [.08,.44,.84,1]) cutting.push(vector(x,-h-.043,z*length));
      contact.push(vector(x,-h*.37,0));
    }
  }
  if (id==='grapple') {
    piece(group,'box',STEEL,0,-.18,0,width*.64,.29,.45);
    for (const sign of [-1,1]) {
      const side=new T.Group(); side.position.set(0,-.23,sign*.154); group.add(side); jaw.push(side);
      for (const x of [-width*.34,0,width*.34]) {
        const prong=profile(side,[[sign*.025,.026],[sign*.23,-.025],[sign*.45,-.27],[sign*.47,-.55],[sign*.35,-.69],[sign*.236,-.752],[sign*.288,-.59],[sign*.333,-.42],[sign*.22,-.2],[sign*.026,-.09]].map(([z,y])=>[z*length,y*length]),.086,head,.022);
        prong.position.x=x;
      }
      cutting.push(vector(0,-length*.85,sign*.3*length));
    }
  }
  if (id==='auger') {
    const h=length;
    piece(group,'cylinder',paint,0,-.19,0,width*.69,.32,width*.69);
    piece(group,'cylinder',PIN,0,-h*.55,0,.118,h*.83,.118);
    const vertices=[], indices=[], segments=44;
    for (let i=0;i<=segments;i++) {
      const t=i/segments, a=t*Math.PI*7, y=-h*(.27+t*.67), r=width*.51*(1-Math.max(0,t-.86)*2.8);
      vertices.push(Math.cos(a)*r,y,Math.sin(a)*r,Math.cos(a)*.053,y+.026,Math.sin(a)*.053);
      if (i<segments) indices.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2);
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geom.setIndex(indices); geom.computeVertexNormals();
    const rotor=new T.Mesh(geom,new T.MeshLambertMaterial({color:STEEL,side:T.DoubleSide}));
    group.add(rotor); jaw.push(rotor);
    cutting.push(vector(0,-h*.976,0));
    contact.push(vector(0,-h*.27,0));
  }
  if (id==='plate') {
    piece(group,'box',STEEL,0,-.23,0,width*.50,.35,length*.69);
    piece(group,'cylinder',paint,0,-.42,0,width*.59,.20,width*.59);
    const plate=profile(group,[[-length*.7,-.49],[-length*.7,-.555],[-length*.49,-.627],[length*.49,-.627],[length*.7,-.55],[length*.7,-.49]],width,head,.022);
    plate.castShadow=true;
    for (const x of [-width*.4,width*.4]) for (const z of [-length*.47,length*.47]) cutting.push(vector(x,-.617,z));
  }
  const soil=piece(group,'stone',SOIL,0,-.555*length,-.16*length,width*.78,length*.4,length*.91);
  soil.visible=false;
  group.traverse(object => { if (object.isMesh) object.castShadow=true; });
  return { group,holder,jaw,contact,cutting,soil };
}

export class Excavator {
  constructor(scene, world, setup, settings, save) {
    this.scene=scene; this.world=world; this.setup=setup; this.settings=settings;
    this.spec=machines[setup.machine]; this.tool=tools[setup.tool];
    const s=this.spec.scale, paint=this.spec.color, size=toolSizes[setup.size];
    this.width=this.tool.width*s*size;
    this.length=this.tool.length*s*Math.sqrt(size);
    this.capacity=this.spec.capacity*(this.tool.capacity || 0)*size;
    this.pose={ x:0,z:0,yaw:0,slew:0,b:.645,a:-1.64,c:.66,spin:0,tilt:0 };
    if (save?.pose && Object.keys(this.pose).every(key=>Number.isFinite(save.pose[key]))) Object.assign(this.pose,save.pose);
    this.load=clamp(Number(save?.load)||0,0,this.capacity);
    this.total=Number(save?.total)||0;
    this.shift=Number(save?.shift)||0;
    this.compacted=Number(save?.compacted)||0;
    this.broken=Number(save?.broken)||0;
    this.root=new T.Group(); this.upper=new T.Group();
    scene.add(this.root); this.root.add(this.upper);
    this.tracks=makeTracks(this.root,paint,s);
    piece(this.root,'box',STEEL,0,.61*s,-.013,1.61*s,.47*s,2.45*s);
    piece(this.root,'cylinder',STEEL,0,.983*s,-.065*s,1.65*s,.25*s,1.65*s);
    piece(this.root,'cylinder',PIN,0,1.052*s,-.065*s,1.48*s,.086*s,1.48*s);
    const house=profile(this.upper,[[-1.88*s,1.13*s],[-2.08*s,1.28*s],[-2.11*s,1.93*s],[-1.85*s,2.16*s],[-.63*s,2.25*s],[.77*s,2.16*s],[1.17*s,1.89*s],[1.18*s,1.28*s],[.94*s,1.12*s]],2.64*s,paint,.075*s);
    // Keep the upper structure to the rear of the cab door and glazing.
    house.position.z=-.3*s;
    const foot=piece(this.upper,'box',STEEL,0,1.145*s,-.18*s,2.68*s,.19*s,3.7*s);
    foot.castShadow=true;
    for (const y of [1.71,1.80,1.89,1.98]) piece(this.upper,'box',STEEL,-1.34*s,y*s,-1.13*s,.042,.034*s,.97*s);
    for (const x of [-1.38,1.38]) piece(this.upper,'box',DARK,x*s,1.52*s,-1.32*s,.05,.106*s,.31*s);
    const vents=piece(this.upper,'box',DARK,-.62*s,2.246*s,-.65*s,.68*s,.065*s,1.60*s);
    vents.rotation.x=-.028;
    for(let i=0;i<10;i++) piece(this.upper,'box',PIN,-.62*s,2.287*s,(-1.26+i*.125)*s,.58*s,.017*s,.046*s);
    for(const x of [-1.13,1.13]) {
      piece(this.upper,'box',DARK,x*s,1.75*s,-2.335*s,.31*s,.155*s,.15*s);
      piece(this.upper,'box',0x90392b,x*s,1.765*s,-2.418*s,.237*s,.084*s,.022*s);
      const hand=beam(this.upper,vector(x*s,2.184*s,-1.7*s),vector(x*s,2.236*s,-.91*s),.052*s,DARK);
      hand.castShadow=true;
    }
    label(this.upper,'GRADE',0,1.69*s,-2.432*s,1.20*s,.23*s,Math.PI,'#302d27','#e6bd67');
    label(this.upper,setup.machine.toUpperCase(),-1.355*s,1.86*s,-.30*s,.48*s,.17*s,-Math.PI/2,'#30332a','#e8c479');
    this.cab=makeCab(this.upper,paint,s,setup.machine);

    this.boom=new T.Group(); this.boom.position.set(-.65*s,1.74*s,.70*s); this.upper.add(this.boom);
    this.stick=new T.Group(); this.stick.position.z=this.spec.boom; this.boom.add(this.stick);
    this.toolPivot=new T.Group(); this.toolPivot.position.z=this.spec.stick; this.stick.add(this.toolPivot);
    const b=this.spec.boom, a=this.spec.stick;
    profile(this.boom,[[0,-.24*s],[b*.28,-.015*s],[b*.62,.17*s],[b*.92,-.13*s],[b,-.115*s],[b+.17*s,-.018],[b+.14*s,.14*s],[b*.86,.31*s],[b*.58,.57*s],[b*.37,.47*s],[b*.09,.26*s],[-.13*s,.17*s],[-.22*s,-.1*s]],.58*s,paint,.046*s);
    profile(this.stick,[[-.26*s,.15*s],[-.17*s,.3*s],[a*.33,.235*s],[a*.94,.153*s],[a+.09*s,.08*s],[a+.1*s,-.109*s],[a*.87,-.133*s],[a*.40,-.164*s],[a*.08,-.24*s],[-.19*s,-.146*s]],.379*s,paint,.033*s);
    for (const [parent,z,w,r] of [[this.boom,0,.70,.236],[this.boom,b,.64,.19],[this.stick,a,.49,.135]]) {
      axle(parent,0,0,z,w*s,r*s,0x6d6451);
      for (const sign of [-1,1]) {
        axle(parent,sign*w*.524*s,0,z,.075*s,r*.64*s,SILVER);
        axle(parent,sign*w*.589*s,0,z,.034*s,r*.33*s,STEEL);
      }
    }
    label(this.boom,'GRADE',.302*s,.36*s,b*.52,1.03*s,.226*s,Math.PI/2,'#313129','#f1cd77');
    for (const x of [-.22*s,.25*s]) {
      tube(this.boom,[[x,.12*s,.13],[x,.44*s,b*.25],[x,.593*s,b*.55],[x,.42*s,b*.75],[x,.23*s,b]],.028*s,RUBBER);
      tube(this.stick,[[x*.67,.22*s,0],[x*.67,.30*s,a*.24],[x*.67,.205*s,a*.73],[x*.67,.13*s,a*.95]],.024*s,RUBBER);
      for (const z of [a*.37,a*.7,a*.9]) piece(this.stick,'box',PIN,x*.68,.203*s,z,.065*s,.055*s,.10*s);
    }
    this.boomCylinder=cylinder(this.upper,.238*s,paint);
    this.stickCylinder=cylinder(this.boom,.204*s,STEEL);
    this.curlCylinder=cylinder(this.stick,.151*s,STEEL);
    this.curlLink=piece(this.stick,'box',paint,0,0,0,.185*s,1,.119*s);
    this.curlLink.userData.dynamic=true;
    this.attachment=makeAttachment(this.toolPivot,setup.tool,this.width,this.length,paint,setup.tilt);
    this.root.traverse(obj => { if (obj.isMesh && settings.shadows && !obj.material.transparent) obj.castShadow=true; });

    this.attachment.soil.userData.dynamic=true;
    mergeFixedMeshes(this.root,mergeGeometries);
    this.speedL=0; this.speedR=0; this.rotationSpeed=0; this.pressure=0; this.engine=0; this.contact='READY';
    this.grip=0; this.held=null; this.auxActive=false; this.lastCut=0;
    this.axes={ b:0,a:0,c:0 };
    this.cutClock=0;
    this.eyeOffset=vector(.81*s,3.015*s,.56*s);
    this.ghost=vector(0,0,0);
    this.panelTime=1;
    this.snapBase();
    this.sync();
    for(let i=0;i<20&&this.interference(false)>.045&&this.pose.b<1.17;i++) {
      this.pose.b+=.032; this.sync();
    }
    for (const track of this.tracks) drawTrack(track,0,0);
  }

  snapBase(dt=0) {
    const p=this.pose, s=this.spec.scale, field=this.world.field, sin=Math.sin(p.yaw), cos=Math.cos(p.yaw);
    const grade=(u,v)=>field.height(p.x+u*cos+v*sin,p.z+v*cos-u*sin);
    const front=(grade(-s,1.57*s)+grade(s,1.57*s))*.5, rear=(grade(-s,-1.57*s)+grade(s,-1.57*s))*.5;
    const left=(grade(s,1.42*s)+grade(s,-1.42*s))*.5, right=(grade(-s,1.42*s)+grade(-s,-1.42*s))*.5;
    const center=grade(0,0), y=Math.max(center-.08*s,(front+rear)*.5);
    this.root.position.set(p.x,dt?damp(this.root.position.y,y,16,dt):y,p.z);
    const pitch=-Math.atan2(front-rear,3.14*s), roll=Math.atan2(left-right,2*s);
    this.root.rotation.set(clamp(pitch,-.62,.62),p.yaw,clamp(roll,-.58,.58),'YXZ');
  }

  sync() {
    const p=this.pose;
    this.upper.rotation.y=p.slew;
    this.boom.rotation.x=-p.b;
    this.stick.rotation.x=-p.a;
    this.toolPivot.rotation.x=-p.c;
    this.attachment.group.rotation.order='ZXY';
    this.attachment.group.rotation.set(0,p.spin,p.tilt);
    this.root.updateMatrixWorld(true);
  }

  drawPanel(dt) {
    this.panelTime+=dt;
    if (this.panelTime<.18) return;
    this.panelTime=0;
    const {panel,panelTexture}=this.cab, ctx=panel.getContext('2d');
    ctx.fillStyle='#28352e'; ctx.fillRect(0,0,256,164);
    ctx.fillStyle='#a5af86'; ctx.font='700 18px monospace'; ctx.fillText(this.setup.machine.toUpperCase()+'   SYSTEM',16,29);
    ctx.fillStyle='#e6c587'; ctx.font='700 43px monospace'; ctx.fillText(String(Math.round(1100+this.engine*1020)),13,78);
    ctx.font='700 15px monospace'; ctx.fillText('RPM',145,78);
    ctx.fillStyle='#4b5541'; ctx.fillRect(16,87,224,9);
    ctx.fillStyle='#d2aa62'; ctx.fillRect(16,87,224*(.28+this.engine*.68),9);
    ctx.fillStyle='#c1c298'; ctx.font='700 17px monospace';
    ctx.fillText('HYD '+Math.round(38+this.pressure*283)+' BAR',16,126);
    ctx.fillStyle='#56654a'; ctx.fillRect(16,138,224,5);
    ctx.fillStyle='#8caa6d'; ctx.fillRect(16,138,224*(.12+this.pressure*.88),5);
    panelTexture.needsUpdate=true;
  }

  details(dt, input) {
    this.drawPanel(dt);
    const s=this.spec.scale,b=this.spec.boom,a=this.spec.stick;
    adjustCylinder(this.boomCylinder,vector(-.64*s,1.25*s,1.08*s),this.upper.worldToLocal(this.boom.localToWorld(vector(0,-.11*s,b*.51))),.57);
    adjustCylinder(this.stickCylinder,vector(0,.435*s,b*.38),this.boom.worldToLocal(this.stick.localToWorld(vector(0,.21*s,a*.34))),.61);
    const pivot=this.stick.worldToLocal(this.toolPivot.localToWorld(vector(0,-.09*s,.13*s)));
    const link=vector(0,.22*s,a-.245*s);
    adjustCylinder(this.curlCylinder,vector(0,.195*s,a*.28),link,.64);
    placeBeam(this.curlLink,link,pivot);
    this.cab.sticks[0].rotation.set(input.stick*.34,0,-input.slew*.35);
    this.cab.sticks[1].rotation.set(-input.boom*.34,0,-input.curl*.35);
    for (let i=0;i<2;i++) drawTrack(this.tracks[i],-(i===0?this.speedL:this.speedR),dt);
    const fill=this.capacity?this.load/this.capacity:0;
    this.attachment.soil.visible=fill>.02;
    this.attachment.soil.scale.set(this.width*.80,this.length*(.16+.42*fill),this.length*.76);
    this.attachment.soil.position.y=this.length*(-.63+fill*.10);
    if (this.setup.tool==='auger' && this.auxActive) this.attachment.jaw[0].rotation.y+=11*dt;
    if (this.setup.tool==='grapple') for (let i=0;i<2;i++) this.attachment.jaw[i].rotation.x=(i===0?1:-1)*this.grip*.6;
  }

  toolPoint() {
    const points=this.attachment.cutting;
    this.ghost.set(0,0,0);
    for (const p of points) this.ghost.add(p);
    this.ghost.multiplyScalar(1/points.length);
    return this.attachment.group.localToWorld(this.ghost);
  }

  mobility(dt, input) {
    const p=this.pose, s=this.spec.scale, world=this.world;
    this.speedL=damp(this.speedL,input.left*this.spec.speed,7,dt);
    this.speedR=damp(this.speedR,input.right*this.spec.speed,7,dt);
    const speed=(this.speedL+this.speedR)/2;
    const yaw=p.yaw+(this.speedR-this.speedL)/(2.03*s)*dt;
    const x=p.x+Math.sin(yaw)*speed*dt, z=p.z+Math.cos(yaw)*speed*dt;
    if ((Math.abs(speed)+Math.abs(this.speedL-this.speedR))<.004) return;
    const y=world.field.height(p.x,p.z), sin=Math.sin(yaw), cos=Math.cos(yaw);
    const boundary=SITE_SIZE/2-3.1*s;
    let blocked=Math.abs(x)>boundary || Math.abs(z)>boundary || world.setup.site==='coast'&&world.field.height(x,z)<-2.49;
    for (const u of [-1.16*s,0,1.16*s]) for (const v of [-1.71*s,0,1.71*s]) {
      const px=x+u*cos+v*sin,pz=z+v*cos-u*sin;
      const h=world.field.height(px,pz);
      if (h-y>.76*s || y-h>1.14*s || world.contact(px,h+.34*s,pz,.33*s)) blocked=true;
    }
    if (!blocked) {
      const before=this.interference(false);
      const previous=[p.x,p.z,p.yaw];
      const oldY=this.root.position.y;
      p.x=x; p.z=z; p.yaw=yaw;
      this.snapBase(); this.sync();
      if (this.interference(false)>before+.026 || this.houseContact() && !this.wasHouseContact) {
        [p.x,p.z,p.yaw]=previous; this.snapBase(); this.sync(); blocked=true;
      } else {
        this.root.position.y=damp(oldY,this.root.position.y,20,dt);
        this.shift+=Math.abs(speed)*dt;
      }
    }
    if (blocked) {
      this.speedL*=.25; this.speedR*=.25; this.contact='TRAVEL BLOCKED';
    }
  }

  houseContact() {
    const s=this.spec.scale;
    for (const x of [-1.24,1.24]) for (const z of [-2.26,-1.12,1.23]) {
      const p=this.upper.localToWorld(vector(x*s,1.54*s,z*s));
      if (this.world.contact(p.x,p.y,p.z,.23*s)) return true;
    }
    return false;
  }

  interference(canCut) {
    const s=this.spec.scale, w=this.world, p=this.pose;
    let depth=0;
    const sense=(pos,radius,ground=true,solid=true) => {
      if (ground) depth=Math.max(depth,w.field.height(pos.x,pos.z)+radius-pos.y);
      if (solid && w.contact(pos.x,pos.y,pos.z,radius,this.held)) depth=Math.max(depth,.2);
    };
    const own=(pos,radius)=>{
      const local=this.upper.worldToLocal(pos.clone());
      const cab=local.x>.04*s-radius*.5&&local.x<1.46*s+radius*.4&&local.y>1.92*s-radius*.4&&local.y<3.69*s+radius*.48&&local.z>-.72*s-radius*.4&&local.z<1.97*s+radius*.4;
      const rear=Math.abs(local.x)<1.32*s+radius*.48&&local.y<2.10*s&&local.y>1.11*s&&local.z> -2.29*s&&local.z<.64*s;
      if(cab||rear) depth=Math.max(depth,.34);
    };
    for (const [part,length,radius,offset] of [[this.boom,this.spec.boom,.22*s,.17*s],[this.stick,this.spec.stick,.16*s,.06*s]]) {
      for (const t of [.18,.42,.67,.91]) {
        const sample=part.localToWorld(vector(0,offset,length*t));
        sense(sample,radius);
        if(part===this.stick||t>.37) own(sample,radius);
      }
    }
    for (const point of this.attachment.contact) {
      const position=this.attachment.group.localToWorld(point.clone());
      sense(position,.085*s,true,this.setup.tool!=='forks'&&this.setup.tool!=='grapple');
      own(position,.085*s);
    }
    for (const point of this.attachment.cutting) {
      const pos=this.attachment.group.localToWorld(point.clone());
      const materialHandling=['forks','grapple','breaker'].includes(this.setup.tool);
      sense(pos,.036*s,!canCut,!materialHandling);
      if (materialHandling) {
        const contact=w.contact(pos.x,pos.y,pos.z,.042*s,this.held);
        const acceptsProp=contact && ((this.setup.tool==='forks'&&contact.kind==='pallet')||(this.setup.tool==='grapple'&&contact.kind)||(this.setup.tool==='breaker'&&contact.kind==='rock'));
        if (contact&&!acceptsProp) depth=Math.max(depth,.18);
      }
      own(pos,.07*s);
      const local=this.root.worldToLocal(pos);
      if (Math.abs(local.x)<1.44*s && Math.abs(local.z)<2.14*s && local.y<2.1*s) depth=Math.max(depth,.48);
    }
    return depth;
  }

  hydraulics(dt,input) {
    const p=this.pose, s=this.spec.scale;
    const fill=this.capacity?this.load/this.capacity:this.held?.radius||0;
    const rate=1.03/(Math.sqrt(s)*(1+fill*.18));
    this.rotationSpeed=damp(this.rotationSpeed,input.slew*.61/Math.sqrt(s),7,dt);
    this.axes.b=damp(this.axes.b,input.boom,10,dt);
    this.axes.a=damp(this.axes.a,input.stick,10,dt);
    this.axes.c=damp(this.axes.c,input.curl,10,dt);
    const bucket=this.tool.kind==='bucket';
    const drill=this.setup.tool==='auger'&&input.aux;
    const canCut=bucket&&this.load<this.capacity-.001&&(this.axes.c<-.075||this.axes.a<-.12||this.axes.b<-.1) || drill;
    const grip=this.setup.tool==='grapple';
    const setters={
      slew: p.slew+this.rotationSpeed*dt,
      b:clamp(p.b+this.axes.b*.56*rate*dt,-.49,1.35),
      a:clamp(p.a+this.axes.a*.77*rate*dt,-2.52,-.32),
      c:clamp(p.c+this.axes.c*.98*rate*dt,-1.72,1.39),
      spin:p.spin+(this.setup.tilt?input.spin:0)*1.25*dt,
      tilt:clamp(p.tilt+(this.setup.tilt?input.tilt:0)*.8*dt,-.79,.79),
    };
    for (const key of Object.keys(setters)) {
      if (Math.abs(setters[key]-p[key])<.00008) continue;
      const old=p[key], prior=this.interference(canCut), wasHouse=this.houseContact();
      p[key]=setters[key]; this.sync();
      if (this.interference(canCut)>prior+.011 || (!wasHouse&&this.houseContact())) {
        p[key]=old; this.sync(); this.contact='CONTACT LIMIT';
      }
    }
    this.wasHouseContact=this.houseContact();
    this.auxActive=input.aux;
    if (grip) {
      if (input.aux && !this.prevAux) this.gripClose=!this.gripClose;
      this.grip=damp(this.grip,this.gripClose?1:0,8,dt);
    }
    this.prevAux=input.aux;
    this.cutClock+=dt;
    this.soil(dt,input,canCut);
    this.handling(input);
  }

  soil(dt,input,canCut) {
    const tool=this.setup.tool, p=this.pose, world=this.world, field=world.field;
    const point=this.toolPoint(), ground=field.height(point.x,point.z), near=point.y-ground;
    const yaw=p.yaw+p.slew+p.spin;
    if (this.cutClock<.09) return;
    const step=this.cutClock; this.cutClock=0;
    const hardness=world.info.firmness, strength=Math.sqrt(this.spec.power/129);
    if (this.tool.kind==='bucket'&&canCut&&near<.105 && near>-this.length*1.28) {
      const bite=step*strength*(tool==='rock' ? 1.33:1.04)/hardness;
      this.lastCut=field.cut(point.x,point.z,this.width,this.length*.85,yaw,point.y-.038,this.capacity-this.load,bite);
      if (this.lastCut>.001) {
        this.load+=this.lastCut; this.total+=this.lastCut; this.contact='CUTTING SOIL';
        world.effect?.(point.x,ground+.04,point.z,Math.min(5,Math.ceil(this.lastCut*100)),false);
      }
    }
    const pitch=p.b+p.a+p.c;
    const sideSpill=Math.abs(p.tilt)>.59;
    if (this.load>.001 && (sideSpill || (pitch>.23 || pitch<-2.83) && (this.axes.c>.08||this.axes.a>.12||pitch>.55||pitch<-2.95))) {
      const amount=Math.min(this.load,step*(.5+Math.abs(pitch)*.29)*Math.max(.7,this.capacity));
      if(sideSpill) {
        const side=Math.sign(p.tilt)*this.width*.48;
        point.x+=Math.cos(yaw)*side;point.z-=Math.sin(yaw)*side;
      }
      const width=this.width*1.55, length=Math.max(1.05,this.length*1.28);
      const released=world.dropSoil?world.dropSoil(point,width,length,yaw,amount):field.deposit(point.x,point.z,width,length,yaw,amount);
      this.load-=released;
      this.contact='DUMPING SPOIL';
      world.effect?.(point.x,Math.max(ground,point.y)+.08,point.z,Math.min(8,Math.ceil(amount*76)),false);
    }
    if (tool==='breaker' && input.aux) {
      for (const rock of world.props) {
        if (rock.kind!=='rock'||rock.broken||rock.held||Math.hypot(point.x-rock.x,point.z-rock.z)>rock.radius+.21||Math.abs(point.y-rock.y)>rock.base+.31) continue;
        rock.integrity-=step*1.08*strength/Math.max(.51,rock.radius);
        world.effect?.(point.x,Math.max(point.y,ground)+.08,point.z,7,true);
        this.contact='BREAKING ROCK';
        if (rock.integrity<=0) {
          rock.broken=true; rock.group.visible=false; this.broken++;
          field.deposit(rock.x,rock.z,rock.radius*2.7+.3,rock.radius*2+.3,0,rock.radius**3*.65);
        }
        break;
      }
    }
    if (tool==='auger'&&input.aux&&near<.13&&Math.abs(pitch)<.42) {
      const cut=field.cut(point.x,point.z,this.width*1.3,this.width*1.3,yaw,point.y-.06,step*.42*strength,step*.47/hardness);
      if (cut>.001) {
        field.deposit(point.x+this.width*.81,point.z,this.width*1.25,this.width*1.3,yaw,cut);
        this.total+=cut; this.contact='BORING'; world.effect?.(point.x,ground,point.z,4,false);
      }
    }
    if (tool==='plate'&&input.aux&&near<.23&&near>-.15&&Math.abs(pitch)<.38) {
      field.compact(point.x,point.z,this.width*1.35,this.length*2.5,yaw,.26);
      this.compacted+=step; this.contact='COMPACTING'; world.effect?.(point.x,ground,point.z,2,false);
    }
  }

  handling(input) {
    const id=this.setup.tool;
    if (id!=='forks'&&id!=='grapple') return;
    const group=this.attachment.group;
    const socket=vector(0,id==='forks'?-this.length*.57:-this.length*.60,id==='forks'?this.length*.57:0);
    const point=group.localToWorld(socket.clone());
    if (this.held) {
      const release=id==='grapple'? !this.gripClose : (input.aux|| point.y+this.held.base*.4<=this.world.field.height(point.x,point.z) || Math.abs(this.pose.b+this.pose.a+this.pose.c)>.59);
      if (release) { this.held.held=false; this.held.vy=0; this.held=null; return; }
      const pos=group.localToWorld(this.heldOffset.clone());
      const collision=this.world.contact(pos.x,pos.y,pos.z,this.held.radius*.75,this.held);
      if (collision) { this.held.held=false; this.held.vy=0; this.held=null; return; }
      this.held.x=pos.x; this.held.y=pos.y; this.held.z=pos.z; this.held.yaw=this.pose.yaw+this.pose.slew+this.pose.spin+this.heldAngle;
      this.world.positionProp(this.held);
      this.contact='CARRYING LOAD';
      return;
    }
    if (id==='grapple'&&!this.gripClose||id==='forks'&&input.aux) return;
    for (const object of this.world.props) {
      if (object.broken || object.held || id==='forks'&&object.kind!=='pallet' || object.radius>this.width*.9) continue;
      if (Math.hypot(point.x-object.x,point.z-object.z) > (id==='forks'?.42:.43+object.radius*.34)) continue;
      if (id==='forks') {
        const pitch=this.pose.b+this.pose.a+this.pose.c;
        const yaw=this.pose.yaw+this.pose.slew+this.pose.spin-object.yaw;
        if (Math.abs(Math.sin(yaw))>.49 || Math.abs(pitch)>.34 || Math.abs(point.y-object.y)>.15) continue;
      } else if (Math.abs(point.y-object.y)>.43 || this.grip<.42) continue;
      object.held=true; this.held=object;
      this.heldOffset=group.worldToLocal(vector(object.x,object.y,object.z));
      this.heldAngle=object.yaw-this.pose.yaw-this.pose.slew-this.pose.spin;
      break;
    }
  }

  update(dt,input) {
    this.contact='READY';
    this.mobility(dt,input);
    this.hydraulics(dt,input);
    this.pressure=damp(this.pressure,Math.min(1,(Math.abs(input.stick)+Math.abs(input.boom)+Math.abs(input.curl)+Math.abs(input.slew))*.29+(Math.abs(input.left)+Math.abs(input.right))*.21+(input.aux?.36:0)+(this.contact==='CONTACT LIMIT'?.4:0)),7,dt);
    this.engine=damp(this.engine,this.pressure,3.3,dt);
  }

  save() {
    return { pose:{...this.pose},load:this.load,total:this.total,shift:this.shift,compacted:this.compacted,broken:this.broken };
  }
}

export { STEP };
