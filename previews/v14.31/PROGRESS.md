# V14.31 实现进度（对照需求规范）

分支：`feature/weather-clarity-v14-31`，基线 `v14.30`（`d28a743`）。

## 状态总览

| 章节 | 内容 | 状态 |
| --- | --- | --- |
| 二 | 三路降水信号解耦（数据层） | 完成 |
| 三 | 背景 / 天空 / 天际线 / 雨雪动画 | 完成（含整窗画布与浅色夜间天空） |
| 四 | 左栏信息层级、角色标签、紧凑指标行、异常两态 | 完成 |
| 五 | 日历双态、角标、去格内天气、月历标题、底部宜忌 | 完成 |
| 六 | 测试矩阵、适配、类型检查、前端构建 | 完成 |
| 六 | Rust `cargo test` / Windows x64 安装包与 Release 验收 | 完成（GitHub Actions 运行 49459823255，Release `v14.31`） |

---

## 二、数据层：三路降水信号解耦（已提交 `b55522d`）

- `src/weather/currentRain.ts`：`observed` / `nowcast` / `nearby` 互不覆盖；`code`/`label`/`scene` 只来自实况 `forecast.current.weather_code`；`active` 仅在实况本身为雨/雷暴/雪时为 true。
- `src/weather/selectedForecast.ts`、`src/weather/calendarWeather.ts`：今日只认实况，非今日用当日预报。
- 新增 `src/weather/rainSummary.ts`：把左栏唯一降水结论抽成纯函数（实况 > 本地短时预报 > 周边雷达 > 干燥）。

## 三、背景与天空

- `src/components/calendar/cityRenderer.ts` 重写：
  - 画布改为 **整窗 776×596** 逻辑坐标；左栏（x 10–262）直接透出场景，日历列由 CSS 磨砂遮挡。
  - **上海**（静安大宁 `31.29,121.45` 与 宝山宝安公路 `31.37,121.43`）共用同一比例陆家嘴剪影：东方明珠 / 金茂 / 环球金融中心（evenodd 风洞）/ 上海中心；建筑在 **228–258px** 横向渐隐（左栏右缘），底部随雾渐淡。
  - **商丘**（`33.9–34.9, 115.1–116.2`）：商丘古城南门（拱阳门）**重檐歇山顶城楼 + 垛口城墙 + 拱券门洞**，静态；城楼高约 113px，低对比，夜间仅少量暖灯。
  - **其他城市**：通用低层城镇剪影（坡屋顶、低层楼、树带）。
  - **浅色夜间天空**：顶部 34% 低饱和暮蓝渐变（`#5c728f → #7c93b0 → #9fb1c6`）再过渡到 `#d6e0ea / #f0f4f7`，不整窗变黑；晴夜有月牙 + 微星；雾夜冷灰蓝柔雾；雨夜冷银雨丝（`194,208,224`），白天雨丝冷灰蓝（`82,106,134`）；左侧用柔和径向白光提亮文字区，不出现硬边矩形。
  - 云、雾、雨、雪铺满整窗（雨雪在日历侧减弱、左侧更可辨）；闪电、台风风线保留；动画强度仍由 `motionLevels` 控制；`prefers-reduced-motion` 走静态。
- `src/weather/sky.ts`：`Sky` 新增 `shangqiu`，`shanghai` 语义不变；`blendSky` 自动插值。
- `src/components/calendar/CitySky.tsx`：画布按整窗 776×596 与 DPR 建缓冲区。
- `src/components/calendar/subs/calendarV1431.css`（新文件，在 `CalendarView` 中最后引入，统一挂在 `[data-v1431]` 下）：
  - 画布 `inset:0 / 100%×100%`、清除旧的左上角 300×144 遮罩；
  - 日历列磨砂底 `rgba(250,252,253,.5) → .7` + `blur(10px)`；
  - 夜间标题条浅雾；`data-weather-scene="neutral"` 时使用中性浅灰渐变底（异常态不套夜空）。

## 四、左栏

- **地点行**（`CalendarWeatherHero.tsx` + `CalendarWeather.tsx`）：
  - 独立定位 SVG（`cw-place-pin`，不再与顶部置顶图标同形）+ 用户自定义角色标签 `cw-role-tag` + 地点名下拉（选项也带角色前缀）+ 自绘下拉箭头。
  - 去掉常驻「天气」字样；右侧 `wh-badge` 仅在有状态时显示：`更新失败` / `数据已过期` / `历史日期` / `M月D日预报`。
- **角色标签（不写死）**：
  - Rust `Location` 新增 `#[serde(default)] pub role: String`（`src-tauri/src/weather.rs`），校验 ≤ 8 字。
  - 新默认地点名：`静安大宁`、`宝山宝安公路`、`商丘梁园`，`role` 留空（未填不显示，由用户在设置中填写）。
  - `upgrade_place_roles`：旧默认名 `公司 · 静安` / `宿舍 · 宝山` / `老家 · 梁园` 自动拆成 role + 名称（`梁园` → `商丘梁园`），自定义名称不动；改动时沿用 `weather-v14.before-three-places.json` 备份。
  - 设置面板新增「角色（可选）」输入（maxLength 8，placeholder `如 宿舍 / 公司`）。
- **主实况**：保留温度 / 天气 / 体感 / 高低温；重复的实况更新时间仍只在底部出现。
- **降水结论**：`rainSummary()` 输出唯一结论块 `.cw-rain-block`：
  - `本地实况 · 当前小雨`（附「短时预报：预计持续至约 HH:MM」）
  - `本地预报 · 预计未来 1 小时有雨`（注明实况为阴与时段）
  - `附近雷达有雨带` 中性蓝灰 + 「当前位置暂未监测到降雨；是否移来及到达时间仍需观察」；仅 `etaCertain` 时升琥珀色并写「预计 HH:MM 前后影响本地」
  - 干燥走 `panelDetails` 结论
- **小时预报**：保留 6 列、气温曲线与缺失断开；`.cw-glance-forecast` 弹性高度。
- **AQI / 风况**：合并为 `.cw-metrics` 紧凑单行：`AQI 76 良 | 东北风 2 级 | UV 1 最弱`，保留 AQI 分色与 UV 分色；AQI 超标（light 及以上）与大风（high）加底色强化，中等以上 UV 加色块。
- **异常两态**（`src/weather/weatherErrors.ts`）：
  - 分类：和风 Key/Host 无效、请求超限、网络/超时、未选择有效地点、服务异常、未知。
  - 有缓存：顶部 `.cw-failure-bar`「更新失败，当前显示 HH:MM 的数据」+ 重试 + 天气设置；Hero 与数据区灰显去饱和；「数据状态」行不再重复报同一条。
  - 无缓存：折叠 AQI/风况/小时区，只显示 `.cw-failure-card`（原因 + 建议 + 重试 / 天气设置）；未配置和风时展示引导配置卡片。
- **底部**：数据源 + 获取年龄 + 刷新按钮保留。

## 五、日历

- 今天：实心 `var(--accent)` + 白字 + 轻投影；选中（非今天）：透明底 + 2px 强调色描边（双态）。
- 去掉格内天气图标与高低温（`CalendarMonthGrid.tsx`），天气只保留在 `title` 悬停提示；去掉「今」角标（以实心态表达今天）。
- `休`（蓝绿）/ `班`（砖红）低饱和角标移到格右上角；格子本身不再整格染色；节气/节日日期只保留字色强调。
- 固定 6 行 42 格；非本月 `opacity: .42`；月历标题 `18px × --reading`。
- 底部：文字对比度 `#4f6678`；宜/忌 15×15 低饱和色标（绿 / 砖红）；宜忌文字支持 **悬停 + 点击** 查看完整列表（antd Tooltip `trigger={['hover','click']}`）；假期倒计时仅在 ≤15 天时突出（`data-near`），否则弱化显示。

## 六、测试与验证

- 新增/更新测试：
  - `tests/current-rain.test.mjs`（7 项，三路信号）
  - `tests/weather-errors.test.mjs`（3 项，错误分类 + 两种异常态）
  - `tests/rain-summary.test.mjs`（4 项，降水结论优先级、动画只由实况触发、三类城市剪影选择）
  - `tests/v1431-layout.test.mjs`（5 项，整窗画布/磨砂/剪影/夜间色彩/左栏与日历/底部契约）
  - `tests/selected-date.test.mjs` 更新
- 全套 `node --experimental-strip-types --test tests/*.test.mjs`：**97 / 97 通过**。
- `npx tsc --noEmit`：通过。
- `npm run build`（tsc + vite build）：通过；产物 CSS 中 V14.31 规则位于旧样式之后。
- 视觉核对：用真实 `cityRenderer.ts` + `sky.ts` 编译产物在 776×596 页面截图核对 13 个状态（见 `previews/v14.31/scene-checks/`）：雾 / 夜 / 雨 / 雨夜 / 雾夜 / 多云 / 通用城镇 / 周边有雨 / 周边 ETA / 缓存失败 / 无缓存失败等；确认无矩形硬边、文字可读、雨丝可辨、商丘城楼不再压住正文。

## 构建、发布与验收（已完成）

- 本机缺少 MSVC 链接器与 Windows SDK，Rust `cargo test` 与 `tauri build` 无法在本地运行；沿用 V14.30 的发布方式，由 GitHub Actions 的 `windows-latest` 运行器构建并发布。
- 新增工作流 `.github/workflows/build-weather-clarity-v14-31.yml`（提交 `c748a2a`）：
  - `build-windows`：`pnpm install --frozen-lockfile` → 前端 97 项测试 → `pnpm build` → `cargo test --release --lib weather::`（含新增 `legacy_combined_names_are_split_into_role_and_place`）、`taskbar_popup::tests`、`popup_` → `pnpm tauri build --bundles nsis` → 校验安装包体积/PE 头/内部版本 `1.1.31` 与前端产物无 32 位十六进制密钥样式 → 上传 artifact。
  - `publish-windows`：校验 `SHA256SUMS.txt` 与 `BUILD.txt` 后 `gh release create v14.31`。
- `src-tauri/tauri.conf.json` 版本 `1.1.30 → 1.1.31`（应用名、identifier 不变，可覆盖升级并保留设置）；新增 `INSTALL-V14.31.md`。
- Actions 运行 49459823255（2026-12-15）：`build-windows` 与 `publish-windows` 全部步骤成功，耗时约 6 分半。
- Release `v14.31`（目标提交 `c748a2a`，非草稿）资产：`DesktopCalendar-V14.31-Setup-x64.exe`（1,718,239 字节）、`SHA256SUMS.txt`、`BUILD.txt`、`INSTALL-V14.31.md`、`THIRD_PARTY_WEATHER.md`。
- 本地复核：下载安装包后 `sha256sum` 为 `e37858d7bcd57a6f8eb60c10229ee2f89d3ec275811eb57795d63c83b27288af`，与资产 `SHA256SUMS.txt` 完全一致；文件头 `4D 5A`（MZ），与 V14.30 安装包体积（1,713,608 字节）同量级。
- 下载地址：https://github.com/a-31415926/desktop-calendar/releases/download/v14.31/DesktopCalendar-V14.31-Setup-x64.exe
- 说明：未在本机执行静默安装（避免改动本机已装应用与注册表）；安装/覆盖升级由用户在本机运行安装包完成。

## 仍未接入

- `nearbyRain` 的 Rust 侧数据源尚未接入（当前始终缺省；`rainNow.nearby` 为 null 时不显示周边行，符合“服务未提供≠周边无雨”）。

## V14.32 小雨节奏修正（2026-12-15）

- 反馈：整窗场景下小雨雨丝下落太快。原因：`precipitationMotion().seconds` 仍是按旧 300×144 小区域调的（小雨 0.9s / 阵雨 0.68s / 中雨 0.62s / 大雨 0.44s）；铺满 776×596 后整窗穿越时间不变但视觉速度明显变快。
- 修复（`src/weather/model.ts`）：整窗穿越时间改为 小雨 **2.2s**、阵雨 **1.8s**、中雨 **1.5s**、大雨 **1.0s**（雪保持 7.4 / 4.8 / 2.9s）；密度、长度、颜色不变，四档动画倍率仍生效。
- 测试更新：`tests/weather.test.mjs` 新增小雨整窗不短于 2s 的断言；`tests/scale-layout.test.mjs` 旧断言 `rain.seconds<=1.1` 改为 `2…2.6`。全套 97 项通过，`tsc --noEmit`、`vite build` 通过。
- 发布：版本 `1.1.32`，工作流改为 `.github/workflows/build-weather-clarity-v14-32.yml`；提交 `7a72c39`，Actions 运行 49465480000 全部成功（build + publish）。
- Release `v14.32`（target `7a72c39`）：`DesktopCalendar-V14.32-Setup-x64.exe` 1,719,185 字节，SHA256 `a79810900878a39e8add1aec7f5a5e2650278659221163c571fd15afee9b568c`，与 `SHA256SUMS.txt` 一致；下载副本在工作区根目录。
- 下载：https://github.com/a-31415926/desktop-calendar/releases/download/v14.32/DesktopCalendar-V14.32-Setup-x64.exe

## V14.33 液态玻璃与降水细节修正（2026-12-15）

基于 `d7579f4`（V14.32）继续迭代，未动 `main`，未开 PR。

### 一、必修 Bug
- **P0 地点角色重复**：新增 `src/weather/placeDisplay.ts`（`placeDisplay` / `placeOptionLabel` 纯函数）；`CalendarWeather.tsx` 的 `<option>` 改用 `placeOptionLabel(item)`，只显示地点名，外层 `.cw-role-tag` 仍只渲染一次角色。新增 `tests/v1433.test.mjs` 用 `react-dom/server` 渲染角色徽标 + 下拉选项，断言「公司」只出现一次、`<option value="0">静安</option>`，并静态断言源码不再出现 `item.role ? ...` 的选项拼接。
- **P1 无和风 Key 仍显示实况降水**：`rainSummary()` 的 `configured` 单布尔位拆为 `observedAvailable`（`!!data?.forecast?.current`）与 `nowcastAvailable`（`provider === 'qweather' && !!data?.qweatherConfigured && rainIsFresh(data, clock)`）。实况为雨/雪时只要 `observedAvailable` 就输出「本地实况 · 当前小雨」，仅当 `nowcastAvailable` 且 `rain.nowcast` 存在时才追加「短时预报：预计持续至约 HH:MM」；`tests/rain-summary.test.mjs` 更新全部调用并新增 Open-Meteo 无 Key 场景测试。新增 `severeRain(rain)`（`scene === 'storm'` 或 `weatherIntensity(code) === 'heavy'`），`tests/rain-summary.test.mjs` 增补 305/306/104 为 false、307/302 为 true 的断言。
- **P2 双提示与文案**：`CalendarMonthGrid.tsx` 删除按钮原生 `title`，把「日期 · 天气 最高/最低°」合并为单字符串 `tip` 同时用于 Ant Tooltip 的 `title` 与按钮 `aria-label`；周末格加 `data-weekend="true"`。`CalendarWeather.tsx` 数据状态行去掉「数据状态 · 」前缀（`role="status"`）。

### 二、视觉修复（`cityRenderer.ts` + `calendarV1433.css`）
- 白天雨丝 `streak = 0.28 + 0.17 * z`（透明档 0.28–0.45）；夜雨仍 0.62–0.92。
- 左栏下半区渐隐：`RAIN_FADE_START = 260`、`RAIN_FADE_END = 304`，`px <= 300` 时 `lowMask = clamp((304 - py) / 44)` 乘入雨丝蒙版。
- 剪影整体 `ctx.translate(0, SILHOUETTE_LIFT = -16)`；天空渐变结束色复用 `stop044/stop072/stop100` 追加 `mist` 地平线柔雾（y 272 → 底部，alpha 0→1 渐变覆盖）。
- 顶部云层 `cloudBank` 改为 5 个径向渐变 `cloudPuff`（`createRadialGradient(..., 0.05, ..., 1)`），不再使用贝塞尔硬轮廓；`tests/city-motion.test.mjs` 改以 `createRadialGradient` 的 `r0 === 0.05` 识别云层。
- `calendarV1433.css`（在 `calendarV1431.css` 之后 import，全部规则挂在 `[data-calendar-shell][data-calendar-layout="wide"][data-v1433]`）：
  - 右侧日历主面板：`backdrop-filter: blur(18px) saturate(175%) brightness(1.04)`、顶/左白色内高光、`-14px 0 30px -22px` 投影、`1px` 白边、双线性渐变底 + 极淡 138° 反光。
  - 顶部「…」「收起」、`.cw-role-tag`、月历切换按钮、`.calendar-back-today` 升级为半透明液体玻璃胶囊（`border-radius: 999px`、1px 亮白高光边）；`.cw-rain-block` 玻璃胶囊（`border-radius: 11px`、`::after` 悬停反光）。
  - 普通实况小雨冷雨蓝 `#3b78ad` 左竖条 + 极淡蓝灰底；琥珀只留给 `near-amber`、`severeRain`、官方预警（`data-rain-wet="true"`）。
  - 周末 `--weekend: #b45852`（深色 `#e7a9a2`）经 `[data-weekend="true"]` 应用到日期数字。
  - 「今天」玻璃弧光（径向 + 线性高光叠在 `--accent` 上）；`.wh-temperature` 42px 基准（随 `--reading` 缩放），`.wh-primary strong` 18px。
  - 小时区收紧间距，`small.cw-prob-zero` 降为 opacity 0.22 / 细体；`prefers-reduced-transparency: reduce` 时关闭 `backdrop-filter` 改不透明底；深色主题对应配色。

### 三、验收（前端）
- `node --experimental-strip-types --test tests/*.test.mjs`：**103 / 103 通过**（含新增 `tests/v1433.test.mjs`）。
- `npx tsc --noEmit`：通过。
- `npm run build`：通过（`index-B546ETYW.css 105.79 kB`、`index-D97TKNMH.js 1,357.99 kB`）。
- 预览：用更新后的 `cityRenderer.ts` 等重新编译 `preview-v3/js`，无头 Edge 截取 harness 小雨 / 晴夜 / 雨夜场景（`preview-v3/shots/v1433-*.png`），确认雨丝显著变淡、左栏底部无雨丝穿越、剪影整体上移、底部柔雾生效。
- 限制：`preview-v3/harness.html` 是简化模拟 UI（非真实 React 组件 + CSS），因此液态玻璃与 75%–110% 缩放 / 110% 阅读字号的真实排版未在本机做组件级截图；相关规则均由 `tests/v1433.test.mjs` 静态断言覆盖，最终以 Windows 安装包实机为准。

### 四、发布
- 口径更正：当前真正可用的降水信息只有「本地实况」与「本地短时预报（和风）」两路；`nearbyRain` / 周边雷达为接口与 UI 预留，Rust 侧数据源未接入，不会实际产生提示（已写入 `INSTALL-V14.33.md`）。
- `src-tauri/tauri.conf.json` 版本 `1.1.32 → 1.1.33`；新增 `INSTALL-V14.33.md` 与 `.github/workflows/build-weather-clarity-v14-33.yml`。
- 提交 `63767ee` 推送 `feature/weather-clarity-v14-31`；Actions 运行 **49470487105**：`build-windows` 与 `publish-windows` 全部步骤成功（约 5 分半）。
- Release **v14.33**（target `63767ee`，非草稿）：`DesktopCalendar-V14.33-Setup-x64.exe` **1,719,555 字节**，SHA256 `7ac94b9af23423327cf6f67d999f2e2f2d5d95d2428571b506ac6397f08f9398`，与资产 `SHA256SUMS.txt` 完全一致；文件头 `4D 5A`。工作区根目录保存下载副本，旧 V14.32 副本已删除。同时停用 V14.32 工作流的推送触发（仅保留手动），避免旧版本校验在新版本提交上误报失败。
- 下载：https://github.com/a-31415926/desktop-calendar/releases/download/v14.33/DesktopCalendar-V14.33-Setup-x64.exe

## V14.34 体验与视觉统一修复（2026-12-15，基于 `63767ee`）

针对 7 张截图反馈逐条修复：

1. **回到今天悬停白板**：`calendarV1433.css` 悬停选择器改为 `[data-month-nav] button:not(.calendar-back-today):hover:not(:disabled)`；V14.34 单独补 `button.calendar-back-today` 渐变蓝底（`#3493e6→#1b74c2`）与 `:hover` 提亮（`#3fa0ee→#1f7fce`）+ 白字与 `span` 颜色；删除 `CalendarMonthNav` 外层与 `CalendarHeader` 菜单按钮上重叠的原生 `title`。
2. **免悬停直出**：`0%` 概率改为 `opacity: .82; color:#6d8295; font-weight:500`（V14.33 文件同步改掉 0.22）；`>0%` 改深蓝 `#0f5f9f` 加粗 700；`.cw-metrics` 加浅白半透明玻璃衬底（`rgba(255,255,255,.68/.42)`、1px 白边、10px 圆角、内高光、blur(10px)），风况/UV 文字加深，深色与 reduced-transparency 兜底。
3. **地标被卡片遮挡**：`cityRenderer.ts` 去掉 `SILHOUETTE_LIFT=-16`，改为 `LANDMARK_BASE_Y=190`、`LANDMARK_RIGHT=257`，上海/商丘/通用城镇按 `0.56 / 0.62 / 0.58` 缩放后放进温度右侧（上海顶约 y=63、右缘 257；商丘城楼顶约 y=120），平台 `landmark()` 统一 translate+scale；地平线柔雾改为 `LANDMARK_MIST_TOP=156 → LANDMARK_MIST_SOLID=194` 完全覆盖，下方指标与小时区背后保持干净。
4. **超范围日期左栏空白**：新增 `src/weather/dateNotice.ts`（`holidayDayIndex` / `dateStatusLabel` / `monthDayLabel` / `dateNoticeLabel`），例：`1月1日 元旦节 · 假期第1天 · 暂无该日预报（仅支持至12月21日）`。`CalendarWeather.tsx` 增加 `reference`（今日 `selectedForecast` + `currentRain`）与 `referenceMode`；无预报日期改用 `view=reference`、`viewDate=today`，Hero 增加 `notice` 提示卡与 `badgeOverride="今日实况参考"`，`data-reference` 时 Hero 自适应高度；小时标题显示「今日实况参考 · 未来六小时」。`CalendarView.tsx` 的 `skyFor` 改用 `sceneSelected`（超范围时取今日），天空、城市剪影与 `data-weather-scene` 不再变中性灰。
5. **左右分割与卡片不统一**：V14.34 降低右侧 `.calendar-wide-calendar` 白底（`.44→.54`）、去掉 `-14px 0 30px -22px` 重投影、改 `1px rgba(255,255,255,.34)` 柔线；`.cw-glance-alert` 与 `.cw-rain-block` 共用一套玻璃（白玻璃底 + 1px 白边 + 左侧 3px 色条、10px 圆角、blur(10px)），仅左条颜色区分（冷蓝/琥珀/红橙）；小时区 `.cw-glance-forecast` 不再弹性拉伸（`flex:0 0 auto`）、heading `margin:0`、hours `height:auto; align-items:start`、hour `justify-content:flex-start`，消除标题与时间行之间空洞。
6. **休 / 班显著化**：角标加大到 16px / 10.5px 粗体；休 = `#0d6e43` 字 + `#d4f2e3` 底 + `#8fd3b3` 边；班 = 白字 + 实心红 `#d94848`；休/节日日期格加 `rgba(212,242,227,.52)` 浅绿铺底与边框，日期数字/农历转深绿；周末规则排除 `data-day-kind="work"`，调休周末日期改回 `#1f3448`（深色 `#e2effb`）。

### 测试与验收
- 新增 `tests/v1434.test.mjs`（8 项）：提示文案与假期第 N 天、今日实况参考与天空回退、地标几何（缩放/右缘/顶部/柔雾）、回到今天 hover 与原生 title 清理、0% 可读性与指标玻璃、卡片统一/标题贴紧/面板融合、休班标记与周末调色区分、样式加载顺序与兜底。
- 更新 `tests/v1433.test.mjs` 中被 V14.34 取代的渲染器/透明度断言与 `view.isToday` 渲染条件。
- `node --experimental-strip-types --test tests/*.test.mjs`：**111 / 111 通过**；`npx tsc --noEmit` 通过；`npm run build` 通过。
- 预览：`preview-v3` 重新编译 `cityRenderer.ts` 并截图 `shots/v1434-rain.png` / `v1434-night.png`，确认地标位于左栏上方右侧、下缘在柔雾内收尾、右下区域无剪影；组件级真实缩放截图仍未做（harness 为简化 UI）。
- 版本升至 `1.1.34`；新增 `INSTALL-V14.34.md`、`.github/workflows/build-weather-clarity-v14-34.yml`；停用 V14.33 工作流推送触发（仅手动）。
- 提交 `d060c93` 推送 `feature/weather-clarity-v14-31`；Actions 运行 **49474014216**：`build-windows` 与 `publish-windows` 全部步骤成功（13:49–13:53 约 4 分）。
- Release **v14.34**（target `d060c93`，非草稿）：`DesktopCalendar-V14.34-Setup-x64.exe` **1,721,376 字节**，SHA256 `ab2eaab38d2209242905666d4ca46541a9871c1fb40ba4d1b1eed452be915fff`，与资产 `SHA256SUMS.txt` 一致；文件头 `4D 5A`。工作区根目录保留下载副本，旧 `DesktopCalendar-V14.33-Setup-x64.exe` 副本已删除。
- 下载：https://github.com/a-31415926/desktop-calendar/releases/download/v14.34/DesktopCalendar-V14.34-Setup-x64.exe
