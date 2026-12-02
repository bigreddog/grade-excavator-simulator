import { clamp } from './config.js';

const deadzone = value => Math.sign(value) * Math.max(0, (Math.abs(value)-.13)/.87);
const keyList=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE','KeyZ','KeyC','KeyJ','KeyL','KeyI','KeyK','Space','KeyV','KeyH','KeyM','KeyG','Home','Escape']);
export const idle = () => ({ slew:0, stick:0, boom:0, curl:0, left:0, right:0, spin:0, tilt:0, aux:false });

export class Input {
  constructor(canvas, callbacks) {
    this.keys=new Set(); this.pads={ left:[0,0],right:[0,0] }; this.pedals=new Map();
    this.callbacks=callbacks; this.buttons=[]; this.aux=false; this.modifier=false;
    this.menuButtons=[]; this.blocked=false; this.gamepad=null;
    window.addEventListener('keydown', event => {
      if (event.ctrlKey||event.metaKey||event.altKey||!keyList.has(event.code)||event.target?.matches('input, select, textarea, [contenteditable]')&&event.code!=='Escape') return;
      if ((event.code==='Space'||event.code.startsWith('Arrow'))&&this.blocked) return;
      if (event.code==='Space'&&event.target?.matches('button:focus-visible')) return;
      event.preventDefault();
      if (!event.repeat) {
        const action={ KeyV:'view',KeyH:'help',KeyM:'site',KeyG:'yard',Home:'recenter',Escape:'escape' }[event.code];
        if (action) callbacks[action]?.();
      }
      this.keys.add(event.code);
    });
    window.addEventListener('keyup',event=>this.keys.delete(event.code));
    window.addEventListener('blur',()=>this.clear());
    document.addEventListener('visibilitychange',()=>this.clear());
    let pointer=null, pointerX=0, pointerY=0;
    canvas.addEventListener('pointerdown',event=>{
      if (event.button!==0||this.blocked||pointer!==null) return;
      pointer=event.pointerId; pointerX=event.clientX; pointerY=event.clientY; canvas.setPointerCapture(pointer);
      canvas.classList.add('looking');
    });
    canvas.addEventListener('pointermove',event=>{
      if (event.pointerId!==pointer) return;
      callbacks.look(event.clientX-pointerX,event.clientY-pointerY);
      pointerX=event.clientX;pointerY=event.clientY;
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
      if (event.pointerId!==pointer) return;
      pointer=null; canvas.classList.remove('looking');
    });
    canvas.addEventListener('dblclick',()=>callbacks.recenter());
    canvas.addEventListener('wheel',event=>{callbacks.zoom(Math.sign(event.deltaY));event.preventDefault();},{ passive:false });
    document.querySelectorAll('[data-stick]').forEach(element=>this.bindStick(element));
    document.querySelectorAll('[data-pedal]').forEach(element=>this.bindPress(element,state=>this.pedals.set(element.dataset.pedal,state)));
    const aux=document.querySelector('[data-touch-aux]');
    this.bindPress(aux,state=>{this.aux=state;});
    document.querySelector('[data-touch-tilt]').addEventListener('click',event=>{
      this.modifier=!this.modifier;
      event.currentTarget.setAttribute('aria-pressed',String(this.modifier));
    });
  }

  bindPress(element, set) {
    let pointer=null;
    element.addEventListener('pointerdown',event=>{
      if (pointer!==null) return;
      pointer=event.pointerId; element.setPointerCapture(pointer);
      set(true); element.classList.add('held');
    });
    for (const kind of ['pointerup','pointercancel','lostpointercapture']) element.addEventListener(kind,event=>{
      if (event.pointerId!==pointer) return;
      pointer=null; set(false); element.classList.remove('held');
    });
  }

  bindStick(element) {
    const name=element.dataset.stick, thumb=element.querySelector('.stick-knob');
    let active=null, origin, radius;
    const move=event=>{
      const dx=(event.clientX-origin[0])/radius, dy=(event.clientY-origin[1])/radius;
      const length=Math.max(1,Math.hypot(dx,dy));
      this.pads[name]=[dx/length,dy/length];
      thumb.style.translate=`${dx/length*radius}px ${dy/length*radius}px`;
    };
    element.addEventListener('pointerdown',event=>{
      if (active!==null) return;
      active=event.pointerId; element.setPointerCapture(active);
      const rect=element.getBoundingClientRect();
      radius=rect.width*.31;
      origin=[rect.left+rect.width/2,rect.top+rect.height/2];
      move(event);
    });
    element.addEventListener('pointermove',event=>{if(event.pointerId===active)move(event);});
    for (const type of ['pointerup','pointercancel','lostpointercapture']) element.addEventListener(type,event=>{
      if (event.pointerId!==active) return;
      active=null; this.pads[name]=[0,0]; thumb.style.translate='0px 0px';
    });
  }

  clear() {
    this.keys.clear(); this.pads.left=[0,0]; this.pads.right=[0,0]; this.pedals.clear(); this.aux=false;
    document.querySelectorAll('.held').forEach(element=>element.classList.remove('held'));
    document.querySelectorAll('.stick-knob').forEach(element=>{element.style.translate='0px 0px';});
  }

  read(pattern) {
    const gamepads=navigator.getGamepads?.();
    this.gamepad=gamepads ? Array.from(gamepads).find(pad=>pad?.connected&&pad.axes.length>=4):null;
    const pad=this.gamepad, b=pad?.buttons||[], a=pad?.axes||[];
    const pressed=i=>!!b[i]?.pressed;
    if(this.blocked) {
      for(const [i,action] of [[0,'select'],[1,'close'],[9,'close'],[12,'previous'],[13,'next'],[14,'previous'],[15,'next']]) {
        if(pressed(i)&&!this.menuButtons[i]) this.callbacks.menu?.(action);
      }
    } else if (pad) {
      for (const [i,action] of [[1,'view'],[3,'yard'],[8,'recenter'],[9,'escape'],[12,'site'],[13,'help']]) {
        if (pressed(i)&&!this.buttons[i]&&!this.menuButtons[i]) this.callbacks[action]?.();
        this.buttons[i]=pressed(i);
      }
    } else this.buttons=[];
    this.menuButtons=Array.from({length:16},(_,i)=>pressed(i));
    if (this.blocked) return idle();
    const key=(positive,negative)=>Number(this.keys.has(positive))-Number(this.keys.has(negative));
    const axis=(index,touch)=>clamp(deadzone(a[index]||0)+deadzone(touch),-1,1);
    const [lx,ly]=this.pads.left,[rx,ry]=this.pads.right;
    const modified=pressed(2)||this.modifier;
    const curl=axis(2,rx);
    const boom=axis(3,ry);
    const left=key('KeyQ','KeyZ')+(b[6]?.value||0)*(pressed(4)?-1:1)+(pressed(4)&&(b[6]?.value||0)<.07?-1:0)+Number(!!this.pedals.get('left-forward'))-Number(!!this.pedals.get('left-back'));
    const right=key('KeyE','KeyC')+(b[7]?.value||0)*(pressed(5)?-1:1)+(pressed(5)&&(b[7]?.value||0)<.07?-1:0)+Number(!!this.pedals.get('right-forward'))-Number(!!this.pedals.get('right-back'));
    const lv=-axis(1,ly),rv=modified?0:boom;
    return {
      slew:clamp(key('KeyA','KeyD')-axis(0,lx),-1,1),
      stick:clamp(key('KeyW','KeyS')+(pattern==='SAE'?-rv:lv),-1,1),
      boom:clamp(key('ArrowDown','ArrowUp')+(pattern==='SAE'?-lv:rv),-1,1),
      curl:clamp(key('ArrowRight','ArrowLeft')+(modified?0:curl),-1,1),
      left:clamp(left,-1,1),right:clamp(right,-1,1),
      spin:clamp(key('KeyL','KeyJ')+(modified?curl:0),-1,1),
      tilt:clamp(key('KeyI','KeyK')+(modified?-boom:0),-1,1),
      aux:this.keys.has('Space')||pressed(0)||this.aux,
    };
  }
}
