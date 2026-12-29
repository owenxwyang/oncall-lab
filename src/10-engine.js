function game(id=1,mode='guide',seed=1932){
  return {id,seed,mode,t:0,ops:[],pins:[],guess:[],hints:0,note:'',confirmed:null,closed:null};
}
const costOf = g=>g.ops.reduce((n,o)=>n+(o.undo?0:byId(g.id).actions.find(a=>a.key===o.key).cost),0);
function activeAt(g,t){
  const a={};
  for(const o of g.ops){
    if(o.end>t)break;
    if(o.undo)delete a[o.key];
    else if(!o.blocked)a[o.key]=o.end;
  }
  return a;
}
function context(g,t,a){
  const c=byId(g.id), live=t>=ONSET, age=Math.max(0,t-ONSET+1), dual=g.id===20;
  const on=k=>Number(a[k]!=null), fixed=!!(on('fix')||(!dual&&on('alt')));
  const bad=live&&!fixed, other=dual&&live&&!on('alt');
  const hold=on('hold'),scale=on('scale'),trap=on('trap'),side=on('side'),stop=on('stop');
  const wave=clamp(age/4,0,1)*(0.85+rnd(g.seed,t,41)*0.15);
  const shock=bad?wave:0;
  const load=shock*(hold?0.18:1)*(scale?(c.scaleFactor??0.64):1);
  return {c,g,t,a,live,age,bad,fixed,other,hold,scale,trap,side,stop,wave,shock,load,
    since:k=>on(k)?t-a[k]+1:0};
}
function newMetrics(x){
  const {g,c,t,live,scale}=x;
  const q=Math.round(c.base*(0.978+0.042*rnd(g.seed,t,1)+0.009*Math.sin(t*1.9)));
  const u=rnd(g.seed,t,2);
  const m={q,baseQ:c.base,noise:u,pressure:x.load,risk:x.trap*0.42+x.side*0.06,
    cpu:round(24+u*9+15*x.load),work:round(1.2+0.45*u,1),running:round(5+u*4),blocked:1,
    threadMax:48,stack:'TaskQueue.take ← Worker.run',hot:round(8+u*6),poolWait:0,
    heap:round(620+u*110),heapMax:1536,old:round(370+u*18),gc:0,pause:round(4+u*5),
    retained:'Session · 18 MiB',allocated:round(32+9*u),threadsQ:round(1+u*4),threadBusy:round(13+u*4),
    conn:round(5+u*3),connMax:32,tx:round(16+u*6),borrow:round(1+u*2),
    dbCPU:round(17+u*8),dbP95:round(12+u*7),lock:0,dead:0,waitTree:'无等待边',query:'SELECT state FROM seats WHERE id = ?',
    key:'PRIMARY',scan:1,rows:1,estimate:1,txText:'仅含本地读写',retries:1,
    hit:round(97.6+u*1.2,1),reads:round(q*1.2),memory:round(1398+u*48),memMax:2048,physical:3072,
    expired:round(2+u*5),evicted:0,topKey:'show:082',share:4,distinct:26,origin:null,originP95:24,
    publish:Math.round(q*0.14),capacity:320,ackCap:360,credit:4096,returnN:0,unconfirmedTarget:48,
    consumer:6,batch:32,ackMs:220,ackText:'事务提交后确认',dupe:0,idempotent:true,deliveryInfo:'按业务号幂等',
    pods:scale?5:3,readyPods:scale?5:3,memLimit:2304,rss:round(1100+u*82),native:258,
    throttle:round(u*1.2,1),host:round(29+u*9),limitCPU:2,restarts:0,lastExit:'无',probe:'启动通过 · 存活正常 · 就绪正常',
    sched:'分区均衡 · 无 Pending',version:t>=ONSET-1?'v3.8':'v3.7',canary:false,
    part:'规则校验',line:'phase=validate',normal:'phase=validate ok=true',
    dep:'inventory',kind:'app',healthyExtra:true};
  if(c.actions.some(a=>x.a[a.key]&&a.name.includes('回滚'))) m.version='v3.7';
  return m;
}
function flow(m,previous,x){
  // 消息是整数。重入队属于队内转移，不能再次计入发布。
  const p=previous||{ready:60,unacked:48,retryReady:0};
  const incoming=x.stop?0:m.publish*TICK;
  const returned=Math.min(p.unacked,Math.round(m.returnN));
  const available=p.ready+incoming+returned, outstanding=p.unacked-returned;
  const ackCapacity=Math.round(m.ackCap*TICK);
  const delivered=Math.max(0,Math.min(available,Math.round(m.capacity*TICK),m.credit+ackCapacity-outstanding));
  const acked=Math.max(0,Math.min(ackCapacity,outstanding+delivered-(x.stop?0:m.unconfirmedTarget)));
  const redeliver=Math.min(p.retryReady+returned,delivered);
  const ready=available-delivered,unacked=outstanding+delivered-acked;
  Object.assign(m,{ready,unacked,returned,redeliver,incoming,delivered,acked,retryReady:p.retryReady+returned-redeliver,
    duplicate:Math.round(redeliver*m.dupe),ackRate:round(acked/TICK,1),publish:incoming/TICK,sendRate:round(delivered/TICK,1)});
}
function business(m,x,previous){
  const {g,c,t,scale,hold,stop}=x;
  m.origin=m.origin??round(m.reads*(1-m.hit/100));
  if(x.c.topic==='缓存与回源'){
    m.dbCPU=clamp(round(15+m.origin/11),10,99);
    m.dbP95=round(12+m.origin**1.4/13);
    m.originP95=m.dbP95+7;
  }
  if(stop){
    m.reads=m.origin=m.distinct=m.evicted=m.connWait=m.borrow=0;
    m.hit=null;m.topKey='无访问';m.share=0;m.conn=0;
    if(![2,10,11,12,20].includes(c.id)){m.running=2;m.threadBusy=2;m.threadsQ=0;m.poolWait=0}
  }
  m.heap=Math.min(m.heapMax,m.heap);
  m.rss=Math.max(m.rss,m.heap+m.native+98);
  m.conn=Math.min(m.connMax,m.conn);
  m.running=clamp(m.running,1,m.threadMax);
  m.blocked=clamp(m.blocked,0,m.threadMax-m.running);
  m.waiting=m.threadMax-m.running-m.blocked;
  m.threadBusy=clamp(Math.max(m.threadBusy,m.running),0,m.threadMax);
  m.cpu=clamp(round(m.cpu/(scale?1.13:1)+Math.min(8,m.risk*10)),2,100);
  flow(m,previous,x);
  if([10,11,12,20].includes(c.id)){
    const backlog=clamp((m.ready+Math.max(0,m.unacked-60))/3200);
    m.pressure=Math.max(m.pressure,backlog*(hold?0.43:0.84),clamp(m.duplicate/120));
    m.healthyExtra=m.ready<100&&m.unacked<=80&&!m.duplicate;
  }
  const jitter=m.noise;
  const normE=round(.12+jitter*.1,2), normP=round(c.p95*(0.95+0.095*jitter));
  const z=clamp(m.pressure+m.risk,0,2);
  const e=round(Math.min(75,normE+z*(c.err??13.2)),2);
  const p95=round(normP+z*(c.lat??1360)), p50=round(normP*.38+z*196);
  const p99=round(1.6*normP+z*(c.tail??2460));
  const miss=stop?100:hold?(c.shed??3.5):0;
  const shares=m.canary?[(100-m.weight)/2,(100-m.weight)/2,m.weight]:[35,34,31], a=round(m.q*shares[0]/100), b=round(m.q*shares[1]/100);
  const rates=[a,b,m.q-a-b], views={};
  m.shares=shares;
  let failed=0,admitted=0;
  for(const [i,s] of ['a','b','c'].entries()){
    const share=rates[i], badCanary=m.canary&&s==='c', normalCanary=m.canary&&!badCanary;
    const accepted=round(share*(1-miss/100));
    // A/B/C 是路由采样组。小幅实例偏差叠加在同一压力曲线上，灰度组另算。
    const delta=(rnd(g.seed,t,80+i)-.5)*.10;
    const err=stop?100:round((normalCanary?normE:e)*(1+delta),2);
    const jitterMs=n=>Math.max(1,round(n*(1+delta*.82)));
    const data={s,q:share,accepted,err,p50:jitterMs(normalCanary?normP*.38:p50),
      p95:jitterMs(normalCanary?normP:p95),p99:jitterMs(normalCanary?normP*1.6:p99),
      cpu:clamp(round((normalCanary?28:m.cpu)*(1+delta)),1,100),
      version:normalCanary?'v3.7':m.version};
    if(c.id===17&&m.readyPods<m.pods)data.version=i===2?'v3.8 预热':'v3.7';
    if(!accepted) Object.assign(data,{p50:null,p95:null,p99:null,cpu:3});
    data.failed=round(accepted*err/100,3); data.good=round(accepted-data.failed,2);
    data.loss=round(share-data.good,2);
    views[s]=data; failed+=data.failed; admitted+=accepted;
  }
  const err=admitted?round(100*failed/admitted,2):100;
  views.all={s:'all',q:m.q,accepted:admitted,err,p50:!admitted?null:m.canary?round(normP*.4):p50,
    p95:!admitted?null:m.canary&&m.weight===6?round(normP*(x.bad?1.12:1)):p95,p99:!admitted?null:p99,
    cpu:!admitted?3:m.canary?round(28*(1-m.weight/100)+m.cpu*m.weight/100):m.cpu,
    failed:round(failed,3),good:round(admitted-failed,2),loss:round(m.q-admitted+failed,2),version:m.canary&&m.version!=='v3.7'?'v3.7 / '+m.version:m.version};
  if(c.id===17&&m.readyPods<m.pods)views.all.version='v3.7 / v3.8 预热';
  m.views=views;
  m.affected=Math.round(views.all.loss*TICK);
  return m;
}
function matchingFix(c,active){
  return c.id===20?!!(active.fix&&active.alt):!!(active.fix||active.alt);
}
function simulate(g){
  const c=byId(g.id), frames=[], map=new Map();
  let previous=null, impact=0, streak=0, incident=0;
  for(let t=FIRST;t<=g.t;t++){
    const active=activeAt(g,t), x=context(g,t,active), m=newMetrics(x);
    mechanisms[c.id](m,x,previous);
    business(m,x,previous);
    if(t>=ONSET) impact+=m.affected;
    if(t>0) incident+=m.affected;
    const v=m.views.all;
    const restored=matchingFix(c,active);
    const clean=!['hold','trap','scale','side','stop'].some(k=>active[k]);
    const health=!!(restored&&clean&&v.err<1&&v.p95<=c.p95*1.3&&v.accepted>=c.base*.92&&m.healthyExtra);
    const change=g.ops.some(o=>o.end===t);
    streak=health&&!change?streak+1:0;
    const frame={t,m,active,impact,incident,streak,health,restored,clean};
    frames.push(frame);map.set(t,frame);previous=m;
  }
  return {c,frames,last:frames[frames.length-1],at:t=>map.get(t)};
}
function advance(g,steps){
  const c=byId(g.id);
  if(g.closed||!Number.isInteger(steps)||steps<1)return false;
  g.t=Math.min(g.t+steps,c.limit);
  if(g.t>=c.limit)g.closed='timeout';
  return true;
}
function execute(g,key,undo=false){
  const c=byId(g.id),a=c.actions.find(a=>a.key===key), active=activeAt(g,g.t);
  if(!a||g.closed)return '当前不能执行此操作。';
  if(!!active[key]!==undo)return undo?'措施已经撤回。':'该措施已经生效，请勿重复。';
  if(!undo&&costOf(g)+a.cost>c.budget)return '操作点不足。可撤回现有措施，或结束本轮复盘。';
  if(!undo&&c.id!==20&&((key==='alt'&&active.fix)||(key==='fix'&&active.alt)))return '已有互斥的持久变更。如需改用另一种方案，请先撤回。';
  const steps=undo?1:a.steps;
  if(g.t+steps>c.limit)return '剩余时间不足以完成。可结束本轮查看复盘。';
  const blocked=!!(c.id===20&&!undo&&['fix','alt'].includes(key)&&!active.hold);
  const o={start:g.t,end:g.t+steps,key,undo,blocked};
  g.ops.push(o);g.confirmed=null;advance(g,steps);
  return '';
}
function verifyRecovery(g,sim=simulate(g)){
  if(g.closed)return '本轮已结束。';
  if(sim.last.streak<sim.c.observe)return '尚未满足连续观察窗口，请核对业务指标、积压和临时措施。';
  g.confirmed=g.t;
  return '';
}
function choose(g,i){
  if(g.closed||!Number.isInteger(i)||i<0||i>=byId(g.id).suspects.length)return;
  const at=g.guess.indexOf(i);
  if(at>=0)g.guess.splice(at,1);
  else {if(g.guess.length>=byId(g.id).answers.length)g.guess.shift();g.guess.push(i)}
}
function hint(g){
  if(g.closed||g.mode==='exam'||g.hints>=3)return false;
  g.hints++;return true;
}
