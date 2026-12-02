import * as T from '../vendor/three.module.min.js';
import { SITE_SIZE, BASE_SETUP, BASE_OPTIONS, sites, machines, tools, toolSizes, clamp, damp, random } from './config.js';
import { World, destroyScene } from './world.js';
import { Excavator, STEP } from './machine.js';
import { Input, idle } from './input.js';
import { EngineAudio } from './audio.js';
import { UI } from './ui.js';
import { material, geometry, vector } from './geometry.js';
import { roadX } from './terrain.js';

const STORAGE='grade-operator-v1';
const $=id=>document.getElementById(id);
const keys={site:sites,machine:machines,tool:tools,size:toolSizes};
const siteKey=setup=>`${setup.site}:${setup.seed}`;
const modeKeys={quality:['auto','low','high'],pattern:['ISO','SAE'],light:['morning','afternoon','overcast','dusk']};
const safeSetup=data=>{
  const result={...BASE_SETUP};
  for (const [key,values] of Object.entries(keys)) if(Object.hasOwn(values,data?.[key])) result[key]=data[key];
  if(Number.isInteger(data?.seed)) result.seed=clamp(data.seed,0,999999999);
  if(typeof data?.tilt==='boolean') result.tilt=data.tilt;
  return result;
};
const safeOptions=data=>{
  const result={...BASE_OPTIONS};
  for(const [key,values] of Object.entries(modeKeys)) if(values.includes(data?.[key])) result[key]=data[key];
  for(const key of ['sound','follow','touch']) if(typeof data?.[key]==='boolean') result[key]=data[key];
  if(Number.isFinite(data?.sensitivity)) result.sensitivity=clamp(data.sensitivity,.35,2);
  return result;
};
function loadStorage() {
  try {
    const data=JSON.parse(localStorage.getItem(STORAGE));
    if(data?.version===1) return data;
  } catch {}
  return {};
}
const wrap=angle=>((angle+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
const v=new T.Vector3(), point=new T.Vector3(), forward=new T.Vector3(), camUp=new T.Vector3(), target=new T.Vector3();
const quat=new T.Quaternion();

class Particles {
  constructor(scene,world,low) {
    this.world=world; this.count=low?42:90; this.cursor=0;
    this.list=Array.from({ length:this.count },()=>({life:0,p:vector(0,0,0),v:vector(0,0,0),roll:0,size:0,turn:0}));
    this.mesh=new T.InstancedMesh(geometry('boulder'),material(0xffffff),this.count);
    this.mesh.frustumCulled=false; this.mesh.count=0; this.obj=new T.Object3D();
    this.dirt=new T.Color(0x93724f); this.stone=new T.Color(0xb9a78d);
    scene.add(this.mesh);
  }
  spawn(x,y,z,count,rock) {
    for(let i=0;i<count;i++){
      const index=this.cursor++%this.count, p=this.list[index];
      p.life=.28+Math.random()*.63; p.p.set(x+(Math.random()-.5)*.49,y,z+(Math.random()-.5)*.58);
      p.v.set((Math.random()-.5)*(rock?3.9:2.1),Math.random()*(rock?2.45:.89)+.42,(Math.random()-.5)*2.6);
      p.size=.028+Math.random()*.082;p.roll=Math.random()*6;p.turn=Math.random()*9-4;p.rock=rock;
    }
  }
  update(dt) {
    let count=0;
    for(const particle of this.list) {
      if(particle.life<=0) continue;
      particle.life-=dt;
      particle.v.y-=8.8*dt; particle.p.addScaledVector(particle.v,dt);
      const h=this.world.field.height(particle.p.x,particle.p.z)+particle.size*.23;
      if(particle.p.y<h) { particle.p.y=h; particle.v.y=Math.abs(particle.v.y)*.18; particle.v.x*=.8; particle.v.z*=.8; }
      particle.roll+=particle.turn*dt;
      this.obj.position.copy(particle.p); this.obj.rotation.set(particle.roll,.23,particle.roll*.63);
      this.obj.scale.setScalar(particle.size*Math.min(1,particle.life*7+.02));
      this.obj.updateMatrix();
      this.mesh.setMatrixAt(count,this.obj.matrix);
      this.mesh.setColorAt(count,particle.rock?this.stone:this.dirt); count++;
    }
    this.mesh.count=count;
    if(count) { this.mesh.instanceMatrix.needsUpdate=true; this.mesh.instanceColor.needsUpdate=true; }
  }
}

class Game {
  constructor() {
    this.canvas=$('view'); this.stage=$('stage'); this.mini=$('minimap');
    this.mobile=matchMedia('(pointer:coarse)').matches||window.innerWidth<650;
    const saved=loadStorage();
    this.setup=safeSetup(saved.setup);
    this.options=safeOptions(saved.options);
    this.saves=saved.saves&&typeof saved.saves==='object'?saved.saves:{};
    this.mode='cab';
    this.lookX=0; this.lookY=0; this.zoom=1; this.last=0; this.acc=0;
    this.frames=0; this.fpsTime=0; this.fps=0; this.hudTime=0; this.saveTime=0; this.mapTime=0;
    this.resScale=1; this.motionUntil=0; this.redraw=true;
    this.renderer=new T.WebGLRenderer({ canvas:this.canvas, antialias:false, powerPreference:'low-power', stencil:false });
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.19;
    this.renderer.shadowMap.type=T.PCFShadowMap;
    this.camera=new T.PerspectiveCamera(54,1,.049,535);
    this.audio=new EngineAudio();
    this.ui=new UI(this);
    this.input=new Input(this.canvas,{
      view:()=>this.changeView(), help:()=>this.ui.open('help'), site:()=>this.ui.open('site'),
      yard:()=>this.ui.open('yard'), menu:action=>this.ui.padNavigate(action), escape:()=>this.ui.mode==='operate'?this.ui.open('settings'):this.ui.close(),
      look:(x,y)=>this.drag(x,y), recenter:()=>this.recenter(true), zoom:s=>this.zoomView(s),
    });
    this.build(this.saves[siteKey(this.setup)]);
    this.stage.addEventListener('pointerdown',()=>{if(this.options.sound)this.audio.start();},{once:true});
    document.addEventListener('keydown',()=>{if(this.options.sound)this.audio.start();},{once:true});
    this.canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault(); this.contextLost=true; this.input.clear();
      this.ui.showNotice('Graphics context paused');
    });
    this.canvas.addEventListener('webglcontextrestored',()=>{
      this.contextLost=false; this.last=0; this.redraw=true;
    });
    window.addEventListener('pagehide',()=>this.save());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.save();else this.last=0;});
    new ResizeObserver(()=>this.resize()).observe(this.stage);
    this.draw();
    $('loading').hidden=true;
    this.tick=this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  quality() {
    const low=this.options.quality==='low'||this.options.quality==='auto'&&this.mobile;
    return { ...this.options,low,shadows:this.options.quality==='high'?2:0 };
  }

  resize() {
    const w=this.stage.clientWidth, h=this.stage.clientHeight;
    if(!w||!h) return;
    const low=this.quality().low;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,low?1.12:1.4)*this.resScale);
    this.redraw=true;
    this.renderer.setSize(w,h,false);
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();
  }

  build(saved) {
    const settings=this.quality();
    if(this.scene) destroyScene(this.scene);
    this.scene=new T.Scene();
    this.renderer.shadowMap.enabled=!!settings.shadows;
    this.resScale=settings.low?.91:1;
    this.redraw=true;
    this.world=new World(this.scene,this.setup,settings,saved);
    this.machine=new Excavator(this.scene,this.world,this.setup,settings,saved?.machine);
    this.particles=new Particles(this.scene,this.world,settings.low);
    this.world.effect=this.particles.spawn.bind(this.particles);
    this.world.followLight(this.machine.pose.x,this.machine.pose.z);
    this.machine.details(0,idle());
    this.resize(); this.recenter(false);
    this.ui.updateSetup(); this.ui.refresh(this.fps,this.input);
    this.buildMap();
    this.renderMap();
  }

  save() {
    if(!this.machine) return;
    const key=siteKey(this.setup);
    this.saves[key]={ at:Date.now(), setup:{...this.setup}, ground:this.world.field.serialize(), objects:this.world.serializeProps(),falling:this.world.falling,machine:this.machine.save() };
    const recent=Object.entries(this.saves).sort((a,b)=>b[1].at-a[1].at).slice(0,8);
    this.saves=Object.fromEntries(recent);
    try {
      localStorage.setItem(STORAGE,JSON.stringify({ version:1,setup:this.setup,options:this.options,saves:this.saves }));
      $('save-status').querySelector('span').textContent='Local save';
    } catch { $('save-status').querySelector('span').textContent='Save unavailable'; }
  }

  applySetup(draft,action) {
    const next=safeSetup(draft), old=this.setup;
    if(action==='equip'&&['machine','tool','size','tilt'].every(key=>old[key]===next[key])) return;
    if(action==='load'&&siteKey(old)===siteKey(next)) { this.ui.showNotice('Worksite resumed'); return; }
    if(action==='equip') {
      this.emptyBucket();
      const saved=this.machine.save();
      const {x,z,yaw,slew}=saved.pose;
      this.save();
      const state=this.saves[siteKey(old)];
      const {load,pose,...stats}=saved;
      state.machine=stats;
      // Changing equipment returns the linkage to its transport pose at the current position.
      const defaults={ b:.645,a:-1.64,c:.66,spin:0,tilt:0 };
      state.machine.pose={ x,z,yaw,slew,...defaults };
      this.setup=next;
      this.build(state);
      this.save(); this.ui.showNotice(`${this.machine.tool.name} equipped`);
      return;
    }
    this.save();
    const remembered=this.saves[siteKey(next)];
    this.setup=remembered?.setup?safeSetup({...remembered.setup,site:next.site,seed:next.seed}):next;
    this.build(remembered);
    this.save(); this.ui.showNotice(remembered?'Saved worksite resumed':'New worksite generated');
  }

  emptyBucket() {
    const machine=this.machine;
    if(machine.load<=0) return;
    const p=machine.toolPoint();
    machine.world.field.deposit(p.x,p.z,machine.width*1.6,machine.length*1.5,machine.pose.yaw,machine.load);
    machine.load=0;
  }

  recover() {
    this.emptyBucket();
    const saved=this.machine.save();
    this.save();
    const state=this.saves[siteKey(this.setup)];
    state.machine={...saved,pose:null,load:0};
    this.build(state); this.save(); this.ui.showNotice('Excavator returned to staging area');
  }

  changeSettings(values) {
    const before=this.options;
    this.options=safeOptions({...before,...values});
    if(values.sound) this.audio.start();
    if(this.options.quality!==before.quality) { this.save(); this.build(this.saves[siteKey(this.setup)]); }
    else if(this.options.light!==before.light) this.world.setLight(this.options.light);
    this.redraw=true;
    this.ui.updateOptions(this.options); this.save();
  }

  changeView() {
    this.mode=this.mode==='cab'?'external':'cab';
    this.recenter(false); this.ui.updateView(this.mode);
  }

  recenter(notice) {
    this.lookX=this.mode==='external'?1.06:0; this.lookY=this.mode==='external'?.18:0;
    this.followPitch=0; this.zoom=1;
    this.redraw=true; this.motionUntil=performance.now()+430;
    if(notice) this.ui.showNotice('Camera centered');
  }

  drag(dx,dy) {
    const s=.0041*this.options.sensitivity;
    this.redraw=true;
    this.lookX=wrap(this.lookX+dx*s);
    this.lookY=clamp(this.lookY+dy*s,this.mode==='cab'?-.78:-.14,this.mode==='cab'?.68:1.23);
  }

  zoomView(delta) {
    this.redraw=true;
    this.zoom=clamp(this.zoom+delta*.075,this.mode==='cab'?.68:.65,this.mode==='cab'?1.32:1.75);
  }

  updateCamera(dt) {
    const m=this.machine,p=m.pose,s=m.spec.scale,cam=this.camera;
    target.copy(m.toolPoint());
    if(this.mode==='cab') {
      const eye=m.upper.localToWorld(m.eyeOffset.clone());
      const relative=m.upper.worldToLocal(target.clone()).sub(m.eyeOffset);
      const pitch=this.options.follow?clamp(Math.atan2(relative.y,Math.max(1.7,Math.hypot(relative.x,relative.z)))*.60,-.43,.30):-.06;
      this.followPitch=damp(this.followPitch,pitch,8,Math.max(dt,.018));
      const elev=clamp(this.followPitch-.007+this.lookY,-1.06,1.15);
      const yaw=-.095+this.lookX;
      forward.set(Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev));
      m.upper.getWorldQuaternion(quat);
      forward.applyQuaternion(quat);
      camUp.set(0,1,0).applyQuaternion(quat);
      cam.up.copy(camUp);
      cam.position.copy(eye);
      cam.lookAt(v.copy(eye).add(forward));
      const fov=(this.camera.aspect<1?79:this.camera.aspect<1.32?66:58)*this.zoom;
      if(cam.fov!==fov) { cam.fov=fov; cam.updateProjectionMatrix(); }
      m.cab.interior.visible=true;
    } else {
      m.cab.interior.visible=true;
      const yaw=p.yaw+p.slew+this.lookX;
      const center=point.set(p.x,m.root.position.y+2.03*s,p.z+2.35*s);
      const range=10.4*s*this.zoom;
      cam.up.set(0,1,0);
      cam.position.set(center.x+Math.sin(yaw)*range,center.y+range*(.4+Math.sin(this.lookY)*.68),center.z-Math.cos(yaw)*range);
      cam.position.y=Math.max(cam.position.y,this.world.field.height(cam.position.x,cam.position.z)+.68);
      cam.lookAt(center);
      const fov=cam.aspect<1?63:55;
      if(cam.fov!==fov) { cam.fov=fov; cam.updateProjectionMatrix(); }
    }
    cam.updateMatrixWorld();
    this.updateAim();
  }

  updateAim() {
    const cam=this.camera, aim=$('aim');
    const t=this.machine.toolPoint(), h=this.world.field.height(t.x,t.z);
    if(Math.abs(t.y-h)>.35||this.ui.mode!=='operate') { aim.classList.remove('visible'); return; }
    point.set(t.x,h+.024,t.z).project(cam);
    const visible=point.z<1&&point.z>-1&&Math.abs(point.x)<.87&&Math.abs(point.y)<.86;
    aim.classList.toggle('visible',visible);
    if(!visible) return;
    aim.style.left=(point.x*.5+.5)*100+'%'; aim.style.top=(.5-point.y*.5)*100+'%';
  }

  buildMap() {
    const canvas=document.createElement('canvas'), w=this.mini.width,h=this.mini.height;
    canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d'), style=this.setup.site;
    const rng=random(this.setup.seed+54907), colors=style==='coast'?['#575b45','#64614d','#73705b']:style==='city'?['#4d5044','#595a4e','#646257']:['#4b5140','#585b43','#66614b'];
    const mapX=x=>w*(.5+x/SITE_SIZE), mapZ=z=>h*(.5-z/SITE_SIZE);
    ctx.fillStyle=colors[1]; ctx.fillRect(0,0,w,h);
    for(let iz=0;iz<h;iz+=3) for(let ix=0;ix<w;ix+=3) {
      const px=(ix/w-.5)*SITE_SIZE,pz=(.5-iz/h)*SITE_SIZE;
      const g=this.world.field.height(px,pz);
      ctx.fillStyle=g< -2.35&&style==='coast'?'#426063':colors[Math.min(2,Math.max(0,Math.floor((g+rng()*.16+1.5)*.75)))];
      ctx.fillRect(ix,iz,3,3);
    }
    ctx.lineWidth=7; ctx.strokeStyle='#ac9770';
    ctx.beginPath();
    for(let z=-SITE_SIZE/2;z<=SITE_SIZE/2;z+=2) ctx.lineTo(mapX(roadX(z)),mapZ(z));
    ctx.stroke();
    ctx.strokeStyle='#d2b98868'; ctx.lineWidth=1.2;
    ctx.beginPath();
    for(let z=-SITE_SIZE/2;z<=SITE_SIZE/2;z+=2) ctx.lineTo(mapX(roadX(z)),mapZ(z));
    ctx.stroke();
    ctx.fillStyle='#b9b29a8c';
    for(const object of this.world.mapMarks) ctx.fillRect(mapX(object.x-object.hx),mapZ(object.z+object.hz),object.hx*2*w/SITE_SIZE,object.hz*2*h/SITE_SIZE);
    ctx.strokeStyle='#dcd7ad2e'; ctx.lineWidth=1;
    for(let x=0;x<w;x+=39) { ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke(); }
    for(let z=0;z<h;z+=38) { ctx.beginPath();ctx.moveTo(0,z);ctx.lineTo(w,z);ctx.stroke(); }
    const edge=ctx.createRadialGradient(w/2,h/2,w*.15,w/2,h/2,w*.59);
    edge.addColorStop(0,'#1c201000');edge.addColorStop(1,'#151c14c4');
    ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    ctx.textAlign='left';ctx.font='700 16px monospace';ctx.fillStyle='#e8d1a2';ctx.fillText('N',12,22);
    ctx.fillStyle='#e8d1a29e';ctx.font='12px monospace';ctx.fillText('50 m',14,h-12);
    ctx.lineWidth=2;ctx.strokeStyle='#e8d1a29e';ctx.beginPath();
    ctx.moveTo(14,h-31);ctx.lineTo(14,h-26);ctx.lineTo(14+50*w/SITE_SIZE,h-26);ctx.lineTo(14+50*w/SITE_SIZE,h-31);ctx.stroke();
    this.mapBase=canvas;
  }

  renderMap() {
    const canvas=this.mini, w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d'),p=this.machine.pose;
    ctx.drawImage(this.mapBase,0,0);
    ctx.save();ctx.translate(w*(.5+p.x/SITE_SIZE),h*(.5-p.z/SITE_SIZE));ctx.rotate(p.yaw+p.slew);
    ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,7);ctx.lineTo(0,4);ctx.lineTo(-8,7);ctx.closePath();
    ctx.fillStyle='#f4cb82';ctx.strokeStyle='#29291b';ctx.lineWidth=2;ctx.stroke();ctx.fill();ctx.restore();
  }

  draw(dt=0) {
    this.updateCamera(dt);
    this.world.updateShadows(this.machine);
    this.renderer.render(this.scene,this.camera);
  }

  tick(time) {
    requestAnimationFrame(this.tick);
    if(this.contextLost||document.hidden) return;
    const raw=this.last?(time-this.last)/1000:1/60;
    const dt=Math.min(.2,Math.max(0,raw));
    this.last=time;
    const input=this.input.read(this.options.pattern);
    const active=this.ui.mode==='operate';
    const driving=active&&Object.values(input).some(Boolean);
    if(driving) this.motionUntil=time+625;
    const moving=active&&(time<this.motionUntil||driving||this.particles.mesh.count>0||this.world.falling.length>0||this.world.props.some(prop=>prop.vy<0));
    if(moving) {
      this.acc+=dt;
      let loops=0;
      while(this.acc>=STEP&&loops++<12) {
        this.machine.update(STEP,input); this.world.moveProps(STEP);
        this.acc-=STEP;
      }
      this.acc=Math.min(this.acc,STEP*2);
      this.machine.details(dt,input);
      this.world.refreshSurface();
      this.particles.update(dt);
      this.world.followLight(this.machine.pose.x,this.machine.pose.z);
    } else this.acc=0;
    this.audio.update(this.machine,this.options.sound,!active,time/1000);
    this.frames++; this.fpsTime+=raw; this.hudTime+=dt; this.mapTime+=dt;
    if(this.fpsTime>.85) {
      this.fps=this.frames/this.fpsTime; this.frames=0; this.fpsTime=0;
      if(moving && this.options.quality==='auto' && this.fps<29 && this.resScale>.54) {
        this.resScale=Math.max(.54,this.resScale*.84); this.resize();
      }
    }
    if(this.hudTime>.11) { this.ui.refresh(this.fps,this.input);this.hudTime=0; }
    if(this.mapTime>.17) { this.renderMap();this.mapTime=0; }
    if(active) this.saveTime+=dt;
    if(this.saveTime>5) { this.save();this.saveTime=0; }
    if(this.redraw||moving||this.renderedMode!==this.ui.mode) {
      this.redraw=false; this.renderedMode=this.ui.mode; this.draw(dt);
    }
  }
}

try {
  new Game();
} catch(error) {
  console.error(error);
  $('loading').hidden=true;
  $('fatal').hidden=false;
  $('error-message').textContent='The game needs WebGL 2 and hardware acceleration. Try a current version of Chrome, Edge, Firefox or Safari.';
}
