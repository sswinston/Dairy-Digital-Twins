// Dairy Weekly Report 生成器:从每周价格与资讯数据生成周报(网页版 + 邮件版,中英文)
// 只用 Node 自带模块,网站构建和每周更新任务都能直接运行:
//   node report.js --data <含 prices.json / news.json 的目录> --fgmp <fgmp.json> --seed <report-seed.json> [--site <网站目录>] [--email <邮件输出目录>]
// 邮件版为表格排版 + 行内样式,图形用表格条形图(各邮箱都能显示),退订链接位置为 {{unsubscribe}}
'use strict'
const fs = require('fs'), path = require('path')
const SITE = 'https://aidairy.co.nz'
const FG_Y = { WMP: [1.80, 0], AMF: [0.083, 0], SMP: [0, 1.297], Butter: [0, 0.669], BMP: [0, 0.08] }   // 与平台一致:每 kgMS 产出 kg [全脂流, 脱脂流]
const COMS = ['WMP', 'SMP', 'Butter', 'AMF', 'BMP', 'Cheddar', 'Lactose', 'Whey', 'WPC', 'Casein']
const SRC = { gdt: ['GDT auction', 'GDT 拍卖'], nzx: ['SGX-NZX futures', 'SGX-NZX 期货'], usda: ['USDA Oceania / US', 'USDA 大洋洲/美国'], eu: ['Europe', '欧洲'], mmo: ['EU MMO', '欧盟 MMO'], eex: ['EEX', 'EEX'], clal: ['CLAL', 'CLAL'] }
const COM_N = { WMP: ['Whole milk powder', '全脂奶粉'], SMP: ['Skim milk powder', '脱脂奶粉'], Butter: ['Butter', '黄油'], AMF: ['Anhydrous milk fat', '无水奶油'], BMP: ['Buttermilk powder', '酪乳粉'], Cheddar: ['Cheddar', '切达奶酪'], Lactose: ['Lactose', '乳糖'], Whey: ['Whey powder', '乳清粉'], WPC: ['WPC 34%', '浓缩乳清蛋白 34%'], Casein: ['Acid casein', '酸酪蛋白'], WPC80: ['WPC 80%', '浓缩乳清蛋白 80%'], MPC: ['MPC', '浓缩乳蛋白'], Lactoferrin: ['Lactoferrin', '乳铁蛋白'] }
const CAT = { price: ['Prices and auctions', '价格与拍卖'], nz: ['New Zealand', '新西兰'], cn: ['China', '中国'], global: ['Global supply and demand', '全球供需'], co: ['Companies', '公司动态'] }
const MON = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], zh: ['1 月', '2 月', '3 月', '4 月', '5 月', '6 月', '7 月', '8 月', '9 月', '10 月', '11 月', '12 月'] }
const C = { ink: '#13201d', mute: '#5d6d69', line: '#dde4e2', soft: '#f3f6f5', ac: '#0e7c66', up: '#13795b', dn: '#b42318', bar: '#9fd9c9', page: '#e9eeec' }
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'PingFang SC','Microsoft YaHei',sans-serif"

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const fmt = (v, d) => v == null || isNaN(v) ? '–' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 })
const pct = v => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%'
const col = v => v > 0.05 ? C.up : v < -0.05 ? C.dn : C.mute
const dLong = (s, L) => { const [y, m, d] = s.split('-').map(Number); return L === 'zh' ? y + ' 年 ' + m + ' 月 ' + d + ' 日' : d + ' ' + ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1] + ' ' + y }
const dShort = (s, L) => { const [, m, d] = s.split('-').map(Number); return L === 'zh' ? m + '/' + d : d + ' ' + MON.en[m - 1] }
const isoWeek = s => { const d = new Date(s + 'T00:00:00Z'), day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day + 3); const y = d.getUTCFullYear(), f = new Date(Date.UTC(y, 0, 4)); return [y, 1 + Math.round(((d - f) / 864e5 - 3 + ((f.getUTCDay() + 6) % 7)) / 7)] }

// ---------- 数据整理 ----------
function analyse(prices, news, fg, seed) {
  const rows = prices.rows.slice().sort((a, b) => a[0] < b[0] ? -1 : 1)
  const asof = news.digest && news.digest.date || prices.asof
  // GDT:最近一场与上一场
  const gdt = rows.filter(r => r[1] === 'gdt'), days = [...new Set(gdt.map(r => r[0]))].sort()
  const d1 = days[days.length - 1], d0 = days[days.length - 2]
  const ev = (gdt.find(r => r[0] === d1 && /GDT\s*(\d+)/.test(r[4] || '')) || [])[4], evNo = ev ? +ev.match(/GDT\s*(\d+)/)[1] : null
  const gdtRows = COMS.map(k => { const a = gdt.find(r => r[0] === d1 && r[2] === k), b = gdt.filter(r => r[0] < d1 && r[2] === k).pop(); return a ? { k, v: a[3], p: b && b[3], ch: b ? (a[3] / b[3] - 1) * 100 : null, pd: b && b[0] } : null }).filter(Boolean)
  // 各来源最新价与上一期
  const GRP = { gdt: ['gdt'], nzx: ['nzx'], usda: ['usda'], eu: ['mmo', 'eex', 'clal'] }
  const cell = (k, ss) => ss.map(s => { const L = rows.filter(r => r[1] === s && r[2] === k); const a = L[L.length - 1], b = L[L.length - 2]; return a ? { s, v: a[3], d: a[0], ch: b ? (a[3] / b[3] - 1) * 100 : null } : null }).filter(Boolean).sort((x, y) => x.d < y.d ? 1 : -1)[0] || null
  const mon = COMS.map(k => ({ k, cells: Object.keys(GRP).map(g => { const c = cell(k, GRP[g]); return c ? Object.assign(c, { g }) : null }) })).filter(x => x.cells.some(Boolean))
  const srcUsed = Object.keys(GRP).filter(g => mon.some(x => x.cells.find(c => c && c.g === g)))
  const colDate = {}; srcUsed.forEach(g => { colDate[g] = mon.map(x => x.cells.find(c => c && c.g === g)).filter(Boolean).map(c => c.d).sort().pop() })
  // 期货曲线:行情月之后 6 个合约月
  const cv = prices.curve || null, cm = cv ? cv.asof.slice(0, 7) : null
  const months = cv ? Object.keys(cv.com.WMP || {}).filter(m => m > cm).sort().slice(0, 6) : []
  // 奶价:季内价格(已成交月取 GDT 月均,之后取期货),与平台公式一致
  const H = (seed.hist || []).concat(gdt)
  const y0 = +asof.slice(0, 4) - (+asof.slice(5, 7) < 6 ? 1 : 0)
  const season = y => { const out = {}; for (const k of Object.keys(FG_Y)) { const vals = []; for (let i = 0; i < 12; i++) { const m = new Date(Date.UTC(y, 8 + i, 1)).toISOString().slice(0, 7); const hv = H.filter(r => r[2] === k && r[0].slice(0, 7) === m).map(r => r[3]); if (hv.length) vals.push(hv.reduce((a, b) => a + b, 0) / hv.length); else if (cv && cv.com[k] && cv.com[k][m]) vals.push(cv.com[k][m]) } if (!vals.length) { const l = H.filter(r => r[2] === k).pop(); if (l) vals.push(l[3]) } out[k] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0 } return out }
  const F = fg.formula, est = p => Object.keys(FG_Y).reduce((a, k) => a + (F.wmpShare * FG_Y[k][0] + (1 - F.wmpShare) * FG_Y[k][1]) * p[k] / 1000, 0) * F.fx - F.cost
  const path0 = fg.current.path, fon = path0[path0.length - 1]
  const fc = fg.forecasters.filter(x => x.now && !x.stale).map(x => ({ n: x.name, v: x.now, d: x.date }))
  const fut = fg.futures && fg.futures.pts && fg.futures.pts[fg.futures.pts.length - 1]
  const seasonName = y0 + '/' + String(y0 + 1).slice(2)
  // 资讯:最近 10 天,按分类
  const cut = new Date(new Date(asof + 'T00:00:00Z') - 10 * 864e5).toISOString().slice(0, 10)
  const items = news.items.filter(x => x.date >= cut).sort((a, b) => a.date < b.date ? 1 : -1)
  return { asof, wk: isoWeek(asof), gdt: { d1, d0, evNo, rows: gdtRows }, mon, srcUsed, colDate, curve: cv, months, fg: { season: seasonName, fon, fc, fut, e1: est(season(y0)), e2: est(season(y0 + 1)), cons: fc.reduce((a, x) => a + x.v, 0) / (fc.length || 1) }, items, digest: news.digest }
}

// ---------- 版式小件(邮件安全:表格 + 行内样式) ----------
const td = (s, x) => '<td style="' + (x || '') + '">' + s + '</td>'
const H2 = (t, sub) => '<tr><td style="padding:30px 32px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-left:3px solid ' + C.ac + ';padding-left:12px"><div style="font:600 19px/1.3 ' + FONT + ';color:' + C.ink + '">' + t + '</div>' + (sub ? '<div style="font:13px/1.5 ' + FONT + ';color:' + C.mute + ';margin-top:2px">' + sub + '</div>' : '') + '</td></tr></table></td></tr>'
const TH = s => 'font:600 12px/1.4 ' + FONT + ';color:' + C.mute + ';padding:8px 8px;border-bottom:1px solid ' + C.ink + (s || '')
const TD = s => 'font:14px/1.45 ' + FONT + ';color:' + C.ink + ';padding:9px 8px;border-bottom:1px solid ' + C.line + (s || '')
// 以 0 为中线的涨跌条
const chgBar = (v, max) => { if (v == null) return ''; const w = Math.max(2, Math.round(Math.min(1, Math.abs(v) / max) * 60)), c = v >= 0 ? C.up : C.dn
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td width="60" align="right" style="padding:0">' + (v < 0 ? '<div style="height:8px;width:' + w + 'px;background:' + c + ';border-radius:4px 0 0 4px"></div>' : '') + '</td><td width="1" style="padding:0;background:' + C.mute + '"><div style="width:1px;height:14px"></div></td><td width="60" style="padding:0">' + (v >= 0 ? '<div style="height:8px;width:' + w + 'px;background:' + c + ';border-radius:0 4px 4px 0"></div>' : '') + '</td></tr></table>' }

function render(A, L) {
  const zh = L === 'zh', t = (e, z) => zh ? z : e, R = []
  const web = SITE + (zh ? '/zh' : '') + '/report/'
  // 抬头
  R.push('<tr><td style="padding:28px 32px 22px;background:' + C.ink + '"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td><div style="font:600 13px/1.4 ' + FONT + ';color:#5fe0c0">Dairy Digital Twin</div><div style="font:600 30px/1.15 ' + FONT + ';color:#ffffff;margin:6px 0 8px;letter-spacing:-0.01em">Dairy Weekly Report</div><div style="font:14px/1.5 ' + FONT + ';color:#b9c9c5">' + t('Week ' + A.wk[1] + ', ' + A.wk[0] + ' · ' + dLong(A.asof, 'en'), A.wk[0] + ' 年第 ' + A.wk[1] + ' 周 · ' + dLong(A.asof, 'zh')) + '</div></td></tr></table></td></tr>')
  // 本周要点
  const pts = (zh ? A.digest.points : A.digest.points_en) || []
  R.push(H2(t('Key takeaways', '本周要点')))
  R.push('<tr><td style="padding:4px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.soft + ';border-radius:10px">' + pts.map((p, i) => '<tr><td valign="top" style="padding:' + (i ? 10 : 16) + 'px 0 ' + (i === pts.length - 1 ? 16 : 0) + 'px 16px;font:600 14px/1.55 ' + FONT + ';color:' + C.ac + ';width:14px">•</td><td style="padding:' + (i ? 10 : 16) + 'px 18px ' + (i === pts.length - 1 ? 16 : 0) + 'px 8px;font:14px/1.6 ' + FONT + ';color:' + C.ink + '">' + esc(p) + '</td></tr>').join('') + '</table></td></tr>')
  // 市场看板(4 格)
  const g = k => A.gdt.rows.find(r => r.k === k), tile = (lab, val, sub, c) => '<td width="25%" valign="top" style="padding:14px 12px;border:1px solid ' + C.line + ';border-radius:8px"><div style="font:12px/1.4 ' + FONT + ';color:' + C.mute + '">' + lab + '</div><div style="font:600 22px/1.25 ' + FONT + ';color:' + C.ink + ';margin-top:4px">' + val + '</div><div style="font:600 12px/1.4 ' + FONT + ';color:' + (c || C.mute) + ';margin-top:2px">' + sub + '</div></td>'
  const tiles = ['WMP', 'SMP', 'Butter'].map(k => { const r = g(k); return r ? tile(t('GDT ' + k, 'GDT ' + COM_N[k][1]), 'US$' + fmt(r.v), pct(r.ch) + t(' vs last event', ' 较上场'), col(r.ch)) : '' }).join('<td width="8" style="padding:0"></td>')
  R.push(H2(t('Market dashboard', '市场看板'), t('GDT average winning prices, US$/t · farmgate milk price, NZ$/kgMS', 'GDT 平均中标价,美元/吨 · 农场奶价,新西兰元/kg 乳固体')))
  R.push('<tr><td style="padding:4px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + tiles + '<td width="8" style="padding:0"></td>' + tile(t('Fonterra forecast ' + A.fg.season, 'Fonterra ' + A.fg.season + ' 预测'), 'NZ$' + fmt(A.fg.fon[1], 2), t('Range ', '区间 ') + fmt(A.fg.fon[2], 2) + '–' + fmt(A.fg.fon[3], 2)) + '</tr></table></td></tr>')
  // GDT 结果
  const mx = Math.max(3, ...A.gdt.rows.map(r => Math.abs(r.ch || 0)))
  R.push(H2(t('GDT auction results', 'GDT 拍卖结果'), t('Event ' + (A.gdt.evNo || '') + ', ' + dLong(A.gdt.d1, 'en') + (A.gdt.d0 ? ', compared with the previous event on ' + dShort(A.gdt.d0, 'en') : ''), '第 ' + (A.gdt.evNo || '') + ' 场,' + dLong(A.gdt.d1, 'zh') + (A.gdt.d0 ? ',与 ' + dShort(A.gdt.d0, 'zh') + ' 上一场比较' : ''))))
  R.push('<tr><td style="padding:4px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + td(t('Product', '产品'), TH()) + td(t('US$/t', '美元/吨'), TH(';text-align:right')) + td(t('Previous', '上一场'), TH(';text-align:right')) + td(t('Change', '涨跌'), TH(';text-align:right')) + td('', TH(';width:124px')) + '</tr>' +
    A.gdt.rows.map(r => '<tr>' + td(esc(COM_N[r.k][zh ? 1 : 0]), TD()) + td(fmt(r.v), TD(';text-align:right;font-weight:600')) + td(fmt(r.p), TD(';text-align:right;color:' + C.mute)) + td(pct(r.ch), TD(';text-align:right;font-weight:600;color:' + col(r.ch))) + td(chgBar(r.ch, mx), TD(';padding:6px 0')) + '</tr>').join('') + '</table></td></tr>')
  // 奶价展望
  const F = A.fg, rowsF = [[t('Fonterra (official, midpoint)', 'Fonterra(官方中值)'), F.fon[1], F.fon[0], 1]].concat(F.fc.map(x => [x.n, x.v, x.d, 0]))
  if (F.fut) rowsF.push([t('SGX-NZX milk price futures', 'SGX-NZX 奶价期货'), F.fut[1], F.fut[0], 0])
  rowsF.push([t('Dairy Digital Twin model estimate', 'Dairy Digital Twin 模型估算'), F.e1, A.asof, 2])
  const lo = Math.floor(Math.min(...rowsF.map(r => r[1])) * 2) / 2 - 0.5, hi = Math.ceil(Math.max(...rowsF.map(r => r[1])) * 2) / 2 + 0.25
  const fBar = (v, k) => { const w = Math.max(4, Math.round((v - lo) / (hi - lo) * 150)); return '<div style="height:8px;width:' + w + 'px;background:' + (k === 1 ? C.ac : k === 2 ? C.ink : C.bar) + ';border-radius:4px"></div>' }
  R.push(H2(t('Farmgate milk price outlook, ' + F.season, F.season + ' 季农场奶价展望'), t('NZ$ per kg milk solids · bars start at NZ$' + fmt(lo, 2), '新西兰元/kg 乳固体 · 条形从 ' + fmt(lo, 2) + ' 起')))
  R.push('<tr><td style="padding:4px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + td(t('Forecaster', '预测方'), TH()) + td('NZ$/kgMS', TH(';text-align:right')) + td('', TH(';width:160px')) + td(t('As of', '日期'), TH(';text-align:right')) + '</tr>' +
    rowsF.map(r => '<tr>' + td(esc(r[0]), TD(r[3] ? ';font-weight:600' : '')) + td(fmt(r[1], 2), TD(';text-align:right;font-weight:600')) + td(fBar(r[1], r[3]), TD(';padding:6px 8px')) + td(dShort(r[2], L), TD(';text-align:right;color:' + C.mute)) + '</tr>').join('') + '</table></td></tr>')
  R.push('<tr><td style="padding:10px 32px 0;font:13px/1.6 ' + FONT + ';color:' + C.mute + '">' + t('Published forecasts average NZ$' + fmt(F.cons, 2) + '. The model estimate values the reference product basket at GDT prices for months already traded and SGX-NZX futures for the rest of the season; on the same basis next season (' + (+F.season.slice(0, 4) + 1) + '/' + String(+F.season.slice(0, 4) + 2).slice(2) + ') points to NZ$' + fmt(F.e2, 2) + '. Fonterra and bank figures are shown as last published.',
    '各机构预测平均 ' + fmt(F.cons, 2) + ' 新西兰元。模型估算按参考产品组合计价:已成交月份取 GDT 价格,其余月份取 SGX-NZX 期货;同口径下一季(' + (+F.season.slice(0, 4) + 1) + '/' + String(+F.season.slice(0, 4) + 2).slice(2) + ')约为 ' + fmt(F.e2, 2) + ' 新西兰元。Fonterra 与银行数字为最近一次公布值。') + '</td></tr>')
  // 大宗价格监测
  const srcs = A.srcUsed
  R.push(H2(t('Commodity price monitor', '大宗价格监测'), t('Latest price by source, US$/t, and change on the previous reading. Europe shows the most recent of EU MMO, EEX and CLAL.', '各来源最新价格,美元/吨,下方为较上一期涨跌。欧洲列取欧盟 MMO、EEX、CLAL 中最新的一个。')))
  R.push('<tr><td style="padding:4px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + td(t('Product', '产品'), TH()) + srcs.map(g => td(SRC[g][zh ? 1 : 0] + '<div style="font-weight:400">' + dShort(A.colDate[g], L) + '</div>', TH(';text-align:right;vertical-align:bottom'))).join('') + '</tr>' +
    A.mon.map(x => '<tr>' + td(esc(COM_N[x.k][zh ? 1 : 0]), TD()) + srcs.map(g => { const c = x.cells.find(c => c && c.g === g); return td(c ? '<div style="font-weight:600">' + fmt(c.v) + (g === 'eu' ? ' <span style="font-weight:400;font-size:11px;color:' + C.mute + '">' + SRC[c.s][zh ? 1 : 0] + '</span>' : '') + '</div><div style="font-size:12px;color:' + col(c.ch) + '">' + (c.ch == null ? t('new', '新') : pct(c.ch)) + (c.d !== A.colDate[g] ? ' · ' + dShort(c.d, L) : '') + '</div>' : '<span style="color:#b8c3c0">–</span>', TD(';text-align:right')) }).join('') + '</tr>').join('') + '</table></td></tr>')
  // 期货曲线
  if (A.months.length) {
    const ks = ['WMP', 'SMP', 'Butter', 'AMF'].filter(k => A.curve.com[k])
    R.push(H2(t('SGX-NZX futures curve', 'SGX-NZX 期货曲线'), t('Settlement or last trade by contract month, US$/t, as of ' + dLong(A.curve.asof, 'en'), '各合约月结算价或成交价,美元/吨,行情日 ' + dLong(A.curve.asof, 'zh'))))
    R.push('<tr><td style="padding:4px 32px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' + td(t('Product', '产品'), TH()) + A.months.map(m => td(MON[L][+m.slice(5) - 1] + (zh ? '' : ' ' + m.slice(2, 4)), TH(';text-align:right'))).join('') + '</tr>' +
      ks.map(k => { const v = A.months.map(m => A.curve.com[k][m]), mn = Math.min(...v), mxv = Math.max(...v)
        return '<tr>' + td(k, TD(';font-weight:600')) + v.map(x => td(fmt(x), TD(';text-align:right;' + (x === mxv && mxv !== mn ? 'color:' + C.up + ';font-weight:600' : x === mn && mxv !== mn ? 'color:' + C.dn + ';font-weight:600' : '')))).join('') + '</tr>' }).join('') + '</table></td></tr>')
    R.push('<tr><td style="padding:8px 32px 0;font:12px/1.5 ' + FONT + ';color:' + C.mute + '">' + t('Highest month in green, lowest in red.', '绿色为曲线最高月,红色为最低月。') + '</td></tr>')
  }
  // 行业要闻
  R.push(H2(t('Industry news', '行业要闻'), t('The week in dairy, grouped by region', '本周乳业要闻,按地区分组')))
  for (const c of Object.keys(CAT)) {
    const it = A.items.filter(x => x.cat === c).slice(0, 4); if (!it.length) continue
    R.push('<tr><td style="padding:12px 32px 2px;font:600 14px/1.4 ' + FONT + ';color:' + C.ac + '">' + CAT[c][zh ? 1 : 0] + '</td></tr>')
    R.push('<tr><td style="padding:0 32px">' + it.map(x => { const ti = zh ? x.title : (x.title_en || x.title), su = zh ? x.sum : (x.sum_en || x.sum), im = zh ? x.impact : x.impact_en
      return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid ' + C.line + '"><tr><td style="padding:10px 0"><a href="' + esc(x.url) + '" style="font:600 15px/1.45 ' + FONT + ';color:' + C.ink + ';text-decoration:none">' + esc(ti) + '</a><div style="font:14px/1.6 ' + FONT + ';color:#33433f;margin-top:3px">' + esc(su) + '</div><div style="font:12px/1.5 ' + FONT + ';color:' + C.mute + ';margin-top:4px">' + esc(zh ? x.src : (x.src_en || x.src)) + ' · ' + dShort(x.date, L) + (im ? ' · <span style="color:' + C.ac + ';font-weight:600">' + esc(im) + '</span>' : '') + '</div></td></tr></table>' }).join('') + '</td></tr>')
  }
  // 方法与免责
  R.push(H2(t('Method and sources', '方法与来源')))
  R.push('<tr><td style="padding:2px 32px 26px;font:13px/1.65 ' + FONT + ';color:' + C.mute + '">' + t('Prices come from public sources: Global Dairy Trade auction results, SGX-NZX dairy futures, USDA Dairy Market News and European market data; euro prices are converted at the ECB reference rate. News items are summarised from the linked original articles. The milk price estimate is a planning model, not an official forecast. This report is for information only and is not investment, trading or professional advice.',
    '价格来自公开来源:全球乳品贸易(GDT)拍卖结果、SGX-NZX 乳品期货、USDA 乳品市场新闻及欧洲市场数据;欧元价格按欧洲央行参考汇率换算。资讯摘要自所附原文链接。奶价估算为计划用模型,不是官方预测。本报告仅供参考,不构成投资、交易或专业建议。') + '</td></tr>')
  const body = R.join('\n')
  const foot = '<tr><td style="padding:20px 32px;background:' + C.soft + ';font:12px/1.6 ' + FONT + ';color:' + C.mute + '">' + t('You receive this email because you subscribed to the Dairy Weekly Report at aidairy.co.nz.', '您收到这封邮件,是因为您在 aidairy.co.nz 订阅了 Dairy Weekly Report。') + '<br><a href="' + web + '" style="color:' + C.ac + '">' + t('View in browser', '在浏览器中查看') + '</a> · <a href="{{ unsubscribe }}" style="color:' + C.ac + '">' + t('Unsubscribe', '退订') + '</a><br>Dairy Digital Twin · admin@aidairy.co.nz · Canterbury, New Zealand · © ' + A.asof.slice(0, 4) + ' ' + t('All rights reserved.', '版权所有。') + '</td></tr>'
  return { body, foot, title: 'Dairy Weekly Report · ' + t('Week ' + A.wk[1] + ', ' + A.wk[0], A.wk[0] + ' 年第 ' + A.wk[1] + ' 周'), pre: pts[0] || '' }
}

const sheet = (inner, w) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.page + '"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="' + w + '" cellpadding="0" cellspacing="0" style="width:100%;max-width:' + w + 'px;background:#ffffff;border-radius:12px;overflow:hidden">' + inner + '</table></td></tr></table>'

function emailHtml(r, L, A) {
  return '<!DOCTYPE html><html lang="' + (L === 'zh' ? 'zh-CN' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="robots" content="noindex"><meta name="dwr-date" content="' + A.asof + '"><meta name="dwr-subject" content="' + esc(r.title) + '"><meta name="dwr-preview" content="' + esc(r.pre.slice(0, 140)) + '"><title>' + esc(r.title) + '</title></head><body style="margin:0;padding:0;background:' + C.page + '"><div style="display:none;max-height:0;overflow:hidden">' + esc(r.pre) + '</div>' + sheet(r.body + r.foot, 680) + '</body></html>'
}

function webHtml(r, A, L, dated) {
  const zh = L === 'zh', self = SITE + (zh ? '/zh' : '') + '/report/' + (dated ? A.asof + '/' : ''), other = SITE + (zh ? '' : '/zh') + '/report/' + (dated ? A.asof + '/' : '')
  const desc = zh ? '乳品周报:最新 GDT 拍卖结果、新西兰农场奶价展望、大宗乳品价格与期货曲线、乳业要闻。' : 'Weekly dairy market report: latest GDT auction results, New Zealand farmgate milk price outlook, commodity prices and futures curve, and dairy industry news.'
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Report', name: r.title, datePublished: A.asof, inLanguage: zh ? 'zh-CN' : 'en', url: self, publisher: { '@type': 'Organization', name: 'Dairy Digital Twin', url: SITE + '/' }, description: desc }).replace(/</g, '\\u003c')
  return '<!DOCTYPE html><html lang="' + (zh ? 'zh-CN' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(r.title) + '</title><meta name="description" content="' + esc(desc) + '"><link rel="canonical" href="' + (dated ? self : SITE + (zh ? '/zh' : '') + '/report/' + A.asof + '/') + '">' +
    '<link rel="alternate" hreflang="en" href="' + (zh ? other : self) + '"><link rel="alternate" hreflang="zh-CN" href="' + (zh ? self : other) + '"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><meta name="theme-color" content="#0b1214">' +
    '<meta property="og:type" content="article"><meta property="og:title" content="' + esc(r.title) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:image" content="' + SITE + '/og-image.png"><meta property="og:url" content="' + self + '"><link rel="stylesheet" href="/pages.css"><script type="application/ld+json">' + ld + '</script></head><body>' +
    '<header class="top"><a class="brand" href="' + (zh ? '/zh/' : '/') + '">' + (zh ? '乳品数字孪生' : 'Dairy Digital Twin') + '</a><nav aria-label="' + (zh ? '周报' : 'Report') + '"><a href="' + (zh ? '/zh/' : '/') + '">' + (zh ? '平台首页' : 'Platform') + '</a><a href="' + (zh ? '/zh/' : '/') + '#subscribe">' + (zh ? '免费订阅' : 'Free Subscribe') + '</a></nav><a class="lang" href="' + other.replace(SITE, '') + '">' + (zh ? 'English' : '中文') + '</a></header>' +
    '<main class="report-main">' + sheet(r.body, 760) + '</main><footer><p>© ' + A.asof.slice(0, 4) + ' aidairy.co.nz · ' + (zh ? '版权所有,保留所有权利' : 'All rights reserved') + '</p></footer></body></html>'
}

function build(opt) {
  const J = f => JSON.parse(fs.readFileSync(f, 'utf8'))
  const A = analyse(J(path.join(opt.data, 'prices.json')), J(path.join(opt.data, 'news.json')), J(opt.fgmp), J(opt.seed)), out = { asof: A.asof, files: [] }
  for (const L of ['en', 'zh']) {
    const r = render(A, L)
    if (opt.email) { fs.mkdirSync(opt.email, { recursive: true }); const f = path.join(opt.email, 'dairy-weekly-report-' + A.asof + '-' + L + '.html'); fs.writeFileSync(f, emailHtml(r, L, A)); out.files.push(f) }
    // 网站上固定地址的邮件版(发送服务每周来取):/report/email-en.html、/report/email-zh.html
    if (opt.site) { const f = path.join(opt.site, 'report', 'email-' + L + '.html'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, emailHtml(r, L, A)); out.files.push(f) }
    if (opt.site) for (const dated of [false, true]) { const d = path.join(opt.site, L === 'zh' ? 'zh' : '', 'report', dated ? A.asof : ''); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'index.html'), webHtml(r, A, L, dated)); out.files.push(path.join(d, 'index.html')) }
  }
  out.A = A; return out
}
module.exports = { build, analyse }
if (require.main === module) {
  const a = process.argv.slice(2), g = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null }
  const o = build({ data: g('data') || 'data', fgmp: g('fgmp') || 'tools/fgmp.json', seed: g('seed') || 'tools/report-seed.json', site: g('site'), email: g('email') })
  console.log('Dairy Weekly Report ' + o.asof + '\n' + o.files.join('\n'))
}
