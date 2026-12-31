// 把页面整洁层接到打包好的 index.html / zh/index.html(可重复运行,已接好的不会重复)。
// 每次用新打包的 index.html 覆盖后运行:node tools/patch-ui.mjs,再运行 node tools/build-guide.js 更新 Index 页。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
const R = path.join(path.dirname(new URL(import.meta.url).pathname), '..')
const ver = f => crypto.createHash('md5').update(fs.readFileSync(path.join(R, f))).digest('hex').slice(0, 8)
const TAG = `<link rel="stylesheet" href="/ui-tidy.css?v=${ver('ui-tidy.css')}"><script src="/ui-tidy.js?v=${ver('ui-tidy.js')}"></script>`
let bad = 0
for (const f of ['index.html', 'zh/index.html']) {
  const p = path.join(R, f); let s = fs.readFileSync(p, 'utf8')
  const rep = (name, from, to, done) => {
    if (s.includes(done)) return
    if (s.split(from).length !== 2) { console.error(`${f}: 找不到或不唯一 —— ${name}`); bad = 1; return }
    s = s.replace(from, () => to)
  }
  s = s.replace(/<link rel="stylesheet" href="\/ui-tidy\.css[^>]*><script src="\/ui-tidy\.js[^>]*><\/script>/, '')
  if (!s.includes('<body>')) { console.error(f + ': 没有 <body>'); bad = 1 } else s = s.replace('<body>', () => TAG + '\n<body>')
  // 首页「功能介绍 / Learn more」去掉演示视频卡片(/demo/ 页面保留)
  s = s.replace(/,\{"slug":"demo",[^}]*\}\]/, ']')
  // 首页数位工厂的缩放上限和步长交给 ui-tidy.js(手机竖屏 1–2 倍)
  // 缩放上限:打包时变量名会变(i/s…),按正则匹配
  if (!s.includes('DDT_P3.max(at)')) { const m = s.match(/Math\.max\((\w)\[2\]\/at,/g); if (!m || m.length !== 1) { console.error(`${f}: 找不到或不唯一 —— 缩放上限`); bad = 1 } else s = s.replace(/Math\.max\((\w)\[2\]\/at,/, (_, v) => `Math.max(${v}[2]/(window.DDT_P3?DDT_P3.max(at):at),`) }
  rep('缩放步长', 'p(e,"in"===t?.6:1/.6,', 'var k=window.DDT_P3?DDT_P3.step():.6;p(e,"in"===t?k:1/k,', 'DDT_P3.step()')
  rep('整座工厂视野', 't.hpZoom=function(t){', 't.hpFit=o;t.hpZoom=function(t){', 't.hpFit=o')
  // 打包后 CTX 未定义,「播放导览」会报错停在原地:首页用工厂上下文 Q,数位工厂页直接执行
  rep('播放导览', 'CTX((function(){', '(d("#homeP3 #p3Svg")?Q:function(t){return t()})((function(){', '?Q:function(t){return t()})((function(){')
  fs.writeFileSync(p, s); console.log('已处理', f)
}
process.exit(bad)
