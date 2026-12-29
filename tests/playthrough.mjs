import assert from 'node:assert/strict';
import {browser,output,wait} from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const z=require('../checks/model.cjs'),routes=require('./routes.cjs');
const file=process.argv[2];
const start=+(process.argv[3]||1),end=+(process.argv[4]||20);
const b=await browser(file,1366,860);
const {js,press,insert,click,action:go,screenshot}=b;
const details=[],memory=[];
const dialogText=()=>js('document.querySelector("dialog").innerText');
const saved=()=>js('JSON.parse(localStorage.getItem("tide.oncall.v3"))');
async function current(){const store=await saved();return store.games.find(s=>s.id===store.current)}
async function select(id,value){
  await js(`(()=>{const s=document.getElementById(${JSON.stringify(id)});s.value=${JSON.stringify(value)};if(s.value!==${JSON.stringify(value)})throw Error("选项无效");s.dispatchEvent(new Event("change",{bubbles:true}))})()`);
}
async function markKey(k){
  const panel=z.panelOf(k);
  await go('tab:'+panel);
  if(k==='log'||k==='routine'||k==='trace'){
    if((await current()).id===18)await select('scope',k==='routine'?'a':'c');
    if(k==='log')await select('level','WARN');
    if(k==='routine')await select('level','INFO');
    const key=k==='routine'?'routine:0:a:1:5':k+':0:';
    await click('#data-pane [data-act^="pin:'+key+'"]');
    if((await current()).id===18)await select('scope','all');
  }else await click('[data-fact="'+k+'"] .pin');
  assert.ok((await current()).pins.some(p=>p.k===k),'未能标记 '+k);
}
async function operate(key,undo=false){
  await go('actions');
  await go('action:'+key);
  const text=await dialogText();
  assert.ok(text.includes('预计副作用')&&text.includes('模拟时间'));
  await go('run:'+key+':'+Number(undo));
  const g=await current();
  assert.equal(g.ops.at(-1).key,key);
  assert.equal(g.ops.at(-1).undo,undo);
}
async function snapshotMemory(id){
  await b.call('HeapProfiler.collectGarbage');
  const data=await b.call('Memory.getDOMCounters');
  const {usedSize}=await b.call('Runtime.getHeapUsage');
  memory.push({id,...data,usedSize});
}
async function open(id){
  await go('gallery');
  assert.equal(await js('document.querySelectorAll(".case-card").length'),20);
  if(id===1)await screenshot('gallery');
  await go('open:'+id);
  assert.match(await js('document.querySelector(".eyebrow").innerText'),new RegExp('INC-'+String(id).padStart(2,'0')));
  assert.equal((await current()).id,id);
}
async function play(id){
  const c=z.byId(id);
  await open(id);
  if(id===1)await snapshotMemory(0);
  if([1,6,11,18,20].includes(id)){
    await go('restore');
    await go('confirm');
    assert.equal((await current()).confirmed,null);
    await go('finish');
    assert.equal((await current()).closed,null);
    await go('close');
  }
  for(const k of routes[id-1])await markKey(k);
  await go('guess');
  for(const i of c.answers)await go('choose:'+i);
  await go('close');
  if(id===6){
    await operate('trap');
    await go('advance:1');
    await operate('trap',true);
  }
  if(id===20){
    await operate('fix');
    assert.equal((await current()).ops.at(-1).blocked,true);
  }
  if(id===11||id===4){
    await b.call('Page.reload');
    await b.until('document.readyState==="complete"&&!!document.querySelector(".tabs")');
    assert.equal((await current()).pins.length,4);
    assert.equal(await js('document.querySelectorAll("aside .pinned-item").length'),4);
  }
  await operate('hold');
  if(id===20){
    await operate('alt');
    await go('restore');
    await go('confirm');
    assert.equal((await current()).confirmed,null);
    await go('close');
    await operate('fix');
  }else await operate(id%3===0?'alt':'fix');
  await operate('hold',true);
  await go('restore');await go('confirm');
  assert.equal((await current()).confirmed,null);
  let steps=0;
  while(!await js('!!document.querySelector("dialog .condition:last-child.met")')){
    if(++steps>14)throw Error('恢复超时 '+await dialogText());
    await go('watch');
  }
  await go('confirm');
  assert.notEqual((await current()).confirmed,null);
  await click('#note');
  await insert('对照故障期间各组业务数据，恢复正常受理后观察完整稳定窗口。');
  if(id===1)await screenshot('recovery');
  await go('finish');
  let state=await current();
  const review=await dialogText();
  assert.match(review,/交班成功/);
  assert.equal(state.closed,'submit');
  assert.ok(z.grade(state).win);
  const score=Number(await js('document.querySelector(".score").firstChild.textContent'));
  assert.equal(score,z.grade(state).score);
  assert.equal((await saved()).records[0].id,id);
  assert.deepEqual(b.errors,[]);
  if(id===20)await screenshot('finale');
  details.push({id,score,ticks:state.t,steps,ops:state.ops.length,locations:state.pins.map(p=>z.panelOf(p.k))});
  await go('close');
  assert.ok(await js('!document.querySelector("dialog").open'));
  await go('review');assert.match(await dialogText(),/交班成功/);
  await go('close');
  await go('home');
  if(id%4===0||id===end)await snapshotMemory(id);
  console.log('PASS',id,score,state.t);
}
try{
  for(let id=start;id<=end;id++)await play(id);
  await go('records');
  assert.match(await dialogText(),new RegExp(details.length+' 次通过'));
  await go('archive:0');assert.match(await dialogText(),/交班成功/);
  await go('records');await go('close');
  const external=b.network.filter(url=>!url.startsWith('file:')&&!url.startsWith('data:'));
  assert.deepEqual(external,[]);
  assert.deepEqual(b.errors,[]);
  if(start===1&&end===20){
    assert.ok(memory.at(-1).documents<=memory[0].documents+1);
    assert.ok(memory.at(-1).jsEventListeners<=memory[0].jsEventListeners+5);
    assert.ok(memory.at(-1).nodes<=memory[0].nodes+300);
  }
  const result={version:b.version,details,memory,external:external.length,errors:b.errors.length};
  fs.writeFileSync(path.join(output,'browser-play.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(memory));
}catch(e){
  await screenshot('play-error');
  console.error('页内异常',b.errors,'本局',await current(),'弹窗',(await dialogText()).slice(0,500));
  throw e;
}finally{await b.close()}
