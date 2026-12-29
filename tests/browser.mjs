// 无依赖 CDP 管道驱动，仅打开项目交付的本地文件。保留 Chrome 默认进程沙箱。
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,dirname,join} from 'node:path';
import {mkdirSync,mkdtempSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {once} from 'node:events';
export const work=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const output=join(work,'checks');
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export async function browser(path,width=1366,height=860){
  mkdirSync(output,{recursive:true});
  const file=resolve(path);
  if(!existsSync(file)||!file.endsWith('.html'))throw Error('需要本地 HTML 文件');
  const url=pathToFileURL(file).href;
  const profile=mkdtempSync(join(output,'chrome-'));
  const exe=process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const child=spawn(exe,['--headless=new','--user-data-dir='+profile,'--remote-debugging-pipe','--no-first-run',
    '--no-default-browser-check','--disable-background-networking','--disable-renderer-backgrounding',
    '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-sync','--disable-extensions',
    '--disable-component-update','--disable-default-apps','--disable-breakpad','--disable-crash-reporter',
    '--disable-features=MediaRouter,OptimizationHints,Translate','--host-resolver-rules=MAP * ~NOTFOUND',
    '--disable-gpu','--disable-dev-shm-usage','--renderer-process-limit=2','--window-size='+width+','+height,'about:blank'],
    {stdio:['ignore','ignore','pipe','pipe','pipe'],env:{...process.env,TMPDIR:profile}});
  const errors=[],network=[],pending=new Map(),slow=new Map();
  let next=1,sessionId,buf='',stderr='',closed=false;
  child.stderr.on('data',chunk=>{
    const diagnostic=chunk.toString().split('\n').filter(s=>s.includes('FATAL:')).join(' ').replaceAll(/\/Users\/[^/ ]+/g,'[local]');
    if(diagnostic)stderr=(stderr+diagnostic).slice(-200);
  });
  const closePromise=once(child,'exit');
  child.on('exit',(code,signal)=>{
    closed=true;
    for(const p of pending.values())p.reject(Error('Chrome exited '+code+' '+signal+' '+stderr));
    pending.clear();
  });
  child.stdio[4].setEncoding('utf8');
  child.stdio[4].on('data',chunk=>{
    const parts=(buf+chunk).split('\0');buf=parts.pop();
    for(const part of parts){
      if(!part)continue;
      const msg=JSON.parse(part);
      if(msg.id){
        const p=pending.get(msg.id);
        if(p&&Date.now()-p.start>900){
          const n=slow.get(p.method)||0;
          if(n<2)console.log('CDP 等待时间',p.method,Date.now()-p.start,'ms');
          slow.set(p.method,n+1);
        }
        if(p){pending.delete(msg.id);clearTimeout(p.timeout);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result)}
      }else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
      else if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')errors.push(msg.params.entry.text);
      else if(msg.method==='Network.requestWillBeSent')network.push(msg.params.request.url);
    }
  });
  function call(method,params={},sid=sessionId){
    if(closed)return Promise.reject(Error('Chrome closed '+stderr));
    return new Promise((resolve,reject)=>{
      const id=next++;
      const timeout=setTimeout(()=>{pending.delete(id);reject(Error('浏览器未响应 '+method+' '+stderr))},18000);
      timeout.unref();
      pending.set(id,{resolve,reject,timeout,start:Date.now(),method});
      child.stdio[3].write(JSON.stringify({id,method,params,...(sid?{sessionId:sid}:{})})+'\0');
    });
  }
  async function js(expression){
    const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
  async function until(expr,ms=5000){
    const deadline=Date.now()+ms;
    while(Date.now()<deadline){if(await js(expr))return;await wait(30)}
    throw Error('等待超时 '+expr+' '+errors.join('\n'));
  }
  async function size(w,h){await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});await wait(50)}
  async function open(){
    await call('Page.navigate',{url});await until('location.href==='+JSON.stringify(url)+'&&document.readyState==="complete"&&!!document.querySelector(".layout")');
    await js('document.fonts.ready.then(()=>true)');
  }
  async function close(){
    try{if(!closed)await call('Browser.close',{},null)}catch{}
    if(!closed)await Promise.race([closePromise,wait(1300)]);
    if(!closed)child.kill('SIGTERM');
    if(!closed)await Promise.race([closePromise,wait(1500)]);
    if(closed&&profile.startsWith(join(output,'chrome-')))rmSync(profile,{recursive:true,force:true,maxRetries:2});
  }
  async function screenshot(name){
    await wait(120);
    const {data}=await call('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
    writeFileSync(join(output,name+'.png'),Buffer.from(data,'base64'));
  }
  async function click(sel,fracX=.5,fracY=.5){
    const pos=await js(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el||el.disabled)return null;el.scrollIntoView({block:'nearest',inline:'nearest'});let r=el.getBoundingClientRect();if(!el.contains(document.elementFromPoint(r.x+r.width*${fracX},r.y+r.height*${fracY}))){el.scrollIntoView({block:'center',inline:'nearest'});r=el.getBoundingClientRect()}if(!el.contains(document.elementFromPoint(r.x+r.width*${fracX},r.y+r.height*${fracY})))throw Error('点击目标被挡住 '+el.outerHTML.slice(0,120));return [r.x+r.width*${fracX},r.y+r.height*${fracY},r.width,r.height]})()`);
    if(!pos||pos[2]<=0||pos[3]<=0)throw Error('目标不可操作 '+sel+' '+await js('document.querySelector("dialog")?.innerText.slice(0,170)'));
    const [x,y]=pos;
    await call('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,x,y});
    await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x,y});
    await wait(15);
  }
  async function press(key,code,keyCode,modifiers=0){
    for(const type of ['rawKeyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:keyCode,modifiers});
    await wait(10);
  }
  async function insert(text){await call('Input.insertText',{text})}
  async function action(name){
    const dlg=await js('!!document.querySelector("dialog[open]")');
    return click((dlg?'dialog ':'#root ')+'[data-act="'+name+'"]');
  }
  try{
    const version=(await call('Browser.getVersion')).product;
    const list=await call('Target.getTargets');
    const {targetId}=list.targetInfos.find(t=>t.type==='page');
    sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
    for(const type of ['Page','Runtime','Log','Network'])await call(type+'.enable');
    await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await size(width,height);await open();
    return {close,version,js,until,call,action,click,press,insert,errors,network,screenshot,size,open,url,profile};
  }catch(e){await close();throw e}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const app=await browser(process.argv[2],Number(process.argv[3])||1366,Number(process.argv[4])||860);
  try{
    console.log(app.version,await app.js('document.body.innerText.slice(0,650)'),app.errors);
    await app.screenshot('initial');
  }finally{await app.close()}
}
