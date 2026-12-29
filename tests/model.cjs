'use strict';
const assert = require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const out=path.resolve(__dirname,'../checks');
const z=require(path.join(out,'model.cjs')), routes=require('./routes.cjs');
const {cases,game,simulate,advance,execute,verifyRecovery,requirements,grade,finish,validateGame,traceAt,mark,choose,hint}=z;
const clone=v=>JSON.parse(JSON.stringify(v));
let frames=0,requests=0,treeSpans=0,paths=0;
function route(g,keys=routes[g.id-1]){
  const sim=simulate(g);
  for(const k of keys){
    let p={k,s:'all',t:0};
    if(['log','trace','routine','noise','branch'].includes(k)){
      const scope=g.id===18&&k!=='routine'?'c':'a';
      const sample=k==='routine'?g.id===18?1:0:1;
      const r=traceAt(g,sim.at(0),scope,sample);
      p={k,s:scope,t:0,sample,i:k==='noise'||k==='branch'?0:r.main};
    }
    assert.equal(mark(g,sim,p),'',g.id+' pin '+k);
  }
  for(const i of sim.c.answers)choose(g,i);
  g.note='对照变更和请求级记录，处置后确认完整稳定窗口。';
}
function repair(g,alt=false,useHold=true){
  const dual=g.id===20;
  if(useHold||dual)assert.equal(execute(g,'hold'),'');
  assert.equal(execute(g,alt?'alt':'fix'),'');
  if(dual)assert.equal(execute(g,alt?'fix':'alt'),'');
  if(useHold||dual)assert.equal(execute(g,'hold',true),'');
}
function observe(g){
  let sim=simulate(g);
  assert.ok(verifyRecovery(g,sim),'生效瞬间不可直接确认');
  while(!g.closed&&sim.last.streak<sim.c.observe){advance(g,1);sim=simulate(g)}
  assert.ok(!g.closed,'未能按时恢复 '+g.id);
  assert.equal(verifyRecovery(g,sim),'');
}
function win(c,seed,alt=false,hold=true,trapFirst=false){
  const g=game(c.id,'free',seed);
  route(g);
  if(trapFirst){execute(g,'trap');advance(g,1);execute(g,'trap',true)}
  repair(g,alt,hold);
  observe(g);
  assert.deepEqual(requirements(g),[]);
  assert.equal(finish(g),'');
  const report=grade(g);
  assert.ok(report.win,'未通过 '+g.id+' '+JSON.stringify(report));
  assert.ok(report.score<=100&&report.score>=0);
  assert.equal(report.strong,3);
  assert.equal(report.against,true);
  assert.deepEqual(validateGame(clone(g)),g);
  assert.deepEqual(grade(validateGame(clone(g))),report);
  paths++;
  return g;
}
function checkTrace(r,c){
  requests++;
  assert.ok(r.begin>=z.timeOf(c,r.t-1));
  assert.ok(r.end<=z.timeOf(c,r.t));
  assert.equal(r.spans[0].dur,r.elapsed);
  assert.equal(r.end-r.begin,r.elapsed);
  const ids=new Set();
  for(const sp of r.spans){
    treeSpans++;
    assert.ok(Number.isInteger(sp.start)&&Number.isInteger(sp.dur)&&sp.dur>=1);
    assert.ok(sp.start>=0&&sp.start+sp.dur<=r.elapsed);
    assert.equal(sp.at,r.begin+sp.start+sp.dur);
    assert.ok(sp.msg.endsWith('duration_ms='+sp.dur));
    assert.ok(!ids.has(sp.i));ids.add(sp.i);
    if(sp.i===0)assert.equal(sp.parent,-1);
    else{
      const parent=r.spans[sp.parent];
      assert.ok(sp.parent<sp.i&&parent&&sp.start>=parent.start&&sp.at<=parent.at);
    }
  }
  const [cache,profile]=r.spans.slice(3,5);
  assert.equal(cache.start,profile.start);
  assert.ok(cache.dur<=profile.dur);
  assert.ok(r.spans[5].start>=profile.start+profile.dur);
  assert.equal(r.spans.filter(s=>s.critical).length,r.special?1:0);
  assert.equal(r.spans[1].dur+r.spans[2].dur+r.spans.at(-1).dur,r.elapsed);
  assert.equal(r.spans.slice(1,3).map(s=>s.dur).reduce((a,b)=>a+b),r.spans.at(-1).start);
}
function checkFrames(g,traceAll=true){
  const sim=simulate(g),c=sim.c;
  let p;
  const requestIds=new Set();
  for(const f of sim.frames){
    const m=f.m;
    frames++;
    assert.ok(m.heap>=m.old&&m.old>=0&&m.heap<=m.heapMax,'堆读数 id='+c.id);
    assert.ok(m.memory>=0&&m.memory<=m.memMax&&m.memMax<=m.physical);
    assert.ok(m.running+m.blocked+m.waiting===m.threadMax);
    assert.ok(m.conn>=0&&m.conn<=m.connMax&&m.threadBusy<=m.threadMax&&m.threadsQ<= (m.queueMax||512));
    assert.ok(m.readyPods>=0&&m.readyPods<=m.pods);
    assert.ok(m.rows<=m.scan&&m.query);
    for(const key of ['ready','unacked','incoming','delivered','acked','redeliver','returned','duplicate','retryReady']){
      assert.ok(Number.isInteger(m[key])&&m[key]>=0,'负值或非整数消息 '+key);
    }
    assert.ok(m.redeliver<=m.delivered&&m.duplicate<=m.redeliver);
    assert.ok(m.retryReady<=m.ready&&m.acked<=m.ackCap*z.TICK&&m.delivered<=m.capacity*z.TICK);
    if(p){
      assert.equal(m.ready,p.m.ready+m.incoming+m.returned-m.delivered);
      assert.equal(m.unacked,p.m.unacked+m.delivered-m.returned-m.acked);
      assert.equal(m.ready+m.unacked,p.m.ready+p.m.unacked+m.incoming-m.acked);
      assert.ok(m.returned<=p.m.unacked);
      assert.ok(m.unacked<=Math.max(p.m.unacked,m.credit));
      assert.equal(f.t,p.t+1);
      assert.equal(f.impact-p.impact,f.t>=z.ONSET?m.affected:0);
      assert.equal(f.incident-p.incident,f.t>0?m.affected:0);
      if(f.streak>0)assert.equal(f.streak,p.streak+1);
    }
    if(f.health)assert.ok(f.restored&&f.clean);
    for(const k of ['cpu','dbCPU','host','throttle','share','hit','hot']){
      assert.ok(m[k]===null||Number.isFinite(m[k])&&m[k]>=0&&m[k]<=100,'范围 '+k+'='+m[k]+' id='+g.id);
    }
    assert.equal(m.q,m.views.a.q+m.views.b.q+m.views.c.q);
    assert.equal(m.views.all.accepted,m.views.a.accepted+m.views.b.accepted+m.views.c.accepted);
    assert.ok(Math.abs(m.views.all.good-m.views.a.good-m.views.b.good-m.views.c.good)<.03);
    for(const scope of z.scopes){
      const v=m.views[scope];
      assert.ok(v.err>=0&&v.err<=100&&v.q>=v.accepted&&v.accepted>=v.good&&v.good>=0);
      assert.ok(Math.abs(v.loss+v.good-v.q)<.02);
      if(!v.accepted)assert.deepEqual([v.err,v.p50,v.p95,v.p99],[100,null,null,null]);
      else assert.ok(v.p50>0&&v.p50<=v.p95&&v.p95<=v.p99,'分位顺序 '+JSON.stringify(v));
      for(const key in z.seriesInfo){const x=z.point(f,scope,key);assert.ok(x===null||Number.isFinite(x)&&x>=0,'指标 '+key)}
      if(scope==='all'||!traceAll&&f.t!==0&&f.t!==g.t)continue;
      for(const sample of [1,0]){
        const r=traceAt(g,f,scope,sample);
        if(!v.accepted){assert.equal(r,null);continue}
        assert.ok(!requestIds.has(r.rid));requestIds.add(r.rid);
        checkTrace(r,c);
      }
    }
    const displayed=z.facts(c,f,'all');
    assert.ok(!/NaN|Infinity|undefined|null%/.test(JSON.stringify(displayed)));
    for(const [k,v] of Object.entries(displayed))assert.ok(z.panelOf(k)&&z.labels[k]&&v[0]!==undefined);
    p=f;
  }
  const score=grade(g,sim);
  assert.ok(score.score>=0&&score.score<=(score.win?100:69));
  assert.equal(score.raw,score.parts.reduce((n,a)=>n+a[1],0)-g.hints*3);
  assert.equal(score.score,Math.min(score.win?100:69,Math.max(score.raw,0)));
  if(g.closed)assert.ok(!advance(g,1));
  return sim;
}
function loss(g){
  const s=grade(g);assert.ok(!s.win&&s.score<=69);assert.deepEqual(validateGame(clone(g)),g);paths++;
}
function test(c){
  assert.equal(c.hints.length,3);assert.ok(c.against.length&&new Set(c.proof.map(z.panelOf)).size>=3);
  assert.equal(new Set(c.actions.map(a=>a.key)).size,c.actions.length);
  for(const k of [...c.proof,...c.against])assert.ok(z.panelOf(k),k);
  let g=win(c,1932);const won=g;
  checkFrames(g);
  const alt=win(c,8080,true,false);checkFrames(alt);
  const safe=win(c,1036,false,false);checkFrames(safe);
  const recovered=win(c,2168,false,true,true);checkFrames(recovered);
  assert.ok(grade(recovered).debt>0&&grade(recovered).score<100);
  const guess=game(c.id);for(const i of c.answers)choose(guess,i);
  assert.ok(finish(guess));assert.ok(verifyRecovery(guess));advance(guess,999);loss(guess);
  const held=game(c.id);route(held);execute(held,'hold');advance(held,c.limit);loss(held);
  assert.ok(!simulate(held).last.health);
  const wrong=game(c.id);route(wrong);execute(wrong,'trap');advance(wrong,c.limit);loss(wrong);
  const inc=simulate(wrong).last.incident;
  const idle=game(c.id);advance(idle,c.limit);loss(idle);assert.equal(idle.closed,'timeout');
  const noop=simulate(idle).last.incident;
  assert.ok(inc!==noop,'错误操作必须改变后果 '+c.id);
  const blocked=game(c.id);execute(blocked,'stop');advance(blocked,2);const stopSim=checkFrames(blocked);
  assert.equal(stopSim.last.m.views.all.good,0);
  assert.ok(stopSim.last.m.affected===stopSim.last.m.q*z.TICK);
  assert.ok(verifyRecovery(blocked));finish(blocked,true);loss(blocked);
  const missing=game(c.id);route(missing);missing.pins.pop();repair(missing);observe(missing);
  assert.ok(finish(missing));finish(missing,true);loss(missing);
  const weak=game(c.id);route(weak);weak.pins.pop();mark(weak,simulate(weak),{k:'traffic',s:'all',t:-18});
  repair(weak);observe(weak);finish(weak);loss(weak);
  const mistaken=game(c.id);route(mistaken);mistaken.guess[0]=c.suspects.findIndex((_,i)=>!c.answers.includes(i));
  repair(mistaken);observe(mistaken);assert.equal(finish(mistaken),'');loss(mistaken);
  const repeated=game(c.id);assert.equal(execute(repeated,'hold'),'');const prev=clone(repeated);
  assert.ok(execute(repeated,'hold'));assert.ok(execute(repeated,'no-such'));assert.deepEqual(repeated,prev);
  assert.equal(execute(repeated,'hold',true),'');assert.ok(execute(repeated,'hold',true));
  const mirror=validateGame(clone(repeated));
  assert.deepEqual(simulate(repeated).frames,simulate(mirror).frames);
  assert.deepEqual(simulate(game(c.id)).frames,simulate(game(c.id)).frames);
  assert.notDeepEqual(simulate(game(c.id)).last.m,simulate(game(c.id,'guide',4823)).last.m);
  const badsave=clone(won);badsave.ops[0].end++;assert.throws(()=>validateGame(badsave));
  const pre=game(c.id);route(pre);repair(pre);observe(pre);execute(pre,'fix',true);assert.equal(pre.confirmed,null);assert.equal(simulate(pre).last.streak,0);
  const h=game(c.id);for(let j=0;j<3;j++)assert.ok(hint(h));assert.equal(hint(h),false);
  assert.equal(hint(game(c.id,'exam')),false);
  const clean=game(c.id);assert.equal(mark(clean,simulate(clean),{s:'all',t:900,k:'cpu'}),'无此样本。');
  assert.equal(mark(clean,simulate(clean),{s:'all',t:0,k:'cpu'}),'');mark(clean,simulate(clean),{s:'all',t:0,k:'cpu'});assert.deepEqual(clean.pins,[]);
  const snap={v:z.SAVE_VERSION,current:c.id,games:[won],records:[won,wrong,idle]};
  assert.deepEqual(z.decode(JSON.stringify(snap)),snap);
  assert.deepEqual(game(c.id),{id:c.id,seed:1932,mode:'guide',t:0,ops:[],pins:[],guess:[],hints:0,note:'',confirmed:null,closed:null});
  return {id:c.id,score:grade(won).score,steps:won.t,timing:won.t*z.TICK,damage:simulate(won).last.incident,alt:grade(alt).score,wrong:inc,idle:noop,recovered:grade(recovered).score,proof:routes[c.id-1]};
}
function specific(){
  const base=id=>simulate(game(id)),at=(id,t)=>base(id).at(t).m;
  const trap=id=>{let g=game(id);execute(g,'trap');return simulate(g).last.m};
  assert.ok(at(1,0).work>at(1,-12).work*2&&at(1,0).q<at(1,-12).q*1.1);
  assert.ok(at(2,0).old>at(2,-2).old&&at(2,0).gc>0);
  assert.ok(at(3,0).dbCPU<30&&at(3,0).connWait>0);
  assert.ok(at(4,0).scan/at(4,0).rows>1000);
  assert.ok(at(5,0).lock>0&&!at(5,0).dead);
  assert.ok(at(6,0).dead>0&&!at(6,0).lock);
  assert.ok(at(7,0).share>80&&at(7,0).distinct<30);
  assert.ok(at(8,0).share<5&&at(8,0).distinct>3000&&at(8,0).expired>100);
  assert.ok(at(9,0).evicted>150&&at(9,0).memory/at(9,0).memMax>.98);
  assert.ok(at(10,0).ready>at(10,-2).ready&&at(10,0).unacked<100);
  assert.ok(at(11,0).ready<100&&at(11,0).unacked>5000);
  assert.ok(at(12,0).duplicate>0&&at(12,0).redeliver>=at(12,0).duplicate);
  assert.ok(trap(13).poolWait>at(13,0).poolWait);
  assert.match(at(14,0).line,/total_cap=9/);
  assert.ok(at(15,0).host<50&&at(15,0).throttle>50);
  assert.ok(at(16,0).heap<at(16,0).heapMax*.6&&at(16,0).restarts>0);
  assert.ok(at(17,0).probeText.includes('55')&&at(17,0).readyPods<at(17,0).pods);
  const canary=at(18,0);
  assert.ok(canary.views.c.err>30&&canary.views.all.err<4&&canary.views.a.err<1);
  assert.ok(trap(18).views.all.err>canary.views.all.err*3);
  let g=game(19);const r=traceAt(g,simulate(g).last,'b',1);
  assert.ok(r.spans.at(-1).dur>r.spans[2].dur*5&&r.spans.at(-1).critical);
  for(const key of ['fix','alt']){
    g=game(20);execute(g,key);assert.equal(g.ops[0].blocked,true);
    assert.ok(!simulate(g).last.restored);
    execute(g,'hold');execute(g,key);execute(g,'hold',true);advance(g,10);
    const state=simulate(g).last;
    assert.ok(!state.health&&!state.restored&&!state.streak);
    assert.ok(key==='fix'?state.m.hit>95&&state.m.ready>100:state.m.hit<70&&state.m.batch===32);
  }
  g=game(20);route(g,['key','log','dbload','traffic']);repair(g);observe(g);finish(g);assert.equal(grade(g).win,false);
  const req=z.sampleWindow(game(),base(1),-4,0,'all');
  assert.deepEqual(z.parseQuery('trace '+req[0].rid,req),{cmd:'trace',arg:req[0].rid,panel:'traces'});
  for(const s of ['',null,{},'invalid','metrics   x','constructor','__proto__','help; quit','<script>','queue | other','logs unknown','trace r000','a'.repeat(100),'db extra 2']){
    assert.equal(z.parseQuery(s,req),null);
  }
  for(const k of Object.keys(z.queries))assert.equal(z.parseQuery(k).cmd,k);
  for(const text of ['{','{}','[]','null','{"v":2}','{"v":3,"games":[]}','"invalid"'])assert.throws(()=>z.decode(text));
}
function properties(seeds){
  let n=0;
  for(let s=0;s<seeds;s++){
    for(const c of cases){
      const seed=(s*2879+67*c.id)%999983+1;
      let g=game(c.id,'exam',seed);
      let state=(s+1)*701+c.id*991;
      const rand=max=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*max)};
      for(let i=0;i<15&&!g.closed;i++){
        if(rand(4)===0){advance(g,rand(4)+1);continue}
        const a=c.actions[rand(c.actions.length)];
        const before=clone(g);
        const message=execute(g,a.key,rand(4)===0);
        if(message)assert.deepEqual(g,before);
        assert.ok(z.costOf(g)<=c.budget);
      }
      if(!g.closed&&rand(2))advance(g,c.limit);
      const sim=checkFrames(g,false);
      const mirror=validateGame(clone(g));
      assert.deepEqual(sim.last,simulate(mirror).last);
      if(!g.closed){advance(g,1);advance(mirror,1);assert.deepEqual(simulate(g).last,simulate(mirror).last)}
      n++;
    }
  }
  return n;
}
const batch=process.argv.includes('--batch');
assert.equal(cases.length,20);
const detail=cases.map(test);
specific();
const random=properties(batch?120:2);
const result={engine:process.version,cases:cases.length,paths,random,frames,requests,treeSpans,detail};
fs.writeFileSync(path.join(out,batch?'model-batch.json':'model-smoke.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify({...result,detail:undefined}));
console.table(detail.map(({id,timing,score,alt,recovered})=>({id,timing,score,alt,recovered})));
