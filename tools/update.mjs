// 周更数据合并工具(网站 data/ 下的 news.json、prices.json)
// 用法:
//   node tools/update.mjs news   new-news.json     # {"digest":{"date","points":[],"points_en":[]},"items":[{id,date,src,cat,title,url,sum,tags,impact,src_en,title_en,sum_en,impact_en}]}
//      英文版网站显示 *_en 字段(没有时回退到中文);新资讯请同时写中英文
//   node tools/update.mjs prices new-prices.json   # {"rows":[["YYYY-MM-DD","gdt","WMP",4321,"备注"]],"curve":{"asof","src","com":{"WMP":{"2027-01":4300}}}}
//   node tools/update.mjs check                     # 只校验现有文件
// 规则:字段不合法的条目会被拒绝并打印原因(整批不写入);资讯按 id 去重(新的覆盖旧的),只保留最近 80 条;
//       价格按 日期+来源+品种 去重,不覆盖已有记录;每次写入 prices.json 时 rev +1(网页靠它把新价格并入各企业的价格库)。
import fs from 'node:fs'
import path from 'node:path'
const D = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data')
const NEWS = path.join(D, 'news.json'), PX = path.join(D, 'prices.json')
const SRC = ['gdt', 'nzx', 'usda', 'mmo', 'eex', 'clal']
const COM = ['WMP', 'SMP', 'Butter', 'AMF', 'BMP', 'Whey', 'WPC', 'WPC80', 'Lactose', 'Casein', 'MPC', 'Lactoferrin', 'Cheddar']
const CAT = ['price', 'nz', 'cn', 'global', 'co']
const DATE = /^\d{4}-\d{2}-\d{2}$/, today = new Date().toISOString().slice(0, 10)
const read = f => JSON.parse(fs.readFileSync(f, 'utf8'))
const write = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n')
const die = errs => { console.error('拒绝写入:\n - ' + errs.join('\n - ')); process.exit(1) }
const okDate = d => DATE.test(d || '') && d >= '2020-01-01' && d <= today

function checkItem(x, i) {
  const e = []
  if (!x || typeof x !== 'object') return ['第 ' + i + ' 条不是对象']
  if (!/^[\w.-]{3,60}$/.test(x.id || '')) e.push('第 ' + i + ' 条 id 不合法: ' + x.id)
  if (!okDate(x.date)) e.push('第 ' + i + ' 条日期不合法: ' + x.date)
  if (!CAT.includes(x.cat)) e.push('第 ' + i + ' 条分类不合法: ' + x.cat)
  for (const k of ['src', 'title', 'sum']) if (typeof x[k] !== 'string' || !x[k].trim() || x[k].length > (k === 'sum' ? 600 : 160)) e.push('第 ' + i + ' 条 ' + k + ' 缺失或过长')
  if (!/^https:\/\/[^\s"<>]+$/.test(x.url || '')) e.push('第 ' + i + ' 条链接必须是 https: ' + x.url)
  if (/mp\.weixin\.qq\.com/.test(x.url || '')) e.push('第 ' + i + ' 条来自微信公众号,不收录')
  for (const k of ['title_en', 'sum_en', 'src_en', 'impact_en']) if (x[k] != null && (typeof x[k] !== 'string' || x[k].length > (k === 'sum_en' ? 900 : 200) || /[\u3400-\u9fff]/.test(x[k]))) e.push('第 ' + i + ' 条 ' + k + ' 不合法(须为英文,长度有限)')
  if (x.tags && !Array.isArray(x.tags)) e.push('第 ' + i + ' 条 tags 必须是数组')
  return e
}
function checkRow(r, i) {
  const e = []
  if (!Array.isArray(r) || r.length < 4) return ['第 ' + i + ' 行格式应为 [日期, 来源, 品种, 价格, 备注]']
  if (!okDate(r[0])) e.push('第 ' + i + ' 行日期不合法: ' + r[0])
  if (!SRC.includes(r[1])) e.push('第 ' + i + ' 行来源不合法: ' + r[1])
  if (!COM.includes(r[2])) e.push('第 ' + i + ' 行品种不合法: ' + r[2])
  if (!(typeof r[3] === 'number' && r[3] >= 300 && r[3] <= 100000)) e.push('第 ' + i + ' 行价格不合理(USD/t): ' + r[3])
  return e
}
function checkCurve(c) {
  const e = []
  if (!c) return e
  if (!okDate(c.asof)) e.push('期货曲线 asof 不合法: ' + c.asof)
  if (!c.com || typeof c.com !== 'object') return e.concat('期货曲线缺 com')
  for (const [k, m] of Object.entries(c.com)) {
    if (!['WMP', 'SMP', 'Butter', 'AMF'].includes(k)) e.push('期货曲线品种不合法: ' + k)
    for (const [mk, v] of Object.entries(m || {})) if (!/^\d{4}-\d{2}$/.test(mk) || !(v >= 300 && v <= 100000)) e.push('期货曲线 ' + k + ' ' + mk + ' 不合法: ' + v)
  }
  return e
}
const [cmd, file] = process.argv.slice(2)
if (cmd === 'news') {
  const inp = read(file), cur = read(NEWS), errs = []
  ;(inp.items || []).forEach((x, i) => errs.push(...checkItem(x, i + 1)))
  if (inp.digest && (!okDate(inp.digest.date) || !Array.isArray(inp.digest.points) || !inp.digest.points.length)) errs.push('digest 需要 date 和非空 points')
  if (!(inp.items || []).length && !inp.digest) errs.push('没有任何新内容')
  if (errs.length) die(errs)
  const by = {}; cur.items.concat(inp.items || []).forEach(x => { by[x.id] = x })
  cur.items = Object.values(by).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 80)
  if (inp.digest && (!cur.digest || inp.digest.date >= cur.digest.date)) cur.digest = inp.digest
  cur.asof = today; write(NEWS, cur)
  console.log('资讯:新增/更新', (inp.items || []).length, '条,现有', cur.items.length, '条')
} else if (cmd === 'prices') {
  const inp = read(file), cur = read(PX), errs = []
  ;(inp.rows || []).forEach((r, i) => errs.push(...checkRow(r, i + 1)))
  errs.push(...checkCurve(inp.curve))
  if (errs.length) die(errs)
  let add = 0
  for (const r of inp.rows || []) if (!cur.rows.some(x => x[0] === r[0] && x[1] === r[1] && x[2] === r[2])) { cur.rows.push([r[0], r[1], r[2], Math.round(r[3]), String(r[4] || '').slice(0, 120)]); add++ }
  cur.rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1))
  if (inp.curve && (!cur.curve || inp.curve.asof >= cur.curve.asof)) cur.curve = inp.curve
  if (add || inp.curve) { cur.rev = (cur.rev || 0) + 1; cur.asof = today }
  write(PX, cur)
  console.log('价格:新增', add, '条,共', cur.rows.length, '条' + (inp.curve ? ',期货曲线 ' + inp.curve.asof : '') + ',rev', cur.rev)
} else if (cmd === 'check') {
  const n = read(NEWS), p = read(PX), errs = []
  n.items.forEach((x, i) => errs.push(...checkItem(x, i + 1))); p.rows.forEach((r, i) => errs.push(...checkRow(r, i + 1))); errs.push(...checkCurve(p.curve))
  if (errs.length) die(errs); console.log('校验通过:资讯', n.items.length, '条,价格', p.rows.length, '条')
} else { console.log('用法见文件开头注释'); process.exit(1) }
