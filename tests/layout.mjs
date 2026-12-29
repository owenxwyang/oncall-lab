import assert from 'node:assert/strict';
import {browser,output,wait} from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
const b=await browser(process.argv[2],1440,900),{js,screenshot,action:go,click,size,press}=b;
const screens=[],issues=[],contrast=[],widths=[[1440,900],[1280,800],[1024,768],[768,960],[390,844],[344,760]];
const measure=()=> {
  const overflow=[],targets=[];
  const dialog=document.querySelector('dialog[open]'),scope=dialog||document;
  if(document.documentElement.scrollWidth>innerWidth)overflow.push('page: '+document.documentElement.scrollWidth);
  for(const el of scope.querySelectorAll('button, input, .guide-copy, .plot-legend, .tools-top,.metrics,.fact,.log,.message,.span-row,.modal-body,.card,.condition,.topinner,.incident,.bar-group,.trace-info,.topology,.clockline,.metric-ref,.metric-name')){
    const r=el.getBoundingClientRect();
    if(el.scrollWidth<=el.clientWidth+2||!r.width||el.matches('.pinned-item>button'))continue;
    overflow.push(el.className+' / '+el.textContent.slice(0,35)+' '+el.clientWidth+'→'+el.scrollWidth);
  }
  if(!dialog){
    const rects=[...document.querySelectorAll('.x-axis,.marker span')].map(e=>({t:e.textContent,box:e.getBoundingClientRect()}));
    for(let i=0;i<rects.length;i++)for(let j=0;j<i;j++){
      const r=rects[i].box,s=rects[j].box;
      if(Math.min(r.right,s.right)>Math.max(r.left,s.left)&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top))overflow.push('labels: '+rects[i].t+' / '+rects[j].t);
    }
  }
  const rgb=str=>(str.match(/[\d.]+/g)||[]).map(Number);
  const light=cs=>cs.slice(0,3).map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
  for(const el of scope.querySelectorAll('span,button,kbd,small,strong,b,h1,h2,h3,p,code,em,li,label,select,div')){
    if(!el.getBoundingClientRect().width||el.matches('select')||el.closest('button:disabled')||el.closest('#toast')||![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;
    const style=getComputedStyle(el),fg=rgb(style.color);
    let bg=[],parent=el;
    while(parent){
      bg=rgb(getComputedStyle(parent).backgroundColor);
      if(bg.length===3||bg[3]>.97)break;
      parent=parent.parentElement;
    }
    if(!parent)bg=[255,255,255];
    const a=light(bg),c=light(fg),ratio=(Math.max(a,c)+.05)/(Math.min(a,c)+.05);
    const limit=parseFloat(style.fontSize)>=24||(parseFloat(style.fontSize)>=18.66&&parseInt(style.fontWeight)>=650)?3:4.5;
    targets.push({ratio:+ratio.toFixed(3),limit,text:el.textContent.slice(0,38),cls:el.className,bg,fg});
  }
  return {width:innerWidth,height:innerHeight,overflow,targets:targets.length,min:Math.min(...targets.map(t=>t.ratio)),fails:targets.filter(t=>t.ratio<t.limit)};
};
async function check(tag,shot=''){
  const r=await js('('+measure.toString()+')()');
  screens.push({tag,width:r.width,height:r.height,targets:r.targets,min:r.min});
  for(const issue of r.overflow)issues.push({width:r.width,tag,issue});
  for(const entry of r.fails)if(!contrast.some(a=>a.cls===entry.cls&&a.ratio===entry.ratio))contrast.push({tag,...entry});
  if(shot)await screenshot(shot);
}
try{
  for(const [w,h] of widths){
    await size(w,h);await go('home');
    await js('window.scrollTo(0,0)');
    await check('首屏',w===1440?'desktop':w===1280?'laptop':w===1024?'compact':w===390?'mobile':'');
    if(w===1440){
      await js('document.getElementById("observations").scrollIntoView()');
      await check('拓扑','topology');
      await go('query');await check('查询','query');await go('close');
    }
    await go('compare');await check('对照',w===1280?'compare':'');await go('close');
    for(const p of ['jvm','db','cache','mq','pods','logs','traces']){
      await go('tab:'+p);await js('document.getElementById("observations").scrollIntoView()');
      await check(p,w===1280&&['logs','traces','jvm'].includes(p)?p:w===390&&p==='traces'?'mobile-trace':'');
    }
    if(w<=940){
      await go('notebook');await check('窄屏笔记',w===390?'mobile-note':'');await go('close');
    }
    if(w<=940)await go('notebook');
    await go('guess');await check('假设');await go('close');
    if(w<=940)await click('.mobile-bar [data-act="actions"]');else await go('actions');
    await check('处置',w===1280?'actions':'');await go('close');
    if(w<=940)await click('.mobile-bar [data-act="restore"]');else await go('restore');
    await check('复盘核验');await go('close');
    await go('gallery');await check('事件库',w===390?'mobile-gallery':'');await go('close');
  }
  await size(390,844);await go('gallery');await go('open:20');
  await go('tab:logs');await js('document.getElementById("observations").scrollIntoView()');
  await check('长日志','mobile-logs');
  await click('.mobile-bar [data-act="actions"]');await check('复合处置');await go('close');
  await size(1280,800);await go('home');
  await click('#chart',.44,.5);
  await check('历史回看','history');await go('live');
  const report={version:b.version,widths,screens,issues,contrast,errors:b.errors,external:b.network.filter(x=>!x.startsWith('file:')&&!x.startsWith('data:'))};
  fs.writeFileSync(path.join(output,'browser-layout.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({n:screens.length,targets:screens.reduce((n,a)=>n+a.targets,0),issues:issues.slice(0,16),contrast:contrast.slice(0,24),errors:b.errors}));
  assert.equal(issues.length,0);
  assert.equal(contrast.length,0);assert.deepEqual(b.errors,[]);assert.deepEqual(report.external,[]);
}catch(e){await screenshot('layout-error');console.error(b.errors);throw e}finally{await b.close()}
