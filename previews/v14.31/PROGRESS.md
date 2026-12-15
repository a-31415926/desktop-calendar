# V14.31 实现进度（对照需求规范）

分支：`feature/weather-clarity-v14-31`，基线 `v14.30`（`d28a743`）。

## 已完成

### 二、核心数据与信号拆分（数据层）
- `src/weather/currentRain.ts`：重写为三路独立信号，互不覆盖：
  - `observed`：只读 `forecast.current.weather_code`；`code` / `label` / `scene` 永不被短时预报或周边信号改写；`active` 仅在实况本身为雨/雷暴/雪时为 true。
  - `nowcast`：只输出时间与文案（`from` / `until` / `text`），不再产生 399 与「附近可能有雨」。
  - `nearby`：可选雷达信号（`WeatherData.nearbyRain`，服务未提供时缺省，不等于「周边无雨」）；不改 `code`/`scene`、不触发动画；有可靠 ETA 时才 `etaCertain=true`。
- `src/weather/selectedForecast.ts`：今日 `code` 只取实况 `current.weather_code`（缺失再退回 daily），非今日取对应日预报；`rainNow` 只在今日返回。
- `src/weather/calendarWeather.ts`：`calendarDayWeather` 今日格同样只认实况。
- `sky.ts` / `CitySky` / `cityRenderer` 只消费 `selected.scene`（来自实况/daily），所以动画自动只跟实况；周边信号不触发雨动画。
- 测试：`tests/current-rain.test.mjs` 重写（实况、仅短时预报、仅周边、过期/失败、非今日选取 7 项）；`tests/selected-date.test.mjs` 更新。全套 `tests/*.test.mjs`：78/80 通过，2 项失败为缺少 `node_modules`（dayjs）的历史环境问题，非本次代码。

### 四、左栏部分（初版）
- 去掉 Hero 中重复的实况更新时间（`wh-rain-source` 删除；更新时间留底部）。
- 降水块按三路信号分别输出：
  - `本地实况 · 当前小雨`（+ 短时预报持续到几点）
  - `本地预报 · 预计未来 1 小时有雨`（注明实况为阴，不改写实况）
  - `附近雷达有雨带`（中性态；无可靠 ETA 时不警示；`etaCertain` 才用 `near-amber`）
  - 干燥/无数据走原 `details.rain`
- 删除「出门带伞」重复文案（降水结论只由降水块给出）。

## 未完成（下一阶段）

- 一/三：背景场景重做 —— 上海两点统一比例 + 左栏右缘渐隐蒙版；商丘古城南门城楼剪影；其他城市低层城镇剪影；雨丝冷灰蓝；浅色夜间天空（顶部暮蓝渐变、月牙/微星、雾夜/雨夜、建筑暖光点）。
- 四：地点角色标签（需 Rust `Location.role` 字段 + 设置编辑 + 未填不显示；现状 Rust 默认 `公司 · 静安`、`宿舍 · 宝山`、`老家 · 梁园`，名称自带角色，待拆分）；去掉静态「天气」字样；AQI/风况合并为紧凑单行并保留分色；异常态两种情况（有缓存灰显+重试/设置按钮；无缓存折叠空区+按错误类型提示）；图标替换（置顶/定位独立 SVG）。
- 五：日历 —— 今天与选中双态（实心 vs 描边）；去掉格内天气图标/高低温；月历标题收小 17–18px；非本月透明度再降；底部宜忌对比度 `#4f6678` 与 宜/忌 色标；假期倒计时仅临近时提升。
- 六：视觉与适配验证（75%–110% 缩放、字号 110%、减少动画、断网恢复），以及真实 Tauri 构建。

## 备注（角色标签暂定映射，供实施时核对）

Rust `default_locations()` 当前为：`公司 · 静安`（大宁）、`宿舍 · 宝山`（宝安公路）、`老家 · 梁园`（商丘）。
设计预览 v2 里曾把静安写成「宿舍」、宝山写成「公司」，与 Rust 默认相反 —— 实施时以用户设置为准，不写死，并在设置中改为可编辑的 `role` 字段。
