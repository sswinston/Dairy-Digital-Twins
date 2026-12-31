# Dairy Digital Twin · 正式网站(aidairy.co.nz)

这个仓库只放**已经打包好的网站**和**每周自动更新的数据**,不放源码。Cloudflare Pages 连着这个仓库,`main` 分支一有提交就自动发布。

```
index.html        网站本体(单文件,由开发环境打包后整份替换)
_headers          Cloudflare 响应头(data/ 下的文件不缓存)
data/news.json    资讯站:本周要点 + 资讯,中英双语(周更任务写入)
data/prices.json  价格:GDT / SGX-NZX / USDA 等新价格 + 期货曲线(周更任务写入)
tools/update.mjs  合并、校验、去重上面两个文件的小工具(只用 Node 自带模块)
```

Cloudflare Pages 设置:Framework preset = None,Build command 留空,Build output directory = `/`(仓库根目录),Production branch = `main`。

网页打开时读取 `data/news.json` 和 `data/prices.json` 并入内置数据:资讯站、首页价格卡片、产品价格页、价格情景的价格库和期货曲线都会显示新数据;读取失败时照常显示内置数据。英文界面显示资讯的 `title_en`、`sum_en` 等英文字段,没有时回退到中文。

## 每周更新(自动)

Claude 的定时任务「乳品价格与资讯周更」每周三新西兰时间 10:17 运行:抓取公开价格与过去 7 天资讯(不抓微信公众号)→ `node tools/update.mjs prices …` / `node tools/update.mjs news …` 合并(不合法整批拒绝)→ `node tools/update.mjs check` → 提交并推送到 `main`,Cloudflare 自动发布。

手工更新:改完 `data/*.json` 后运行 `node tools/update.mjs check`,再提交。

## 发布新版本网站

用新的 `index.html`、`zh/index.html` 整份替换后,依次运行:

```
node tools/patch-ui.mjs     # 接回页面整洁层(ui-tidy.js / ui-tidy.css)、去掉首页演示视频卡片、手机缩放倍数
node tools/build-guide.js   # 重新生成 Index 页 /guide/ 与 /zh/guide/(需要 playwright)
```

再提交。漏掉第一步,「?」说明、Index 入口和手机版数位工厂布局会消失。`data/` 下的数据不受影响。
