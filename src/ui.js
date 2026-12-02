import { sites,machines,tools,toolSizes,clamp } from './config.js';

const icons={
  steering:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M4.6 9h14.8M12 14v6"/>',
  garage:'<path d="M3 20V8l9-5 9 5v12M6 20v-8h12v8M6 16h12"/>',
  map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
  gamepad:'<path d="M7.4 7h9.2c2.4 0 3.5 2 4.1 4.6l.8 3.4c.5 2.4-1.6 3.6-3.1 2.2l-2.6-2.4H8.2l-2.6 2.4c-1.5 1.4-3.6.2-3.1-2.2l.8-3.4C3.9 9 5 7 7.4 7Z"/><path d="M6 11h4m-2-2v4m8-1h.01m2-2h.01"/>',
  sound:'<path d="M11 5 6 9H3v6h3l5 4zm4 4c1.6 1.6 1.6 4.4 0 6m2.8-8.8c3.2 3.2 3.2 8.4 0 11.6"/>',
  mute:'<path d="M11 5 6 9H3v6h3l5 4zm5 5 5 5m0-5-5 5"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .2.4 1.1 1-1.4 2.4-1.5-.3-.5.2a8 8 0 0 1-1.6.9l-.2.5L15 22h-3l-.5-1.7-.5-.2a8 8 0 0 1-1.7-.7l-.5.1-1.4.7-2-2 1-1.4v-.5l-.8-1.5-.5-.2-1.8-.2V11l1.8-.4.4-.4.6-1.4v-.6L5 6.7l2-2 1.6.7.5-.1 1.6-.7.3-.5L11.3 2h3l.6 1.8.4.4 1.6.7.5-.1 1.4-.6 2 2-1 1.4v.5l.8 1.6.4.2 1 .3v3l-1.4.4-.3.4z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4.2 4.2l2.2 2.2m11.2 11.2 2.2 2.2m0-15.6-2.2 2.2M6.4 17.6l-2.2 2.2"/>',
  activity:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  camera:'<path d="M4 6h4l2-2h4l2 2h4v13H4z"/><circle cx="12" cy="12.5" r="3.3"/>',
  target:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  bucket:'<path d="M9 3h7v4h-5l-3 3-3 5 2 4h9l5-3-2 5H7l-4-4 3-7 3-4zM8 19v2m4-2v2"/>',
  grade:'<path d="M3 9h4l3-4h5l2 4h4l-3 10H6zm2 6h14"/>',
  hammer:'<path d="M8 4h8v9l-2 2h-4l-2-2zm3 11v4l1 3 1-3v-4M7 7H4m13 0h3M7 10H5m12 0h2"/>',
  forks:'<path d="M6 4v13h11l3-2H8V4zM13 5v7h7l1-2h-6V5z"/>',
  grip:'<path d="M8 4h8v3l-3 3v5l-2 2v-7L8 7Zm-2 5-3 4v4l6 4 2-2m7-10 3 4v4l-6 4-2-2"/>',
  drill:'<path d="M8 3h8v4H8zm4 4v14m-5-9 10-3m-10 7 10-3m-9 7 8-3"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  check:'<path d="m4 12 5 5 11-11"/>',
  mouse:'<rect x="7" y="2" width="10" height="20" rx="5"/><path d="M12 6v4"/>',
  mountain:'<path d="m2 19 6-10 3 4 3-8 8 14zM12 10l2 2 2-2"/>',
  building:'<path d="M3 21h18M5 21V8h5v13m0 0V3h8v18m-5-14h2m-2 4h2m-2 4h2m-2 4h2"/>',
  layers:'<path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5M3 16l9 5 9-5"/>',
  waves:'<path d="M2 8c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 13c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 18c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/>',
  random:'<path d="m15 4 5 4-5 4m5-4h-4c-4 0-5 8-9 8H4m11-4 5 4-5 4m5-4h-4a5 5 0 0 1-3-2M4 8h3c1.5 0 2.5 1 3 2"/>',
};
const $=id=>document.getElementById(id);
export function paintIcons(root=document) {
  for (const node of root.querySelectorAll('i[data-icon]')) {
    if (node.dataset.painted===node.dataset.icon) continue;
    node.dataset.painted=node.dataset.icon;
    node.setAttribute('aria-hidden','true');
    node.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[node.dataset.icon]||icons.bucket}</svg>`;
  }
}
const meter=(id,ratio)=>$(id).style.setProperty('--value',`${Math.round(clamp(ratio,0,1)*100)}%`);
const icon=name=>`<i data-icon="${name}"></i>`;
const states={ READY:'Hydraulics ready', 'CONTACT LIMIT':'Contact limit reached', 'TRAVEL BLOCKED':'Track travel blocked', 'CUTTING SOIL':'Cutting soil', 'DUMPING SPOIL':'Dumping spoil', 'BREAKING ROCK':'Breaking rock', BORING:'Boring soil', COMPACTING:'Compacting fill', 'CARRYING LOAD':'Carrying load' };
const lightLabel={ morning:'Morning',afternoon:'Afternoon',overcast:'Overcast',dusk:'Dusk' };
const sizeLabel={ narrow:'Narrow',standard:'Standard',wide:'Wide' };
const option=(value,label,current)=>`<option value="${value}" ${value===current?'selected':''}>${label}</option>`;
const marker=selected=>selected?' chosen':'';
const pressed=selected=>`aria-pressed="${selected}"`;
const silhouette=(color,id)=>{
  const proportions={g06:[.70,65],g14:[.84,59],g22:[.98,53],g38:[1.08,49]};
  const [scale,origin]=proportions[id];
  return `<svg class="machine-silhouette" viewBox="0 0 160 60" aria-hidden="true"><g transform="translate(${origin} 55) scale(${scale})"><path d="M-19-11h48q6 0 6 6t-6 6h-48q-7 0-7-6t7-6Z" fill="#141710" stroke="#7d7763"/><path d="M-17-7h44v4h-44z" fill="#474a3c"/><path d="M-20-13v-12l5-5h14l4-16h21l5 18v15z" fill="#${color.toString(16)}"/><path d="M3-29l4-13h14l4 14v9H4z" fill="#6c7d79" stroke="#242820" stroke-width="2"/><path d="m27-26 16-21 20-5 4 6L53-39 38-20l-8 1z" fill="#${color.toString(16)}" stroke="#5d5036"/><path d="m62-49 5-1 13 32-6 2z" fill="#${color.toString(16)}"/><path d="m75-18 7-2 5 4 10-1-3 9-14 3-7-7z" fill="#6a6655"/><path d="m40-31 13-13 12-4 12 29" stroke="#969485" fill="none" stroke-width="1.3"/><circle cx="65" cy="-47" r="2" fill="#2c3029"/></g></svg>`;
};

export class UI {
  constructor(game) {
    this.game=game;
    this.mode='operate';
    this.layer=$('modal-layer'); this.content=$('modal-content'); this.modal=$('modal');
    this.noticeTimer=0;
    paintIcons();
    document.querySelectorAll('[data-open]').forEach(button=>button.addEventListener('click',()=>this.open(button.dataset.open)));
    $('close-modal').addEventListener('click',()=>this.close());
    this.layer.addEventListener('click',event=>{ if(event.target===this.layer) this.close(); });
    this.layer.addEventListener('keydown',event=>{
      if(event.key!=='Tab') return;
      const controls=[...this.modal.querySelectorAll('button:not(:disabled),input,select')];
      const first=controls[0],last=controls.at(-1), active=document.activeElement;
      if(event.shiftKey && (active===first||active===this.modal)) { event.preventDefault(); last.focus(); }
      else if(!event.shiftKey && (active===last||active===this.modal)) { event.preventDefault(); first.focus(); }
    });
    $('sound').addEventListener('click',()=>game.changeSettings({sound:!game.options.sound}));
    $('view-toggle').addEventListener('click',()=>game.changeView());
    $('recenter').addEventListener('click',()=>game.recenter(true));
    this.content.addEventListener('click',event=>this.menuClick(event));
    this.content.addEventListener('change',event=>{
      const el=event.target;
      if (el.name==='seed') this.draft.seed=clamp(Math.round(Number(el.value)||0),0,999999999);
      if (el.name==='tilt') { this.draft.tilt=el.checked; this.updateFit(); }
      if (el.dataset.setting) game.changeSettings({[el.dataset.setting]:el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value});
    });
  }

  updateSetup() {
    const {setup,machine,options}=this.game, site=sites[setup.site];
    $('region').textContent=site.region; $('site-name').textContent=site.name; $('soil-type').textContent=site.soil;
    $('seed-display').textContent=setup.seed;
    $('machine-name').textContent=machine.spec.name; $('machine-mass').textContent=machine.spec.mass.toFixed(1)+' t';
    $('tool-name').textContent=machine.tool.name;
    $('current-tool-icon').dataset.icon=machine.tool.icon;
    $('load-hud').hidden=machine.tool.kind!=='bucket';
    $('aux-hud').hidden=machine.tool.kind==='bucket';
    $('aux-label').textContent=setup.tool==='forks'?'FORK CARRIAGE':'AUXILIARY';
    this.updateOptions(options);
    paintIcons();
  }

  updateOptions(options) {
    $('light-label').textContent=lightLabel[options.light];
    $('sound').querySelector('i').dataset.icon=options.sound?'sound':'mute';
    $('sound').setAttribute('aria-label',options.sound?'Mute engine audio':'Unmute engine audio');
    document.documentElement.classList.toggle('force-touch',options.touch);
    paintIcons($('sound'));
  }

  updateView(mode) {
    $('view-label').textContent=mode==='cab'?'CAB VIEW':'EXTERIOR VIEW';
    $('stage').dataset.camera=mode;
  }

  refresh(fps,input) {
    const {machine,mode}=this.game;
    const t=machine.toolPoint(), field=machine.world.field;
    $('rpm').textContent=Math.round(1100+machine.engine*1020).toLocaleString('en-US');
    meter('rpm-meter',.28+machine.engine*.68);
    $('pressure').textContent=Math.round(38+machine.pressure*283);
    const clearance=t.y-field.height(t.x,t.z);
    $('clearance').textContent=(Math.abs(clearance)<.05?0:clearance).toFixed(1);
    $('engine-state').textContent=this.mode==='operate'?'RUNNING':'PAUSED';
    const contact=$('contact-status'); contact.textContent=states[machine.contact]??machine.contact;
    contact.classList.toggle('active',machine.contact!=='READY');
    const fill=machine.capacity?machine.load/machine.capacity:0;
    $('bucket-load').textContent=Math.round(fill*100)+'%';
    meter('load-meter',fill);
    $('aux-state').textContent=machine.held?'LOADED':machine.auxActive?'ACTIVE':'READY';
    meter('aux-meter',machine.held||machine.auxActive?1:0);
    $('fps').textContent=fps>0?Math.round(fps):'–';
    const pad=$('pad-indicator');
    pad.classList.toggle('connected',!!input.gamepad);
    pad.querySelector('span').textContent=input.gamepad?'Controller':this.game.mobile?'Touch':'Keyboard';
    const yaw=machine.pose.yaw+machine.pose.slew;
    const bearing=(Math.round(-yaw*180/Math.PI)%360+360)%360;
    const cardinal=['N','NE','E','SE','S','SW','W','NW'][Math.round(bearing/45)%8];
    $('bearing').textContent=cardinal+' · '+String(bearing).padStart(3,'0')+'°';
    this.updateView(mode);
  }

  showNotice(text) {
    const el=$('notice');
    el.textContent=text; el.classList.add('on');
    clearTimeout(this.noticeTimer); this.noticeTimer=setTimeout(()=>el.classList.remove('on'),2200);
  }

  setNav(mode) {
    document.querySelectorAll('.tabs button').forEach(button=>{
      const selected=button.dataset.open===mode||(mode!=='site'&&mode!=='yard'&&button.dataset.open==='operate');
      button.classList.toggle('selected',selected);
      if(selected) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
  }

  open(mode) {
    if (!this.game.machine) return;
    if (mode==='operate') { this.close(); return; }
    if (this.mode==='operate') this.previous=document.activeElement;
    if (this.mode===mode && (mode==='yard'||mode==='site')) { this.close(); return; }
    this.mode=mode; this.draft={...this.game.setup}; this.game.input.blocked=true; this.game.input.clear();
    this.setNav(mode);
    this.layer.hidden=false;
    const label={ yard:['FLEET & ATTACHMENTS','Machine Yard'],site:['WORKSITE SELECT','Choose a site'],help:['OPERATOR’S MANUAL','Controls'],settings:['SIMULATOR','Settings'] }[mode];
    $('modal-kicker').textContent=label[0]; $('modal-title').textContent=label[1];
    this.render(); this.modal.focus({preventScroll:true});
  }

  close() {
    this.mode='operate'; this.layer.hidden=true; this.setNav('operate');
    if(this.game.input) { this.game.input.blocked=false; this.game.input.clear(); }
    this.previous?.focus?.({preventScroll:true});
    this.previous=null;
  }

  render() {
    const draft=this.draft;
    if (this.mode==='yard') {
      this.content.innerHTML=`
        <fieldset class="option-group"><legend>MACHINE</legend><div class="choice-grid machine-grid">
        ${Object.entries(machines).map(([id,m])=>`<button class="choice${marker(id===draft.machine)}" data-machine="${id}" ${pressed(id===draft.machine)}>${silhouette(m.color,id)}<strong>${m.name}</strong><small>${m.mass.toFixed(1)} t · ${m.power} kW</small></button>`).join('')}
        </div></fieldset><fieldset class="option-group"><legend>ATTACHMENT</legend><div class="choice-grid tool-grid">
        ${Object.entries(tools).map(([id,tool])=>`<button class="choice${marker(id===draft.tool)}" data-tool="${id}" ${pressed(id===draft.tool)} title="${tool.description}">${icon(tool.icon)}<strong>${tool.name}</strong></button>`).join('')}
        </div></fieldset>
        <div class="detail-strip"><span id="fit-description"></span><b id="fit-dimensions"></b></div>
        <div class="fit-row"><fieldset class="option-group"><legend>ATTACHMENT SIZE</legend><div class="segmented">${Object.entries(sizeLabel).map(([id,label])=>`<button class="${marker(id===draft.size)}" data-size="${id}" ${pressed(id===draft.size)}>${label}</button>`).join('')}</div></fieldset>
        <fieldset class="option-group"><legend>COUPLER</legend><label class="checkrow"><input type="checkbox" name="tilt" ${draft.tilt?'checked':''}> Equip ±45° tiltrotator</label></fieldset></div>
        <div class="panel-actions"><span class="seed-label">Setup applies to the current worksite.</span><button class="primary" data-action="equip">Equip and return to cab</button></div>`;
      this.updateFit();
    }
    if (this.mode==='site') {
      this.content.innerHTML=`
        <fieldset class="option-group"><legend>WORKSITE TYPE</legend><div class="choice-grid site-grid">
        ${Object.entries(sites).map(([id,site])=>`<button class="choice site-choice${marker(id===draft.site)}" data-site="${id}" ${pressed(id===draft.site)}><span class="site-art art-${id}"><img src="./assets/${id}.webp" alt="">${icon(site.icon)}</span><span class="site-copy"><strong>${site.name}</strong><small>${site.label}</small></span></button>`).join('')}
        </div></fieldset>
        <div class="detail-strip"><span id="site-description">${sites[draft.site].description}</span><b>192 × 192 m</b></div>
        <div class="panel-actions"><label class="seed-label">Terrain seed <input name="seed" id="seed-input" type="number" min="0" max="999999999" step="1" value="${draft.seed}"></label>
        <button class="secondary" data-action="seed">${icon('random')} Randomize</button><button class="primary" data-action="load">Enter worksite</button></div>`;
    }
    if (this.mode==='settings') {
      const o=this.game.options;
      const setting=(name,label,help,items)=>`<label class="setting"><span><strong>${label}</strong><small>${help}</small></span><select data-setting="${name}">${items.map(([value,copy])=>option(value,copy,o[name])).join('')}</select></label>`;
      const check=(name,label,help)=>`<label class="setting"><span><strong>${label}</strong><small>${help}</small></span><input type="checkbox" data-setting="${name}" ${o[name]?'checked':''}></label>`;
      const m=this.game.machine;
      this.content.innerHTML=`
        <div class="settings-grid">
        ${setting('quality','Render quality','Resolution, shadows and ground detail',[['auto','Auto'],['low','Low'],['high','High']])}
        ${setting('pattern','Lever pattern','Gamepad and touch mapping',[['ISO','ISO'],['SAE','SAE']])}
        ${setting('light','Site lighting','Set the time or weather',[['morning','Morning'],['afternoon','Afternoon'],['overcast','Overcast'],['dusk','Dusk']])}
        ${check('follow','Tool-follow camera','Cab view follows attachment height')}
        ${check('sound','Engine and hydraulic audio','Synthesized operation sounds')}
        ${check('touch','Show touch controls','Display joysticks on desktop')}
        <label class="setting"><span><strong>Look sensitivity</strong><small>Mouse and touch camera</small></span><input type="range" data-setting="sensitivity" min=".35" max="2" step=".05" value="${o.sensitivity}"></label>
        </div>
        <div class="detail-strip"><span>Site statistics</span><b>${m.total.toFixed(2)} m³ moved · ${m.shift.toFixed(0)} m driven · ${m.broken} rocks broken</b></div>
        <div class="panel-actions"><button class="secondary" data-action="recover">Recover excavator</button><button class="secondary" data-action="help">Control guide</button><button class="primary" data-action="close">Return to worksite</button></div>`;
    }
    if (this.mode==='help') this.content.innerHTML=this.helpMarkup();
    paintIcons(this.content);
  }

  updateFit(){
    const t=tools[this.draft.tool], m=machines[this.draft.machine], s=toolSizes[this.draft.size];
    $('fit-description').textContent=t.description;
    $('fit-dimensions').textContent=`${(t.width*m.scale*s).toFixed(2)} m wide${t.capacity?` · ${(m.capacity*t.capacity*s).toFixed(2)} m³`:''}${this.draft.tilt?' · Tiltrotator':''}`;
  }

  select(key,target){
    this.draft[key]=target.dataset[key];
    this.content.querySelectorAll(`[data-${key}]`).forEach(button=>{
      const is=button===target;
      button.classList.toggle('chosen',is);button.setAttribute('aria-pressed',String(is));
    });
    if (key==='site') $('site-description').textContent=sites[this.draft.site].description;
    else this.updateFit();
  }

  padNavigate(action) {
    if(this.mode==='operate') return;
    if(action==='close') { this.close(); return; }
    const items=[...this.modal.querySelectorAll('button:not(:disabled),input[type=checkbox],select')];
    const current=items.indexOf(document.activeElement);
    if(action==='select') {
      if(current<0) items[0]?.focus();
      else if(items[current].matches('select')) {
        const select=items[current];
        select.selectedIndex=(select.selectedIndex+1)%select.options.length;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
      else items[current].click();
      return;
    }
    const next=current<0?(action==='previous'?items.length-1:0):(current+(action==='next'?1:-1)+items.length)%items.length;
    items[next]?.focus();
  }

  menuClick(event) {
    const button=event.target.closest('button');
    if(!button) return;
    for(const key of ['machine','tool','size','site']) if(button.dataset[key]) { this.select(key,button); return; }
    const action=button.dataset.action, game=this.game;
    if (action==='seed') {
      this.draft.seed=crypto.getRandomValues(new Uint32Array(1))[0]%1000000000;
      $('seed-input').value=this.draft.seed;
    }
    if (action==='load'||action==='equip') {
      if (action==='load') this.draft.seed=clamp(Math.round(Number($('seed-input').value)||0),0,999999999);
      this.close(); game.applySetup(this.draft,action);
    }
    if (action==='recover') { this.close(); game.recover(); }
    if (action==='close') this.close();
    if (action==='help') this.open('help');
  }

  helpMarkup() {
    const rows=list=>list.map(([action,key])=>`<dt>${action}</dt><dd>${key}</dd>`).join('');
    const sae=this.game.options.pattern==='SAE';
    return `
    <div class="control-grid">
      <section class="control-set"><h3>Keyboard &amp; mouse</h3><dl class="mapping">${rows([
        ['Slew left / right','A / D'],
        ['Stick out / in','W / S'],
        ['Boom down / up','↑ / ↓'],
        ['Bucket curl / open','← / →'],
        ['Left track forward / reverse','Q / Z'],
        ['Right track forward / reverse','E / C'],
        ['Tiltrotator rotate / tilt','J / L and I / K'],
        ['Auxiliary hydraulics','Space'],
        ['Look / recenter','Drag / Home'],
        ['Switch view','V'],
        ['Site / yard / controls','M / G / H'],
      ])}</dl></section>
      <section class="control-set"><h3>Xbox controller · ${this.game.options.pattern}</h3><dl class="mapping">${rows([
        ['Slew','Left stick horizontal'],
        ['Stick out / in',`${sae?'Right':'Left'} stick vertical`],
        ['Boom down / up',`${sae?'Left':'Right'} stick vertical`],
        ['Bucket curl / open','Right stick horizontal'],
        ['Left / right track forward','LT / RT pressure'],
        ['Left / right track reverse','LB / RB, or with triggers'],
        ['Tiltrotator rotate / tilt','Hold X + right stick'],
        ['Auxiliary hydraulics','A'],
        ['Switch view / recenter','B / View'],
        ['Machine Yard / Site Select','Y / D-pad up'],
        ['Menu navigation','D-pad, A to select, B to exit'],
      ])}</dl></section>
    </div>
    <div class="field-notes"><p><b>First cut.</b> Reach out with the stick, lower the bucket teeth to the ground, then curl in and draw the stick toward the cab. Raise the boom, swing and open the bucket over a clear spot.</p><p><b>Special attachments.</b> Hold auxiliary power for the breaker, auger and plate. Tap it to toggle the grapple jaws. Slide forks into a pallet from the end, raise the boom and use auxiliary power to release.</p><p><b>Touch.</b> Use the twin levers and separate tracks. Press TILT to put rotate and tilt on the right lever. Drag the glass to look around.</p></div>`;
  }
}
