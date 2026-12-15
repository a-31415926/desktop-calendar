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
