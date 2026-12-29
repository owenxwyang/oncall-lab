"""从已验收的本地读数、原始截图与模型生成说明及独立详解。"""
import base64, json, subprocess, sys, html, hashlib
from pathlib import Path
base=Path(__file__).resolve().parent
docs=base/'docs'
out=Path(sys.argv[1] if len(sys.argv)>1 else base/'dist').resolve()
evidence=Path(sys.argv[2] if len(sys.argv)>2 else base/'evidence').resolve()
escape=html.escape
theme=(docs/'theme.css').read_text(encoding='utf-8')
brand='<svg viewBox="0 0 36 36" aria-hidden="true"><g fill="#71e6c5"><path d="M1 7l11 3v3L1 16zm34 0-11 3v3l11 3zM18 1l6 6H12z"/><path d="M13 15h10l1 6-12 3zm-2 12 14-4 1 7H10zM6 32h24v2H6z"/></g><path fill="#fff" d="M15 9h6v4h-6z"/></svg>'
nav=[('index.html','进入演练'),('两分钟上手.html','上手指南'),('验收记录.html','验收记录'),('原理与简化说明.html','原理与边界')]
def page(name,title,body,prefix=''):
    links=''.join('<a href="'+prefix+fn+'"'+(' aria-current="page"' if fn==name else '')+'>'+label+'</a>' for fn,label in nav)
    body=body.replace('<a href="https://','<a rel="noopener noreferrer" target="_blank" href="https://')
    content=f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">
<title>{title} · 值班现场</title><style>{theme}</style></head><body>
<header id="top"><nav><strong>{brand}值班现场</strong>{links}</nav></header>
<main>{body}<footer><span>潮汐票务　/　离线教学演练</span><a href="#top">回到页首 ↑</a></footer></main></body></html>'''
    dest=out/name
    dest.parent.mkdir(exist_ok=True,parents=True)
    dest.write_text(content,encoding='utf-8')
    print(name,dest.stat().st_size)
def picture(name,caption):
    file=evidence/(name+'.png')
    data=base64.b64encode(file.read_bytes()).decode('ascii')
    return f'<figure><img alt="{escape(caption)}" src="data:image/png;base64,{data}"><figcaption>{caption}</figcaption></figure>'
def read(name):
    return json.loads((evidence/(name+'.json')).read_text(encoding='utf-8'))
def report():
    model=read('model-batch')
    play=read('browser-play')
    layout=read('browser-layout')
    interaction=read('browser-interaction')
    assert model['cases']==20 and model['paths']>=240 and model['random']>=2400
    assert [d['id'] for d in play['details']]==list(range(1,21))
    assert not any(layout[k] for k in ['issues','contrast','errors','external'])
    assert not any(s[k] for k in ['errors','external'] for s in [play,interaction])
    assert len(interaction['done'])>=9
    mem=play['memory']
    screens=layout['screens']
    digest=hashlib.sha256((out/'index.html').read_bytes()).hexdigest()
    if (evidence/'build-info.json').is_file():
        src=read('build-info')
        if src['sha256']!=digest: raise RuntimeError('留样与当前入口不符，请对当前版本重新验收')
    marks=''.join(f'<b><strong>{value}</strong>{label}</b>' for value,label in [
      ('20 / 20','浏览器交班'),(model['paths'],'固定路线'),(f"{model['random']:,}",'可变参数演练'),(len(layout['widths']),'测试宽度')])
    matrix=''.join(f'<tr><td>{i:02d} – {i+4:02d}</td><td>5 / 5</td><td>60 条</td><td>600 组</td></tr>' for i in [1,6,11,16])
    checks=''.join(f'<li>{escape(s)}</li>' for s in interaction['done'])
    widths='、'.join(f'{w} × {h}' for w,h in layout['widths'])
    memrows=''.join(f"<tr><td>{v['id']}</td><td>{v['documents']}</td><td>{v['nodes']}</td><td>{v['jsEventListeners']}</td><td>{v['usedSize']/1048576:.2f} MiB</td></tr>" for v in mem)
    return f'''<div class="hero"><span class="kicker">本地验收　/　无剧透</span><h1>从告警到交班的 20 关实测</h1>
<p>使用独立临时配置的无头浏览器打开本地 HTML。逐关查看读数、标记证据、选择假设、执行处置、观察恢复并提交。这里记录的是软件测试结果。界面内业务量、告警和请求都是虚构样本。</p>
<a href="index.html" class="cta">进入值班现场　→</a></div>
<div class="strip">{marks}</div>
<section><h2>交付版首屏</h2><p>无需安装和服务器。页面脚本、图形和模型全部内嵌，默认停在告警时刻。新配置第一屏可以直接标记证据。下列图片是本次浏览器实际截图，点击游戏中的图钉才会写入笔记。</p>
{picture('desktop','1440 × 900 · 开局即可对照业务信号、基线、变更和第一条现场记录。')}</section>
<section><h2>完整路线与失败条件</h2>
<p>每关在模型层分别验证常规胜利、替代方案、最短安全处置、错误干预后恢复，以及只猜原因、临时止损、错误处置不撤回、无动作、关闭入口、证据不足、用无效记录代替反证、选错假设。共 {model['paths']} 条。额外检查多次操作、超时、回退、重开、非法输入和相同种子重放。</p>
<table><thead><tr><th>事件</th><th>浏览器通关</th><th>固定路线</th><th>可变参数</th></tr></thead><tbody>{matrix}</tbody></table>
<p class="small">浏览器路径采用界面操作和 DOM 结果断言，使用鼠标、键盘与表单事件，未调用引擎捷径直接通关。浏览器关卡集与模型路线集分别记录。</p>
<p>批量检查 {model['frames']:,} 帧、{model['requests']:,} 个请求和 {model['treeSpans']:,} 个调用段。逐窗核对 ready、unacked、发布、重投与确认的数量关系。抽查请求树中的父子边界、相对起点、并行重叠、结束日志时间、耗时以及请求标识唯一性。</p>
{picture('recovery','恢复验证界面 · 手动确认前必须满足持续观察，界面包括受理、失败、延迟、临时措施和交班小结。')}</section>
<section><h2>真实交互检查</h2><ul>{checks}</ul>
{picture('query','本地只读查询面板 · 中文等价按钮与键盘补全。')}
<p>一次长时无头交互进程在第六组检查后提前退出，未计入通过结果。最终将交互验收拆成 5 个全新临时配置，重新执行并核对以上 10 项。20 关连续交班另用一个独立配置完成。</p>
<p>还在第 4、11 关中途刷新并核对已标记记录。在独立临时目录中实际写出并重新读取备份，测试了文件损坏、存储接口不可访问和关闭入口造成的空窗。</p>
</section>
<section><h2>窗口尺寸与可读性</h2>
<p>{widths}。总计 {len(screens)} 个视图状态，检查页面横向溢出、可见控件内容宽度以及坐标标签重合。对 {sum(v['targets'] for v in screens):,} 个可见文字样本按 CSS 前景与纯色底的相对亮度对比计算，普通文字阈值 4.5，大号文字阈值 3。最低测得 {min(v['min'] for v in screens):.2f}。检测范围不含背景插画、原生控件和禁用状态，未开展完整无障碍认证。</p>
<p>修正了窄屏底栏遮挡、引导文字被弹层样式覆盖、次要分隔符过淡、时间轴省略秒、跨实例切换意外丢失筛选的问题。图中为复验后的版本。</p>
<div class="twin">{picture('mobile','390 × 844 · 八个面板和固定操作栏。')}{picture('mobile-note','同一宽度 · 调查笔记与模式切换。')}</div>
{picture('compact','1024 × 768 · 小尺寸桌面窗口保留双栏。')}</section>
<section><h2>连续多局与离线边界</h2>
<p>在同一浏览器配置和标签页连续走完 20 关，包含两次刷新和本机成绩积累。每四关回到工作台，在浏览器回收可回收对象后读取以下快照。保留进度和历史会占用一定空间，单次序列不足以证明任意长时间运行都没有资源增长。</p>
<div class="scroll"><table><thead><tr><th>已完成</th><th>文档</th><th>DOM 节点</th><th>监听器</th><th>已用 JS 堆</th></tr></thead><tbody>{memrows}</tbody></table></div>
<p>经浏览器离线条件和页面级网络事件检查，游戏没有发出外部资源请求。三套网页验收均未记录页面异常。静态检查确认主入口只有一个内联脚本，策略禁止外部连接，页面没有远端资源、外部调用或宿主系统接口。</p>
<h3>本次适用范围</h3>
<p>macOS · {escape(play['version'])} 无头模式 · Node.js {escape(model['engine'])} · Python 3.9.6。未在 Safari、Firefox、真机手机或屏幕阅读器中实测。窄屏是桌面浏览器的视口模拟。不同浏览器对本地文件存档的策略可能不同，换位置前请先手动导出。</p>
<p>这是确定性教学仿真。小结只检查非空白长度，诊断由结构化假设、证据来源、反证、操作与连续恢复共同判定。没有连接真实服务，也没有对真实生产故障做效果验证。</p>
<p class="small">入口 SHA-256　<code>{digest}</code></p>
</section><div class="tip">完整源码包附有构建脚本、测试、原始验收数据和示例存档。需要对照答案时再打开 <a href="解答/逐关详解.html">独立的逐关详解（含剧透）</a>。</div>'''
def answers():
    data=json.loads(subprocess.check_output(['node',str(docs/'answers.cjs')],cwd=base))
    body='''<div class="hero"><span class="kicker">含剧透　/　教师用参考</span><h1>逐关证据链与处置路径</h1>
<p>每关给出一组经过验证的证据、反证和操作顺序。先独立交班，再点开相应编号。读数来自默认种子的告警采样，重开时如果换了种子，数值和选项顺序会不同。</p></div>
<section><h2>如何复现</h2><p>默认所有路由组、近五分钟。按标明的面板点击图钉。日志优先筛选 WARN 并查看字段，正常对照选 INFO。调用链选异常请求并标记关键子段。第 18 关异常取 C 组，正常对照取 A 组。复合事故的两条直接证据都要保留。</p>
<p>建议先演练带止损的路线。每关的短路径假设尚未执行其他操作，采用能立即进入的安全变更。处置时间可能和实际恢复时间不同，始终以验证面板为准。手动确认后填写自己的小结并提交。</p></section><section>'''
    for a in data:
        facts=''.join(f'''<p><b class="{'counter' if v['against'] else ''}">{"反证" if v['against'] else "证据"} · {escape(v["panel"])} / {escape(v["name"])}</b><br>{escape(v["value"])}<small>{escape(v["details"])}</small></p>''' for v in a['evidence'])
        actions=' → '.join([a['hold'],a['fix']]+([a['alt']] if a['id']==20 else [])+['撤回「'+a['hold']+'」'])
        alt=('保持隔离时可交换两项持久修复的顺序。' if a['id']==20 else '另一条持久处置路径为「'+a['alt']+'」。')
        s=a['healthy']
        body+=f'''<details><summary>{a['id']:02d}　{escape(a['title'])}</summary>
        <p class="small">{a['tier']}　/　{a['topic']}　/　种子 {a['seed']}　/　<code>{a['route']}</code></p>
        <h3>判断与机制</h3><p><b>{'　＋　'.join(a['answer'])}</b></p><p>{a['why']}</p>
        <div class="evidence">{facts}</div>
        <h3>可复现的保护路线</h3><p>{actions}。继续推进 {(a['steps']-a['since'])*15} 秒，其中需要连续稳定 {a['observe']} 秒。确认时全局失败率 {s['err']}%，P95 为 {s['p95']} ms。</p>
        <p>短路径从 {a['short']} 开始，等待达标再观察。{alt}</p>
        <h3>容易误选的动作 · {a['wrong']}</h3><p>{a['trap']}</p>
        <h3>改进建议</h3><p>{a['lesson']}</p><p class="small">技术依据见 <a href="../原理与简化说明.html">原理与边界</a>　{' / '.join(a['refs'])}</p>
        </details>'''
    return body+'</section>'
if __name__=='__main__':
    page('两分钟上手.html','两分钟上手',(docs/'guide.html').read_text(encoding='utf-8'))
    page('原理与简化说明.html','原理与简化说明',(docs/'principles.html').read_text(encoding='utf-8')+(docs/'scoring.html').read_text(encoding='utf-8'))
    page('解答/逐关详解.html','逐关详解',answers(),'../')
    page('验收记录.html','无剧透验收记录',report())
