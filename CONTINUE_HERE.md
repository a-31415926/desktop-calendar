# 桌面日历 V14.38

[当前分支](https://github.com/a-31415926/desktop-calendar/tree/feature/weather-fit-v14-38) · [安装说明](INSTALL-V14.38.md)

沿用 V14.37。天气栏由 weatherFit.ts 按实际可用高度选择布局，calendarGlass.css 分配剩余空间。验证单条低温提醒、正常天气、多条提醒、缓存失败、深色大字和切换日期。不变更数据源与窗口行为。

---

# 桌面日历 V14.37

当前开发分支 [feature/smooth-v14-37](https://github.com/a-31415926/desktop-calendar/tree/feature/smooth-v14-37)。[安装说明](INSTALL-V14.37.md) · [Windows 下载](https://github.com/a-31415926/desktop-calendar/releases/download/v14.37/DesktopCalendar-V14.37-Setup-x64.exe)

从 V14.36 继续。天气面板常驻风速和出行参考，降水覆盖不足时保留实况信号。选日动画只作用于局部内容，玻璃容器、位置栏和标题不参与淡入。菜单见 appearanceSettings.css，天空色调插值在 sky.ts 与 cityRenderer.ts。检查 95% 窗口、110% 文字、深浅外观、无动画、连续选日及菜单关闭。

---

# 桌面日历 V14.36

当前开发分支 [feature/date-glass-v14-36](https://github.com/a-31415926/desktop-calendar/tree/feature/date-glass-v14-36)。[安装说明](INSTALL-V14.36.md) · [Windows 下载](https://github.com/a-31415926/desktop-calendar/releases/download/v14.36/DesktopCalendar-V14.36-Setup-x64.exe)

从 V14.35 继续。DateFocus.tsx、dateFocus.ts 处理缺少所选日预报时的日期卡，useSelectionMotion.ts 控制日期与翻月过渡。检查跨年、首个超出预报范围日期、切回今天、深色大字、静态模式和模拟断网。保留天气数据源、凭证管理、任务栏和窗口行为。

---

# 桌面日历 V14.35

当前开发分支 [feature/glass-v14-35](https://github.com/a-31415926/desktop-calendar/tree/feature/glass-v14-35)。[安装与版本说明](INSTALL-V14.35.md) · [Windows 发行版](https://github.com/a-31415926/desktop-calendar/releases/tag/v14.35)

延续 [V14.34 的改动](previews/v14.31/PROGRESS.md)。本次只调整天气渲染、玻璃反光和休班配色，未改数据源与弹窗逻辑。检查 2027 年 2 月 5–13 日放假、14 日补班、浅深主题、110% 字号和系统减少动画。玻璃效果在 calendarGlass.css、useGlassLight.ts，天气绘制在 cityRenderer.ts。运行 Node 测试后按分支对应的 Windows 工作流打包。

---

# 桌面日历续开发入口

**V14.30 · 2026-12-15**　[当前分支](https://github.com/a-31415926/desktop-calendar/tree/feature/city-weather-v14-30) · [安装与版本说明](INSTALL-V14.30.md) · [发行版](https://github.com/a-31415926/desktop-calendar/releases/tag/v14.30)

基于 V14.29 调整天气动效和字体排版。保持原有外观设置存储键。检查标准与丰富档的云、雨、雪运动，以及系统减少动画、重新打开和多提示叠加。绘制回归见 tests/city-motion.test.mjs。构建编号、源码提交和安装包摘要见发行版附件。

## 历史版本

**V14.29 · 2026-12-15**　[当前分支](https://github.com/a-31415926/desktop-calendar/tree/feature/city-weather-v14-29) · [安装与换机](INSTALL-V14.29.md) · [发行版与校验值](https://github.com/a-31415926/desktop-calendar/releases/tag/v14.29) · [界面示例](README.md)

本版以 V14.28 为基础，应用内部版本为 1.1.29。交付版本的准确提交号和构建编号见发行版附件 BUILD.txt。后续文档提交不改变安装包。

- 天气场景与预报选取见 `src/weather/sky.ts`、`src/weather/selectedForecast.ts`，动态绘制见 `src/components/calendar/CitySky.tsx` 和 `cityRenderer.ts`。气温曲线会在缺失数据处断开。
- 外观设置见 `src/hooks/calender/appearance.ts` 和 `src/components/calendar/subs/AppearanceSettings.tsx`。尺寸、文字、动画、主题分别保存在本机，沿用旧版尺寸设置。不要提交本地天气凭证或用户数据。
- 开发环境使用 Node 22、pnpm 10。安装依赖后运行 `node --experimental-strip-types --test tests/*.test.mjs` 和 `pnpm build`。Windows 测试与 NSIS 打包流程见 `.github/workflows/build-holidays-v14-26.yml`。下一次发布请使用新的分支、文件名和版本标签，以免与已发布的版本冲突。
- 回归时建议快速切换今天、雨天、预报范围外的日期，检查文字和窗口尺寸是否稳定。再试切换地点、断网恢复、字体调到 110%、隐藏和重新打开、静态和系统减少动画。跨设备安装后仍需分别验证系统开机启动及真实天气服务。

## 以往审阅

**V14.27 · 2026-12-14**　请先看 [代码与界面审阅及复现步骤](CONTINUE_V14_27.md)。当前开发分支为 `feature/holidays-v14-27`，应用版本 1.1.27。此次同步只更新审阅文档，改进建议尚未实施。

## 以往版本

[V14.26](DELIVERY_V14_26.md) · [V14.25](DELIVERY_V14_25.md) · [V14.24](CONTINUE_V14_24.md) · [V14.23](CONTINUE_V14_23.md) · [V14.22](CONTINUE_V14_22.md)

---

## 历史记录 · 桌面日历续开发：V14.21 已交付并完成本机更新（2026-10-26）

当前分支 feature/wind-ui-v14-21，正式功能/构建提交e6c6ec24a549cab82fbd47e372a09344272b579a，树83ed02b4eb7b88e0d7df4da1f4c20723017921e2，应用版本1.1.21。

首屏移除湿度（底层数据保留），紫外线与风况两列。风袋图标、标准风级、现象说明及辅助建议。风级依据中国现行GB/T28591-2012；当前使用真实接口风级，缺失时按速度换算；未来只按对应日期最大风速换算，不伪造未来风向；不封顶12，保留0—17。UV统一中国天气网五档：0–2最弱、3–4弱、5–6中等、7–9强、10+很强，不混用WHO文字分档或生活指数1–5级。防护建议与文字等级分开，当前与最高相同不重复、不同补最高。

保留V14.20日期隔离：未来不混入当前AQI/污染物/短时雨/当前预警及相应接口失败。只有对应日期真实预报，范围外明确说明，不填假数据。保留日历42格、农历、节假日、宜忌、整窗字号和原收起行为。

51项回归、类型、前端构建通过。实际组件模拟普通、拥挤预警+接口失败+强风、未来/范围外，底部不超出容器。Windows Run40274774875 Job121415089803全部成功，Artifact12630300633。通用NSIS版本1.1.21，SHA256 4C43492899398F79C0AA1C85A8947FA233A5BE746D3F9437B2610A138CFF6A49。

原安装向导的私人免填配置包只在本地，资源核验和5项隔离事务通过。私人凭证、位置、配置和个人安装包绝不提交仓库。

本机实际升级完成：安装记录显示1.1.21、原融合版目录，仅新版进程运行。实机UI验证有中国天气网UV分档、标准风级说明，无湿度；未来页标当日最高UV/当日最大风力，无当前AQI，最后返回今天。天气地点和加密凭证文件哈希与升级前相同。

注意：原NSIS升级清掉了日历自启动值，本次已按用户授权恢复为原新版可执行文件加--autostart，并直接读取注册表核验。下次升级应留意这个安装行为，避免再启动旧版。未重启系统验证。

用户偏好：中文简洁、直接做好交付实际EXE；保持原安装向导；不假造天气或数据缺失判正常；不擅自扩大功能，不改main。后续按用户反馈迭代。
