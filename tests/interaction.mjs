import {browser,output,wait} from './browser.mjs';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const done=[],results=[];
async function suite(group){
const b=await browser(process.argv[2],1280,800);
const t0=Date.now();
await b.js(`window.__clicks=[];new PerformanceObserver(list=>{for(let event of list.getEntries())if(event.name==="click")window.__clicks.push(Math.round(event.processingEnd-event.processingStart))}).observe({type:'event',durationThreshold:16})`);
const {press,click,insert,js,action:go,until,call,screenshot,size}=b;
let prevTime=Date.now();
const ok=task=>{done.push(task);console.log('通过 · '+task,Date.now()-prevTime+'ms');prevTime=Date.now()};
const active=()=>js('document.activeElement.id');
const cmd=()=>press('k','KeyK',75,4);
const enter=()=>press('Enter','Enter',13);
const escape=()=>press('Escape','Escape',27);
const right=()=>press('ArrowRight','ArrowRight',39);
const dlg=()=>js('document.querySelector("dialog").innerText');
const panel=()=>js('document.querySelector(".tabs .active").dataset.act.slice(4)');
const text=selector=>js('document.querySelector('+JSON.stringify(selector)+').innerText');
const state=()=>js('JSON.parse(localStorage.getItem("tide.oncall.v3"))');
const g=async()=>{const db=await state();return db.games.find(s=>s.id===db.current)};
async function select(id,value){
  await js(`(()=>{const s=document.getElementById(${JSON.stringify(id)});s.value=${JSON.stringify(value)};if(s.value!==${JSON.stringify(value)})throw Error("选项无效 "+s.id);s.dispatchEvent(new Event("change",{bubbles:true}))})()`);
}
async function reload(){
  await call('Page.reload');await wait(150);
  await until('document.readyState==="complete"&&!!document.querySelector(".layout")');
}
async function importFile(file){
  const {root}=await call('DOM.getDocument');
  const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector:'#importer'});
  await call('DOM.setFileInputFiles',{files:[file],nodeId});await wait(100);
}
try{
  if(group==='query'){
  const intro=await text('.subject');
  assert.match(intro,/告警中/);
  assert.match(intro,/潮汐票务/);
  assert.equal(await js('document.querySelector("#chart").getAttribute("aria-valuemax")'),'19');
  await click('[data-fact=traffic] .pin');
  assert.equal((await g()).pins[0].k,'traffic');
  await go('help');assert.match(await dlg(),/两分钟/);await escape();
  await go('daily');assert.match(await dlg(),/总量/);await go('close');
  ok('首次启动直接告警、首击证据、说明和日报');
  await cmd();assert.equal(await active(),'command');
  await insert('poo');await press('Tab','Tab',9);
  assert.equal(await js('document.querySelector("#command").value'),'pool');await enter();
  assert.equal(await panel(),'jvm');
  await cmd();await press('ArrowUp','ArrowUp',38);
  assert.equal(await js('document.querySelector("#command").value'),'pool');
  await escape();await cmd();await insert('history');await enter();assert.match(await dlg(),/pool/);await go('history:0');
  await cmd();await insert('logs value;extra');await enter();
  assert.match(await dlg(),/无效指令/);await escape();
  await cmd();await insert('logs error');await enter();
  assert.equal(await panel(),'logs');
  assert.ok(await js('[...document.querySelectorAll(".log .pill")].every(el=>el.textContent==="ERROR")'));
  ok('键盘命令、Tab 补全、方向键历史、无效输入拒绝、日志级别');
  await select('scope','b');await select('span','4');
  assert.equal(await js('document.querySelectorAll(".log").length'),4);
  assert.ok(await js('[...document.querySelectorAll(".log-meta")].every(el=>el.innerText.includes("booking-b"))'));
  await select('service','edge');
  const rid=await text('.log .request-link');
  await click('#word');await insert(rid);
  assert.equal(await js('document.querySelectorAll(".log").length'),1);
  await click('.request-link');
  assert.equal(await panel(),'traces');assert.match(await text('.trace-info'),/booking-b/);
  assert.equal(await js('document.querySelector("#tracePicker").value'),rid);
  await click('.span-row:has(.critical) .span-select');
  assert.equal(await panel(),'logs');
  assert.equal(await js('document.querySelector(".highlight").dataset.rid'),rid);
  await click('.log.highlight .pin');
  await go('resetFilters');await select('span','20');await select('period','pre');
  assert.equal(await js('document.querySelectorAll(".log .error").length'),0);
  await go('resetFilters');await click('#word');await insert('zzzzzzzzoutofscope');
  assert.match(await text('#results'),/没有匹配/);
  await go('resetFilters');
  await cmd();await insert('trace '+rid);await enter();
  assert.equal(await js('document.querySelector("#tracePicker").value'),rid);
  await go('log:'+rid);await go('resetFilters');
  ok('实例、时间、服务、请求 ID 和关键词联动，日志与慢段双向回查');
  }
  if(group==='time'){
  await go('home');await select('scope','all');
  await js('document.getElementById("chart").focus()');
  await press('ArrowLeft','ArrowLeft',37);await press('ArrowLeft','ArrowLeft',37);
  assert.match(await text('#tooltip'),/失败率/);
  await enter();assert.match(await text('.history-bar'),/处置已锁定/);
  await go('actions');assert.match(await dlg(),/正在回看/);await go('live');
  await go('time');await go('jump:-9');
  assert.ok(!(await text('[data-fact=release]')).includes('全量发布'));
  await go('live');
  await go('compare');assert.match(await dlg(),/故障前/);await go('close');
  await select('series','p99');assert.match(await js('document.querySelector("#chart").getAttribute("aria-label")'),/P99/);
  await go('more');await select('speed','4');await go('close');
  await js('document.activeElement.blur()');await press(' ','Space',32);
  await until('document.querySelector(".clockline strong").textContent==="11:45"',3800);
  await press(' ','Space',32);assert.equal((await g()).t,1);
  await right();assert.equal((await g()).t,2);
  await go('advance:2');assert.equal((await g()).t,4);
  ok('图表键盘检查、历史只读、同组对照、四倍速、暂停与快进');
  await go('hint');await go('getHint');await go('close');
  await go('hint');assert.equal((await g()).hints,1);await go('getHint');await go('getHint');await go('close');
  assert.equal((await g()).hints,3);
  await go('mode');await go('switchMode:exam');await go('restartNow:exam:1932');
  assert.equal((await g()).mode,'exam');assert.equal((await g()).pins.length,0);
  assert.equal(await js('document.querySelectorAll("[data-act=hint]").length'),0);
  await go('mode');await go('switchMode:free');assert.equal((await g()).mode,'free');
  await go('more');await go('variant');assert.notEqual((await g()).seed,1932);
  ok('三级提示、无提示考核、自由模式、重开与更换种子');
  }
  if(group==='failure'){
  await go('actions');await go('action:stop');await go('run:stop:0');
  assert.match(await text('.metrics'),/100/);
  await go('metric:p95');await select('span','4');await go('advance:2');await go('advance:1');
  assert.match(await text('#chart'),/空缺/);
  await go('tab:traces');assert.match(await text('#results'),/没有匹配/);
  await go('restore');await go('confirm');assert.equal((await g()).confirmed,null);await go('close');
  }
  if(group==='failure'){
  await go('actions');await go('action:stop');await go('run:stop:1');
  assert.ok((await g()).ops.at(-1).undo);
  await go('restore');await click('#note');
  const note='测试票据 <b>按纯文本保存</b> & 本地演练';
  await call('Input.imeSetComposition',{text:'交班',selectionStart:2,selectionEnd:2});
  await insert(note);
  assert.ok((await g()).note.includes('本地演练'));await go('close');
  const saved=await g();await reload();assert.deepEqual(await g(),saved);
  await go('restore');assert.equal(await js('document.querySelector("#note").value'),saved.note);await go('close');
  await go('quit');await go('giveup');assert.match(await dlg(),/提前交班/);
  assert.equal(await js('document.querySelector(".user-note").children.length'),0);
  assert.ok((await text('.user-note')).includes('<b>'));
  assert.ok(Number(await js('document.querySelector(".score").firstChild.textContent'))<=69);
  ok('完全关闭入口、空窗、不可确认、撤回、中文组合输入、原样文本、刷新与提前交班');
  }
  if(group==='storage'){
  await go('restore');await click('#note');await insert('按纯文本保存');await go('close');
  await go('quit');await go('giveup');await go('close');await go('records');assert.match(await dlg(),/计算与调度/);
  await go('drill:1');assert.equal((await g()).closed,null);
  await go('gallery');await go('filter:weak');assert.equal(await js('document.querySelectorAll(".case-card").length'),1);
  await go('filter:all');await go('open:18');assert.equal((await g()).id,18);
  await select('scope','a');const A=parseFloat(await text('.metric-value'));
  await select('scope','c');const C=parseFloat(await text('.metric-value'));assert.ok(C>A+20);
  await go('tab:logs');await select('level','WARN');assert.match(await text('.log'),/age_band/);
  await click('.log .pin');await go('tab:pods');await click('[data-fact=version] .pin');
  await go('pins');await go('inspect:0');assert.equal(await panel(),'logs');
  await go('gallery');await go('open:1');await go('gallery');await go('open:18');
  assert.equal((await g()).pins.length,2);
  ok('错题练习、主题重练、灰度组、证据回看与跨关存档');
  const downloadDir=path.join(b.profile,'exports');fs.mkdirSync(downloadDir);
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir},null);
  await go('storage');await go('export');
  const target=path.join(downloadDir,'值班现场-本地记录.json');
  for(let i=0;i<60&&!fs.existsSync(target);i++)await wait(50);
  assert.ok(fs.existsSync(target),'导出文件不存在');
  const exported=JSON.parse(fs.readFileSync(target,'utf8'));assert.deepEqual(exported,await state());
  await go('csv');
  const csv=path.join(downloadDir,'值班现场-成绩.csv');
  for(let i=0;i<60&&!fs.existsSync(csv);i++)await wait(50);
  assert.ok(fs.existsSync(csv));const lines=fs.readFileSync(csv,'utf8');
  assert.match(lines,/INC-01/);assert.match(lines,/接班后受影响次数/);assert.ok(!lines.includes('按纯文本保存'));
  const broken=path.join(downloadDir,'bad.json');
  fs.writeFileSync(broken,'{"v":3,"games":[]');
  await importFile(broken);assert.deepEqual(await state(),exported);
  await go('close');await go('advance:1');await go('storage');
  await importFile(target);assert.match(await dlg(),/确认导入/);
  await go('importNow');assert.deepEqual(await state(),exported);
  ok('写出本地 JSON 与 CSV，拒绝损坏备份，恢复原始进度与记录');
  await js('localStorage.setItem("tide.oncall.v3","broken-value")');await reload();
  assert.match(await text('.subject'),/INC-01/);
  await go('advance:1');assert.equal((await g()).t,1);
  const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:'Object.defineProperty(window,"localStorage",{get(){throw new DOMException("denied","SecurityError")}})'});
  await reload();assert.match(await text('.save-state'),/仅本次保留/);
  await click('[data-fact="traffic"] .pin');await go('advance:2');
  assert.equal(await text('.clockline strong'),'11:30');assert.equal(await js('document.querySelectorAll("aside .pinned-item").length'),1);
  await go('gallery');await go('open:20');assert.match(await text('.subject'),/INC-20/);
  await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  await reload();
  ok('损坏本地存档后重新开始，禁用存储时仍可推进、标记与切关');
  }
  if(group==='narrow'){
  await size(390,844);await go('home');
  await click('[data-fact=traffic] .pin');await go('notebook');await go('guess');await go('choose:2');await go('close');
  await click('.mobile-bar [data-act="actions"]');await go('action:trap');await go('run:trap:0');
  assert.equal((await g()).ops[0].key,'trap');
  await click('.mobile-bar [data-act="restore"]');await go('finish');assert.match(await dlg(),/尚需完成/);await go('close');
  await go('notebook');await click('dialog [data-act=quit]');await go('giveup');assert.match(await dlg(),/提前交班/);
  await go('restart');assert.equal((await g()).t,0);
  ok('390 像素真实点击，错误处置、未满足条件、失败和重开');
  }
  const external=b.network.filter(x=>!x.startsWith('file:')&&!x.startsWith('data:'));
  assert.deepEqual(external,[]);assert.deepEqual(b.errors,[]);
  results.push({version:b.version,group,ms:Date.now()-t0,observedClickProcessingMs:await js('window.__clicks||[]'),external:external.length,errors:b.errors.length});
}catch(e){
  try{await screenshot('interact-error');console.error(b.errors,(await dlg()).slice(0,280),await active())}catch{}
  throw e;
}finally{await b.close()}
}
const groups=['query','time','failure','storage','narrow'];
for(const g of groups){
  if(process.argv[3]&&process.argv[3]!==g)continue;
  await suite(g);
}
if(!process.argv[3]){
  assert.equal(done.length,10);
  fs.writeFileSync(path.join(output,'browser-interaction.json'),JSON.stringify({version:results[0].version,done,groups:results,
    external:results.reduce((n,r)=>n+r.external,0),errors:results.reduce((n,r)=>n+r.errors,0)},null,2));
}
