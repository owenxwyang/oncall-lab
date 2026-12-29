'use strict';
const z=require('../checks/model.cjs'),routes=require('../tests/routes.cjs');
const result=z.cases.map(c=>{
  const g=z.game(c.id,'guide',c.id===1?1932:1932+c.id*293),sim=z.simulate(g);
  const evidence=routes[c.id-1].map(key=>{
    const d=z.reviewSample(g,sim,key);
    if(!d)throw Error('缺少证据 '+c.id+' '+key);
    return {name:z.labels[key],panel:z.panels[d.panel],value:d.value,details:d.detail,against:c.against.includes(key)};
  });
  z.execute(g,'hold');z.execute(g,'fix');if(c.id===20)z.execute(g,'alt');z.execute(g,'hold',true);
  while(!g.closed&&z.simulate(g).last.streak<c.observe)z.advance(g,1);
  if(g.closed)throw Error('无法验证 '+c.id);
  const final=z.simulate(g),last=final.last;
  const a=Object.fromEntries(c.actions.map(v=>[v.key,v.name]));
  return {id:c.id,title:c.title,topic:c.topic,tier:z.levels[c.tier],route:c.route,seed:g.seed,evidence,
    answer:c.answers.map(i=>c.suspects[i]),why:c.why,trap:c.pitfall,lesson:c.lesson,refs:c.refs,
    short:z.solution(c),hold:a.hold,fix:a.fix,alt:a.alt,wrong:a.trap,steps:g.t,since:g.ops.at(-1).end,
    observe:c.observe*z.TICK,alert:sim.at(0).m.views.all,healthy:last.m.views.all};
});
process.stdout.write(JSON.stringify(result));
