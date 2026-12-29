register({
  id:7,title:'只剩这场演出点不开',topic:'缓存与回源',page:'演出详情',svc:'catalog',route:'/v3/show/detail',base:1640,p95:116,err:19.5,lat:1630,scaleFactor:1.03,
  brief:'首页能打开，最热场次却频繁空白。偶尔刷新成功后，同一场次又慢下来。',change:'焦点位换成巡演加场 F421',
  suspects:['所有键在相同秒数过期','单场次失效后并发重建压住源站','查询流量翻倍','库内死锁频发'],answers:[1],
  proof:['key','origin','hit','log','trace','dbload','query'],against:['ttl','traffic','victim','evict'],
  hints:['命中率只能说明现象。未命中是否集中在某一个场次？','看 Top 1 占比、每窗不同键数、同键并发和自然过期总量。','F421 的多个请求同时加载，其他键平稳。短期提供旧快照，再合并同键加载。'],
  actions:[
    hold('启用短时旧快照','只给浏览页提供 30 秒内的旧快照，下单仍查实时库存。','用户看到的展示余量略有延迟。'),
    fix('合并同键重建','按键合并并发加载，重建完成后唤醒等待者。','首个请求仍需访问源站，其他请求可能等待。'),
    alt('提前刷新焦点场次','在到期前异步刷新热点且限制并发，保留上一版。','需要常驻刷新任务，极短时间可能展示旧数据。'),
    trap('绕过缓存读取','详情请求直接访问库存源站。','全部请求都会占用源站预算。',1),
    side('扩充缓存内存','临时增加 512 MiB 的键空间。','压缩了进程缓冲与系统的内存余量。'),scale()
  ],
  why:'焦点场次键到期时缺少并发重建保护，大批请求一起回源。重建超时又错过回填，失效持续。未命中高度集中于 F421，其他键分散过期，也没有明显淘汰。',
  lesson:'同键请求合并的作用域要明确，多进程仍可能各自加载一次。给读模型设置可接受的陈旧窗口，库存扣减独立验证。',
  pitfall:'直接绕过缓存会把全部读取交给已经紧张的源站。扩内存无法解决同键同时失效。',refs:['C1','C2','C3']
},(m,x)=>{
  const z=x.load*(.94+.12*Math.sin(x.age));
  m.kind='cache';m.part='inventory.load';m.memMax+=x.side*512;
  m.hit=round(clamp(98-z*43,0,100),1);
  m.topKey=x.live?'show:F421':m.topKey;
  m.share=x.bad?round(84+10*m.noise):5;
  m.distinct=x.bad?round(19+5*m.noise):32;
  m.origin=round(m.reads*(1-m.hit/100)*(x.fixed?.53:1));
  if(x.trap){m.origin=m.reads;m.hit=0}
  m.pressure=clamp((m.origin-42)/832,0,1.45);
  m.originText='F421 同时加载 '+(x.bad?Math.max(2,round(z*412)):1)+' 个';
  m.line='key=show:F421 hit=false inflight='+round(z*412)+' fill='+ (x.bad?'pending':'done');
  m.normal='key=show:122 hit=true';
  m.query='SELECT summary FROM inventory WHERE show_id=?';
});
register({
  id:8,title:'城市页隔几分钟白屏',topic:'缓存与回源',page:'城市聚合',svc:'city',route:'/v1/city/discover',base:1420,p95:122,err:16.2,lat:1710,scaleFactor:1,
  brief:'多个城市的热门推荐一起掉线，源站压力呈波浪状。未推广的城市也受影响。',change:'新一轮城市榜单生成完成',
  suspects:['一场演出突然成为热点','消费者丢失确认','榜单整批设置相同有效期，集中回源','JVM 老年代压力过高'],answers:[2],
  proof:['ttl','key','origin','dbload','trace','log','release'],against:['evict','gc','traffic','ack'],
  hints:['查看未命中键的数量与集中度，多看几个相邻时间窗。','把回源曲线上的峰值和自然过期计数对齐。观察 Top 1 与内存淘汰。','同步写入的城市榜单在同一批到期。先保护回源预算，再分批预热并离散到期时间。'],
  actions:[
    hold('限制批量回源','源站加载采用并发闸门，溢出请求使用静态榜单。','部分城市榜单只显示昨日推荐。'),
    fix('分批预热并离散 TTL','滚动刷新各城市，按键对到期时间加独立偏移。','预热会占用一段可控的源站读取预算。'),
    alt('双代榜单交替更新','新一代按城市分片预热，完整后再替换旧代。','短期需保存两代榜单。'),
    trap('所有城市立即刷新','同一刻刷新所有城市并写入相同有效期。','源站可能再次出现同步峰值。',1),
    side('仅合并单键加载','各个键的重复加载在进程内共享一次结果。','不同键仍各自需要回源。'),scale()
  ],
  why:'同批榜单沿用了相同 TTL，许多城市键在相同时间段到期。Top 1 占比低且不同键很多，过期速率与源站延迟同向变化。没有容量淘汰的迹象。',
  lesson:'给批任务和 TTL 引入独立偏移，分批预热并限制总回源并发。单键合并仍有价值，但无法消掉不同键同时重建的成本。',
  pitfall:'所有城市一起刷新会在源站制造新峰值，再用相同 TTL 写回还会把下一波峰值同步。',refs:['C1','C2','R1']
},(m,x)=>{
  const phase=(x.age+1)%8;
  const surge=x.bad?[1,.92,.58,.38,.32,.45,.68,.88][phase]:0;
  const z=surge*(x.hold?.22:1)*(x.side?.91:1);
  m.pressure=z;m.kind='cache';m.part='city.rebuild';
  m.expired=x.bad?round(1850*surge+x.trap*780):4;
  m.hit=round(98-z*54-x.trap*12,1);m.share=x.bad?1.1:3;
  m.distinct=round(85+surge*8700);
  m.topKey='rank:city:'+pad(12+(x.t+32)%24);
  if(x.bad)m.ttlText='批次 W17 · 89% 的样本在同一 15 s 内到期';
  m.originText='本窗不同城市 '+(x.bad?156:22)+' · 分散读取';
  m.line='cache_miss batch=W17 city='+m.topKey.split(':').pop()+' expired_s='+m.expired+' distinct='+m.distinct;
  m.normal='batch=W11 hit=true';
  m.query='SELECT title FROM city_rank WHERE city_id=?';
});
register({
  id:9,title:'每次回来都要重新加载',topic:'缓存与回源',page:'海报索引',svc:'poster',route:'/v2/poster/meta',base:1510,p95:105,err:10.3,lat:1270,scaleFactor:1.07,
  brief:'用户来回切换页面也要等待，多个剧场都受影响。海报索引刚刚扩充字段。',change:'海报索引增加多语言描述',
  suspects:['缓存工作集超出上限，常用键反复淘汰','大量海报自然到期','入口量突增且命中率不变','单一热点回填失速'],
  proof:['evict','hit','origin','log','trace','dbload','release'],against:['traffic','ttl','key','locks'],
  hints:['对照访问总量、命中率和源站压力，找到先发生的变化。','物理内存、可用键空间上限和进程实际使用并非一个数。检查每秒淘汰与自然过期。','新增字段挤满 maxmemory，反复写入带来持续淘汰。临时移走大对象，再缩小工作集或提高合理上限。'],
  actions:[
    hold('隔离大对象写入','多语言长描述转入冷存储，热缓存先只读核心字段。','长描述可能延后显示。'),
    fix('压缩索引并重建热集','按需加载长字段，把常用对象留在缓存内。','首轮预热会发生少量额外读取。'),
    alt('迁移至大容量分片','切换到预留的更大缓存分片并保留系统余量。','持续消耗额外内存配额。'),
    trap('延长全量 TTL','把新写入对象的有效期扩大四倍。','大对象会占用更长的逻辑生命周期。'),
    side('增加缓存客户端并发','扩大海报服务到缓存的并发连接。','会增加缓冲区内存和并发回填。'),scale()
  ],
  why:'海报对象变大，工作集越过缓存的内存上限。新键写入持续驱逐已有键，访问总量没有同幅增长，但命中率越走越低。自然过期少且未命中分布分散。',
  lesson:'把有效工作集、每键字节数和回源成本一起纳入容量规划。为缓冲与系统保留余量，同时观察淘汰计数和命中率的窗口增量。',
  pitfall:'在内存压力下，延长有效期并不阻止淘汰。提高客户端并发会加快竞争，也可能挤占缓冲区。',refs:['C1','C4']
},(m,x)=>{
  const z=x.load*clamp(.4+x.age*.082,.4,1.2);
  m.kind='cache';m.part='poster.fetch';
  if(x.a.alt){m.memMax=3328;m.physical=4608;m.memory=2480}
  if(x.bad){
    m.memory=x.hold?1820:2043+round(m.noise*4);m.evicted=round(z*(370+x.trap*220+x.side*80));
    m.distinct=round(290+330*z);m.share=2.5;m.topKey='poster:803';
  }
  m.hit=round(98-35*z-x.trap*9-x.side*3,1);
  m.pressure=clamp((98-m.hit)/35,0,1.3);
  m.line='read=poster:803 hit=false recent_puts=5 evicted_per_s='+m.evicted+' used_mib='+m.memory;
  m.normal='read=poster:101 hit=true';
  m.query='SELECT meta FROM posters WHERE id=?';
});
