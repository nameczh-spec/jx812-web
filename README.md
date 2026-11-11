# 鲸析 · 网页版

桌面版（PySide6）「鲸析」的**纯前端复刻**：手机、平板、电脑浏览器打开同一个网址即可使用。
零依赖、零构建、不引外部 CDN；数据随仓库发布，全部统计在浏览器本地完成，不上传任何内容。

## 直接开始

在线：开启 GitHub Pages 后访问仓库给出的 `https://<用户名>.github.io/<仓库名>/`。

本地预览（数据用 fetch 加载，不能双击 `index.html`）：

```bash
cd jingxi-web
python -m http.server 8000
# 打开 http://localhost:8000
```

手机上首次联网打开后，用浏览器的「添加到主屏幕」即可当 App 用；Service Worker 会缓存首屏资源，
之后离线也能浏览已缓存的科目。站点图标是矢量 SVG（仓库只放纯文本资源），Chrome 的「安装应用」
提示在部分版本可能不显示自定义图标，但添加到主屏幕与离线浏览不受影响。

## 功能（7 板块 / 19 页）

| 板块 | 页面 |
|---|---|
| 真题分析 | 章节浏览 · 年份真题 · 检索筛选 · 相似题拓展 |
| **学习** | **复习计划（间隔重复）· 练习模式（掌握度 / 正确率趋势）** |
| 命题分析 | 出题频率 · 命题趋势 · 考点热力图 · 可视化报表 |
| 数据管理 | 科目大纲管理 · 资料数据导入 · 模板与规范 · 数据校验日志 · 修改记录 · 考点清单导出 |
| 社区 | 题库与扩展市场（只读清单） |
| AI 助手 | AI 中心（离线学习报告） |
| 设置 | 通用 / 科目与数据 / **数据保险** / 插件 / 脚本 / 符号库 / 帮助 / 诊断 / 关于 |

### 学习板块（借鉴 Anki / FSRS 与 local-first 题库）

- **复习计划**：收藏、错题、笔记、练习答错的题自动进入卡组；按「阶梯间隔 + 难度系数」排下次复习，
  自评忘记 / 模糊 / 记得后自动改期。展示待复习、已掌握、连续天数与未来 7 天到期分布。纯离线，
  不需要 FSRS 那种上千次复习才能个性化的模型参数。
- **练习模式**：按数据里**实际存在的维度**动态生成筛选器，随机抽题（没练过的优先），
  揭晓答案后自评「会 / 不会」；按任意维度算掌握度（掌握 / 巩固 / 薄弱）与近 14 天正确率趋势。
- 两页都支持键盘：`空格` 揭晓、`1/2/3` 复习自评、`1/3` 练习自评、`→` 跳过。

### 数据保险（借鉴 CachePad / StackEdit++ 等 local-first 实践）

`localStorage` 是主状态，另外叠了三层保护：

1. **一键备份 / 恢复**：设置 →「数据保险」或「考点清单导出」导出完整 `.json`
   （含 `app / version / exportedAt / state`），可「合并」或「覆盖」恢复，跨设备迁移靠它。
2. **IndexedDB 镜像**：每次保存异步写一份；若浏览器清掉 `localStorage` 但镜像还在，
   下次打开自动找回。`visibilitychange → hidden` 时强制落盘（移动端 `beforeunload` 不可靠）。
3. **持久化授权与多标签同步**：`navigator.storage.persist()` 申请免自动清理；
   `BroadcastChannel` 让同一浏览器多个标签页状态一致。

> 你的收藏 / 错题 / 笔记 / 修改层 / 复习卡 / 练习记录**只在这台设备的浏览器里**，
> 不进仓库、不上传、不跨设备自动同步。清站点数据或换手机前请先导出备份。

### 自适应与无障碍

不是「手机 / 平板 / 桌面」三档硬切，而是连续流式：`auto-fit/minmax` 栅格、阅读字号令牌 `--fs`、
`overflow-wrap:anywhere`、容器查询（卡片按自身宽度调整，分屏/嵌入也成立）、
44px 触摸目标、键盘 `:focus-visible` 描边、`100dvh`、
`env(safe-area-inset-bottom)`、320px 超窄屏、横屏矮屏、超宽屏、折叠屏铰链避让、
`prefers-reduced-motion` / `prefers-contrast`。

**通用性**：科目、年份、题型、章节、考点与自定义字段全部运行时从数据动态发现，
没有任何写死的具体科目逻辑。科目目录可加任意多个，字段未知的原样保留。
学习板块的筛选维度同样由 `js/viz.js` 的 `profile()` 现场发现。

## 与桌面版的边界

静态网页没有服务端，以下属于桌面版本机能力，网页版只做只读清单或明确说明，
不会假装能用：Python 插件 / 脚本执行、在线 AI 对话与联网找题、语音听写、截图提问、
社区包下载安装。其余浏览、检索、统计、选图、校验、导入、编辑层、导出均在浏览器内完成。

跨页面能力：题目详情（块级渲染、答案揭晓、收藏、错题、笔记、本地编辑层）、
双主题、字号、科目切换、CSV/JSON/PNG/SVG/HTML 导出、PWA 离线、纯 SVG 图表自动选型。

## 目录

```
index.html              外壳
css/app.css             响应式、浅/深主题、容器查询
js/                     数据门面 / 统计 / 选图 / SVG 图表 / 块渲染 / 19 页 / 路由
  review.js             间隔重复排期（纯逻辑）
  practice.js           练习记录与掌握度（纯逻辑）
  backup.js             备份恢复 / IndexedDB 镜像 / 持久化 / 多标签同步
  pages_study.js        学习板块 2 页 + 数据保险动作
data/subjects.json      科目索引
data/subjects/_812/     812 统计学概论：questions.json（167 题）+ outline.json + viz.json
data/templates/         4 个导入模板
data/extensions.json    插件 / 脚本只读清单
data/symbols.json       符号库
data/community-index.json 本机源清单
docs/                   7 份对外规范 + 网页版使用说明
assets/                 PWA 矢量图标
sw.js / manifest.*      离线缓存与安装
.nojekyll               让 GitHub Pages 原样发布静态文件
robots.txt              禁止搜索引擎收录
.gitignore              凭据防呆（data/secrets/ 等永不入库）
```

## 想加自己的科目

- 临时（只在这台设备）：设置页「资料数据导入」导入 JSON / CSV，会生成浏览器本地科目。
- 所有设备都能用：把 `questions.json`（可选 `outline.json` / `viz.json`）放进
  `data/subjects/<科目 id>/`，并在 `data/subjects.json` 里加一条
  `{"subject_id": "...", "name": "..."}`，提交即可；页面不需要改一行代码。

字段规范见 `docs/题目数据导入规范.md`，选图规则见 `docs/可视化规范.md`
（网页版把 `core/viz.py` 的规则等价移植到了 `js/viz.js`）。

## 隐私与密钥

GitHub Free 只有在**公开仓库**才能启用 Pages，所以仓库本身是公开的。
站点加了 `noindex` 且不做任何宣传，网址只有持有者知道；但请**不要**把私密资料提交进来。

- **本仓库不含任何 API 密钥、token 或凭据**。桌面版 `data/secrets/ai_keys.json` 属于本机环境，
  网页版从不读取、从不复制；`.gitignore` 也做了防呆。网页版「AI 中心」是纯离线的规则报告，
  不调用任何模型。
- 页面没有统计脚本、没有第三方请求、没有后端接口；学习记录全部留在本机浏览器。
- `robots.txt` 与 `<meta name="robots" content="noindex,nofollow,noarchive">` 禁止收录。

## 开启 GitHub Pages（一次性）

仓库 → Settings → Pages → Build and deployment → Source 选 **Deploy from a branch**
→ Branch 选 `main` / `root` → Save。约 1 分钟后即可用给出的网址访问。
若发布源在 `docs/`，把本站文件放到该目录，或改用 GitHub Actions 部署。
