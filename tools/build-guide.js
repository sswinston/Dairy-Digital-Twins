// 生成 Index 页(/guide/ 与 /zh/guide/):用浏览器逐页打开网站,把收进「?」的说明汇总成一页。
// 用法(仓库目录,需要 playwright):node tools/build-guide.js
const fs = require('fs'), path = require('path'), http = require('http')
const { chromium } = require('playwright')
const R = path.join(__dirname, '..'), O = 'https://aidairy.co.nz'
const TABS = ['home', 'fgmp', 'px', 'price', 'nz', 'farms', 'supply', 'config', 'network', 'path', 'demand', 'prod', 'inv', 'mrp', 'arch', 'fin', 'dash', 'scen']
const NAME = {
  en: { home: 'Home', fgmp: 'Farmgate forecast', px: 'Product prices', price: 'Price scenarios', nz: 'Dairy overview', farms: 'Farm map', supply: 'Milk supply & prices', config: 'Digital plant', network: 'Milk solids network', path: 'Stream return', demand: 'S&OP · Demand plan', prod: 'S&OP · Production plan', inv: 'S&OP · Inventory', mrp: 'S&OP · Materials plan', arch: 'S&OP · Architecture', fin: 'Accounting', dash: 'Reports', scen: 'Scenario comparison' },
  zh: { home: '首页', fgmp: '奶价预测', px: '产品价格', price: '价格情景', nz: '乳业总览', farms: '牧场分布', supply: '奶源与价格', config: '数位工厂', network: '乳固体网络', path: '收益排名', demand: 'S&OP · 需求计划', prod: 'S&OP · 生产计划', inv: 'S&OP · 库存', mrp: 'S&OP · 物料计划', arch: 'S&OP · 程序架构', fin: '财务', dash: '报表', scen: '方案对比' }
}
const TX = {
  en: { t: 'Index · Methods and notes', d: 'Every method, assumption and reading note behind the ? icons on Dairy Digital Twin, grouped by page.', lead: 'Every note behind the ? icons, grouped by page.', snap: d => `Figures inside the notes are a snapshot of the demo company on ${d}; the live pages have the latest.`, open: 'Open page', other: '中文', ol: 'zh-CN', home: 'Dairy Digital Twin', c: 'Contents' },
  zh: { t: 'Index · 算法与注释索引', d: '乳品数字孪生各页面「?」图标里的算法、假设与读图说明,按页面归类。', lead: '各页面「?」图标里的全部说明,按页面归类。', snap: d => `说明里的数字是 ${d} 演示企业的快照,最新数值以页面为准。`, open: '打开页面', other: 'EN', ol: 'en', home: '乳品数字孪生', c: '目录' }
}
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
;(async () => {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }
  const srv = http.createServer((q, r) => { let f = path.join(R, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d) }) })
  await new Promise(r => srv.listen(0, r))
  const base = 'http://localhost:' + srv.address().port, b = await chromium.launch(), date = new Date().toISOString().slice(0, 10)
  for (const L of ['en', 'zh']) {
    const pg = await b.newPage({ viewport: { width: 1366, height: 900 } }), secs = []
    await pg.goto(base + (L === 'zh' ? '/zh/' : '/')); await pg.waitForFunction(() => document.querySelector('#homeP3 #p3Svg'), null, { timeout: 60000 })
    for (const t of TABS) {
      await pg.evaluate(t => { const x = document.createElement('button'); x.dataset.tab = t; document.body.appendChild(x); x.click(); x.remove() }, t)
      await pg.waitForTimeout(1200)
      const seen = {}, n = []
      for (const x of await pg.evaluate(() => DDT_NOTES())) { if (!x.html || seen[x.html]) continue; seen[x.html] = 1; const p = n.find(y => y.h === x.h); p ? p.html += x.html : n.push(x) }
      if (n.length) secs.push([t, n])
    }
    await pg.close()
    const x = TX[L], pre = L === 'zh' ? '/zh' : '', url = `${O}${pre}/guide/`, N = NAME[L]
    const html = `<!DOCTYPE html>
<html lang="${L === 'zh' ? 'zh-CN' : 'en'}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${x.t} | Dairy Digital Twin</title>
<meta name="description" content="${x.d}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="en" href="${O}/guide/"><link rel="alternate" hreflang="zh-CN" href="${O}/zh/guide/"><link rel="alternate" hreflang="x-default" href="${O}/guide/">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><meta name="theme-color" content="#0b1214">
<link rel="stylesheet" href="/pages.css">
<style>.toc{display:flex;flex-wrap:wrap;gap:8px;margin:26px 0 0}.toc a{font-size:14px;text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:4px 13px}h2{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-top:52px;scroll-margin-top:16px}h2 a{font:400 14px var(--font);text-decoration:none;flex:none}details{border-top:1px solid var(--line);padding:11px 0}details:last-child{border-bottom:1px solid var(--line)}summary{cursor:pointer;color:#fff;font-weight:600;font-size:16px}details p,details ul{margin:10px 0 0;color:#c9d6d3;font-size:15.5px}.snap{font-size:14px;color:var(--mute)}</style>
</head>
<body>
<header class="top"><a class="brand" href="${pre}/">${x.home}</a><a class="lang" href="${L === 'zh' ? '' : '/zh'}/guide/" hreflang="${x.ol}" lang="${x.ol}">${x.other}</a></header>
<main>
<h1>${L === 'zh' ? 'Index' : 'Index'}</h1>
<p class="lead">${x.lead}</p>
<p class="snap">${x.snap(date)}</p>
<nav class="toc" aria-label="${x.c}">${secs.map(([t]) => `<a href="#${t}">${esc(N[t])}</a>`).join('')}</nav>
${secs.map(([t, n]) => `<section><h2 id="${t}">${esc(N[t])}<a href="${pre}/#${t}">${x.open} →</a></h2>
${n.map(y => `<details><summary>${esc(y.h || N[t])}</summary>${y.html}</details>`).join('\n')}</section>`).join('\n')}
</main>
<footer>© ${date.slice(0, 4)} Dairy Digital Twin</footer>
</body>
</html>
`
    const dir = path.join(R, L === 'zh' ? 'zh/guide' : 'guide'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'index.html'), html)
    console.log(L, secs.length + ' 个页面,' + secs.reduce((a, s) => a + s[1].length, 0) + ' 条说明', L === 'en' && /[\u3400-\u9fff]/.test(html.replace('>中文<', '><')) ? '注意:英文版里有中文 ' + html.replace('>中文<','').match(/.{0,40}[\u3400-\u9fff]+.{0,40}/g).slice(0,5).join(' ‖ ') : '')
  }
  await b.close(); srv.close()
})()
