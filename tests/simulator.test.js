import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../vendor/three.module.min.js';
import { BASE_SETUP, BASE_OPTIONS, sites, machines, tools } from '../src/config.js';
import { Heightfield } from '../src/terrain.js';
import { Excavator, STEP } from '../src/machine.js';
import { idle } from '../src/input.js';

const context={fillRect(){},fillText(){}};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>context})};

function world(style='country', seed=27486){
  return {
    field:new Heightfield(style,seed), setup:{site:style,seed}, info:sites[style],
    contact(){return null;}, props:[],
  };
}
function machine(setup={}, site=world(), saved=null) {
  return new Excavator(new Scene(),site,{...BASE_SETUP,...setup},{...BASE_OPTIONS,shadows:false},saved);
}
function run(m, seconds, commands) {
  const input={...idle(),...commands};
  for(let n=0;n<Math.round(seconds/STEP);n++) m.update(STEP,input);
}
function volume(field){return field.serialize().reduce((sum,[,amount])=>sum+amount*.36,0);}

test('seeded worksite and saved deltas reconstruct the same surface',()=>{
  const field=new Heightfield('country',42);
  const same=new Heightfield('country',42), different=new Heightfield('country',43);
  assert.equal(field.height(2.14,9.35),same.height(2.14,9.35));
  assert.notEqual(field.height(2.14,9.35),different.height(2.14,9.35));
  const removed=field.cut(.5,7.23,1.3,1.6,.32,-1,1,.25);
  assert.ok(removed>0&&removed<=1);
  same.restore(field.serialize());
  assert.ok(Math.abs(same.height(.65,7.16)-field.height(.65,7.16))<.001);
  assert.ok(field.dirty.size>0);
});

test('dumping and slope relaxation conserve soil volume',()=>{
  const field=new Heightfield('quarry',434);
  const removed=field.cut(1.2,9,1.4,1.5,.4,-1.2,1.1,.38);
  assert.ok(removed>.15);
  assert.ok(Math.abs(volume(field)+removed)<.004);
  assert.equal(field.deposit(3.1,14,1.8,1.5,.6,removed),removed);
  assert.ok(Math.abs(volume(field))<.005);
});

test('driving uses independent tracks and slew uses an independent upper structure',()=>{
  const m=machine();
  run(m,1.5,{left:1,right:1});
  assert.ok(m.pose.z>1.8);
  assert.ok(Math.abs(m.pose.yaw)<.001);
  run(m,1.25,{left:-1,right:1});
  assert.ok(m.pose.yaw>.75);
  run(m,1.5,{});
  const yaw=m.pose.yaw, before=m.toolPoint().clone();
  run(m,1,{slew:.8});
  assert.ok(m.pose.slew>.3);
  assert.ok(Math.abs(m.pose.yaw-yaw)<.015);
  assert.ok(m.toolPoint().distanceTo(before)>1.4);
});

test('bucket cuts ground, carries material, and creates a spoil pile',()=>{
  const m=machine();
  run(m,1.3,{boom:-1});
  run(m,.39,{curl:-1,stick:-.34});
  assert.ok(m.load>.04,`load ${m.load}, position ${m.toolPoint().toArray()}`);
  const loaded=m.load;
  run(m,1.3,{boom:1});
  run(m,1.6,{slew:.65});
  run(m,1.8,{curl:1,stick:.4});
  assert.ok(m.load<loaded-.025,`initial ${loaded}, remaining ${m.load}`);
  const changes=m.world.field.serialize();
  assert.ok(changes.some(([,delta])=>delta<-.01));
  assert.ok(changes.some(([,delta])=>delta>.01));
});

test('non-cutting attachments stop at the ground',()=>{
  const m=machine({tool:'forks'});
  run(m,2,{boom:-1});
  const p=m.toolPoint();
  assert.ok(p.y>=m.world.field.height(p.x,p.z)-.09);
  assert.equal(m.world.field.modified.size,0);
});

test('independent tiltrotator axes and all machine and tool sizes assemble',()=>{
  for(const machineId of Object.keys(machines)){
    for(const tool of Object.keys(tools)){
      const m=machine({machine:machineId,tool,size:'wide',tilt:true});
      const p=m.toolPoint().clone();
      assert.ok(p.toArray().every(Number.isFinite));
      assert.ok(m.width>0);
      if(tool==='forks'){
        run(m,.5,{spin:1,tilt:.5});
        assert.ok(m.pose.spin>.4);
        assert.ok(m.pose.tilt>.1);
      }
    }
  }
});

test('contact blocks the track hull against a concrete obstacle',()=>{
  const site=world();
  site.contact=(x,y,z,r)=>z+r>=2.55&&Math.abs(x)<4&&y-r<1.6?{kind:'barrier'}:null;
  const m=machine({},site);
  run(m,3,{left:1,right:1});
  assert.ok(m.pose.z<1.4);
  assert.equal(m.contact,'TRAVEL BLOCKED');
});

test('breaker needs auxiliary power to break a rock at the tool tip',()=>{
  const site=world('quarry'), m=machine({tool:'breaker'},site);
  const position=m.toolPoint().clone();
  const rock={kind:'rock',x:position.x,y:position.y,z:position.z,radius:.52,base:.24,integrity:1,group:{visible:true}};
  site.props.push(rock);
  run(m,1,{});
  assert.equal(rock.integrity,1);
  run(m,2,{aux:true});
  assert.equal(rock.broken,true);
  assert.equal(rock.group.visible,false);
  assert.equal(m.broken,1);
});

test('grapple holds and releases a prop through its auxiliary control',()=>{
  const m=machine({tool:'grapple'});
  const socket=m.attachment.group.localToWorld(m.toolPoint().clone().set(0,-m.length*.60,0));
  const object={kind:'rock',x:socket.x,y:socket.y,z:socket.z,radius:.30,base:.26,yaw:0};
  m.world.props.push(object);
  m.world.positionProp=()=>{};
  run(m,.8,{aux:true});
  assert.equal(m.held,object);
  const before=object.y;
  run(m,.5,{boom:1});
  assert.ok(object.y>before+.22);
  run(m,.4,{aux:true});
  assert.equal(m.held,null);
  assert.equal(object.held,false);
});

test('forks mounted under a tiltrotator lift a correctly aligned pallet',()=>{
  const m=machine({tool:'forks'});
  m.pose.c=-(m.pose.a+m.pose.b);
  m.sync();
  const socket=m.attachment.group.localToWorld(m.toolPoint().clone().set(0,-m.length*.57,m.length*.57));
  const object={kind:'pallet',x:socket.x,y:socket.y,z:socket.z,radius:.68,base:.113,yaw:0};
  m.world.props.push(object);
  m.world.positionProp=()=>{};
  run(m,.15,{});
  assert.equal(m.held,object);
  run(m,.5,{boom:1});
  assert.ok(object.y>socket.y+.18);
  run(m,.2,{aux:true});
  assert.equal(m.held,null);
});
