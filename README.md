# Dairy Digital Twin · 正式网站

这个仓库只放**已经打包好的网站**和**每周自动更新的数据**,不放源码。Cloudflare Pages 连着这个仓库,`main` 分支一有提交就自动发布。

```
site/
  index.html        网站本体(单文件,由开发环境打包后整份替换)
  _headers          Cloudflare 响应头(data/ 下的文件不缓存)
  data/news.json    资讯站:本周要点 + 资讯(周更任务写入)
  data/prices.json  价格:GDT / NZX / USDA 等新价格 + SGX-NZX 期货曲线(周更任务写入)
tools/update.mjs    合并、校验、去重上面两个文件的小工具(只用 Node 自带模块)
```

## Cloudflare Pages 设置

| 项 | 值 |
|---|---|
| Framework preset | None |
| Build command | (留空) |
| Build output directory | `site` |
| Production branch | `main` |

网页打开时会读取同目录下的 `data/news.json` 和 `data/prices.json`,并入内置数据:资讯站、首页价格卡片、产品价格页、价格情景的价格库和期货曲线都会显示新数据。读取失败时照常显示内置数据。

## 每周更新(自动)

Claude 的定时任务「乳品价格与资讯周更」每周三新西兰时间 10:17 运行:

1. 从公开页面抓取 GDT、SGX-NZX 期货、USDA Dairy Market News 等价格和过去 7 天的乳业资讯(只用公开免费页面,不抓微信公众号);
2. 写成临时 JSON,用 `node tools/update.mjs prices …` / `node tools/update.mjs news …` 合并(字段不合法整批拒绝);
3. `node tools/update.mjs check` 通过后提交到 `main` 并推送,Cloudflare 自动发布。

手工更新也可以:改完 `site/data/*.json` 后运行 `node tools/update.mjs check`,再提交。

## 发布新版本网站

在开发环境打包后,用新的 `index.html` 整份替换 `site/index.html` 并提交。`site/data/` 下的数据不受影响。
