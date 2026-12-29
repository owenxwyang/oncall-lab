'use strict';
// 所有业务名称、地址、时钟、读数与日志均属虚构。无 I/O 的模型层同时用于网页和测试。
const TICK = 15, FIRST = -32, ONSET = -7, SAVE_VERSION = 3;
const scopes = ['all','a','b','c'];
const panels = {overview:'现场',logs:'日志',traces:'链路',jvm:'JVM',db:'数据库',cache:'缓存',mq:'队列',pods:'容器'};
const modes = {guide:'新手引导',free:'自由排查',exam:'无提示考核'};
const levels = ['基础','进阶','挑战'];
const letters = 'ABCDEF';
const cases = [], mechanisms = {};
const round = (n,p=0)=>Math.round(n*10**p)/10**p;
const clamp = (v,a=0,b=1)=>Math.min(Math.max(v,a),b);
const pad = n=>String(n).padStart(2,'0');
const num = n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const mmss = s=>pad(Math.floor(s/60))+':'+pad(s%60);
function clockStr(ms,full=false){
  const s = Math.floor(ms/1000);
  return pad(Math.floor(s/3600)%24)+':'+mmss(s%3600)+(full?'.'+String(ms%1000).padStart(3,'0'):'');
}
function rnd(seed,t,salt=0){
  // 每个采样点独立寻址。翻阅历史、切换实例都不改变后续轨迹。
  let n = (Math.imul(seed,15731)+Math.imul(t+99,789221)+Math.imul(salt+1,1376312589))|0;
  n ^= n<<13; n ^= n>>>17; n ^= n<<5;
  return (n>>>0)/4294967296;
}
function shuffled(items,seed,salt){
  const a = [...items];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd(seed,i,salt)*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
const codeOf = n=>'INC-'+pad(n);
const byId = n=>cases[n-1];
const timeOf = (c,t)=>c.start+t*TICK*1000;
const stamp = (c,t)=>clockStr(timeOf(c,t));
const scopeName = (c,s)=>s==='all'?'全部实例':c.svc+'-'+s;
function action(key,name,steps,cost,risk,desc,effect){
  return {key,name,steps,cost,risk,desc,effect};
}
const hold = (name,desc,effect='保护主流程，部分非核心请求会降级。')=>action('hold',name,1,1,1,desc,effect);
const fix = (name,desc,effect,steps=2)=>action('fix',name,steps,2,2,desc,effect);
const alt = (name,desc,effect,steps=3)=>action('alt',name,steps,2,2,desc,effect);
const trap = (name,desc,effect,steps=2)=>action('trap',name,steps,2,3,desc,effect);
const side = (name,desc,effect)=>action('side',name,2,1,2,desc,effect);
const scale = (name='增加服务副本',desc='将工作副本由 3 组扩至 5 组，沿用当前配置。')=>action('scale',name,2,2,2,desc,'额外占用资源，连接与下游竞争可能增加。');
function register(spec, mechanism){
  const id=spec.id;
  if(id!==cases.length+1) throw Error('事件序号不连续');
  const c={start:((13+(id%7))*3600+(id*11%40+12)*60)*1000,
    tier:0,base:1180,svc:'booking',route:'/v2/seats/confirm',unit:'请求',p95:168,
    limit:48,budget:11,observe:3,answers:[0],severity:'P1',required:3,
    ...spec};
  c.tier=spec.tier??(id<=5?0:id<=13?1:2);
  c.limit=spec.limit??[48,40,36][c.tier];
  c.budget=spec.budget??[12,10,9][c.tier];
  c.observe=spec.observe??(id<14?3:4);
  c.actions.push(action('stop','暂停全部入口',1,2,3,'拒绝每个新请求，队列内已收消息保留。','用户无法使用服务。拒绝也计入损失，恢复前必须撤回。'));
  cases.push(c);
  mechanisms[id]=mechanism;
}
