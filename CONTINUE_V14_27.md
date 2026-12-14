# 桌面日历 V14.27 代码与界面审阅

2026-12-14 · 应用版本 1.1.27 · [开发分支 feature/holidays-v14-27](https://github.com/a-31415926/desktop-calendar/tree/feature/holidays-v14-27) · [审阅源码 cb0d751](https://github.com/a-31415926/desktop-calendar/tree/cb0d7514ea3454a2b90aae707c733710deb27583) · [原版 Windows 构建](https://github.com/a-31415926/desktop-calendar/actions/runs/42031382442)

**本次只更新文档。下面的问题仍待处理。** 继续开发时先核对当前分支头和审阅基线的差异。保留双栏、六行月历、农历宜忌、休班标记和日期联动。建议先补下方三个复现用例，再做小范围修正。

## 优先处理的三个问题

| 实际表现 | 原因 | 建议验收结果 |
| --- | --- | --- |
| 同一时刻，左侧提示“附近正在降雨”，今天格依然是阴天，整窗也是阴天氛围。 | [天气头图](src/components/calendar/subs/CalendarWeatherHero.tsx#L46) 使用 [短时判断](src/weather/currentRain.ts)，[今天格](src/weather/calendarWeather.ts#L12) 和 [整窗](src/weather/selectedForecast.ts#L9) 只看原始天气码。 | 同一地点、同一时间只计算一次当前展示状态。短时预报和实况不同时，主标题可写“附近可能有雨”，附“短时预报 · 17:32 更新”。今天格、图标和背景一致，保留原实况和独立的逐小时概率。分钟数据过期后恢复实况。选未来日期只显示对应预报。 |
| 仅有一个零降水点，也显示“未来两小时预计无降水”。 | [数据校验](src-tauri/src/weather.rs#L297) 只要求数组非空、值有效。[时间筛选](src/weather/model.ts) 和 [提示](src/weather/panelDetails.ts#L15) 没有核对连续覆盖时长。 | 先排序、去重，按实际五分钟区间检查起点、断档和终点。覆盖不足时显示“短时预报数据不足”或可靠截止时间。保留已知的降水信号。覆盖完整且全部为零才提示全程无降水。 |
| 设今天为 2027 年 2 月 6 日，页脚同时显示“春节 · 放假”和“距春节 1 天”。 | [倒计时](src/hooks/calender/useHolidayCountdown.ts#L22) 从明天起找第一个休假日，命中同一假期的下一天。[页脚](src/components/calendar/subs/CalendarFooter.tsx#L48) 又混排所选日与今天的信息。 | 节前倒数到假期首日，节中显示“春节假期第 2 天，共 9 天 · 2 月 14 日补班”。另选日期时优先说明所选日期，避免混入今天的倒计时。覆盖元旦、春节、国庆及最后一天。无需修改 [2027 休班表](src/utils/calendar/calendarHolidays.ts)。 |

## 界面建议

- 保留月历格大小。今天底栏删去“当前无节假日”“距今天 就是今天”，只在有意义时显示距离、节日和补班。给宜忌和逐小时降水概率留出可读空间。
- 只有日预报时，[左侧](src/components/calendar/subs/CalendarWeather.tsx#L225) 的高低温在大字、副标题、两格摘要中重复三次，左右各有一个“回到今天”。保留一组温度和月历旁的返回按钮。优先显示该日降水、最大风力和最高 UV。和风日降水值取昼夜概率的较大值，可写“昼夜最高降水概率”。
- 超出预报范围时，去掉默认云图、“—°”和重复提示。若能确定预报终点，写“预报已更新至 2 月 12 日”。失败、加载中、历史日期分开处理。
- 17:37 打开时，若逐小时数据包含 17:00，当前“未来六小时”会把 17:00 作为首格。明确标“本小时”或从下一整点开始。时间缺失时不补造数值。
- 模拟选中 2 月 14 日、收起、重开，仍停在 2 月 14 日。可考虑短时间重开保留选择，隔久再开默认回今天。此项属于交互取舍，先保留固定窗口行为。

## 代码风险与验证顺序

1. [天气请求](src-tauri/src/weather/qweather.rs#L130) 串行获取实况、小时、日预报，任一失败会使本轮基础天气整体失败。[刷新](src-tauri/src/weather.rs#L313) 持锁跨网络请求，还要等待其他接口。先让实况、小时、日预报独立返回并标明各自更新时间，再缩短锁范围，避免缓存命中时重复写盘。模拟小时预报超时、切换地点和旧请求晚到，确认新实况能显示且地点不串。不要用请求时间冒充观测时间。
2. [弹窗前端](src/windows/PopupWindow.tsx#L137) 在就绪通知成功前就停止重试。[原生窗口](src-tauri/src/window_manager/windows/taskbar_popup.rs#L49) 未就绪时会暂存点击。注入首次通知失败，验证后续单击能恢复。建议失败后有限重试，并保留现有防止旧关闭事件误关新窗口的机制。未在 Windows 实机复现白框，不能据此认定历史根因。
3. 将头图、日期格、背景的状态推导放到同一纯函数，按今天、未来、不可用拆分展示。补足基于输出的测试，再整理 [横版样式](src/components/calendar/calendarWide.css)。在 776 × 596、小中大三档、浅深色和预警叠加下回归。原生首次单击、快速收起重开、点外部、菜单、Esc、登录启动需在 Windows 单独验收。

## 可直接复现的最小样例

仓库根目录安装项目依赖后，使用支持 TypeScript 类型剥离的 Node.js。在 PowerShell 中执行下方整段。只调用项目内纯函数，不请求外部服务。示例数据仅用于验证显示逻辑。

```powershell
@'
import dayjs from 'dayjs'
import { useHolidayCountdown } from './src/hooks/calender/useHolidayCountdown.ts'
import { currentRain } from './src/weather/currentRain.ts'
import { calendarDayWeather } from './src/weather/calendarWeather.ts'
import { selectedForecast } from './src/weather/selectedForecast.ts'
import { panelDetails } from './src/weather/panelDetails.ts'

const day = '2026-12-14'
const at = t => day + 'T' + t + ':00+08:00'
const now = Date.parse(at('17:37'))
const data = {
  forecastFetchedAt: now / 1000, minutelyFetchedAt: now / 1000,
  forecast: {
    current: { weather_code: 104 },
    daily: { time: [day], weather_code: [104], temperature_2m_max: [27],
      temperature_2m_min: [18], precipitation_probability_max: [20],
      sunrise: [at('06:00')], sunset: [at('18:00')] },
    hourly: { time: [at('18:00')], weather_code: [101],
      temperature_2m: [25], precipitation_probability: [0], precipitation: [0] }
  },
  minutely: { updateTime: at('17:32'), minutely: [
    { fxTime: at('17:35'), precip: '0.2', type: 'rain' }
  ] }
}
console.log(currentRain(data, now).label, calendarDayWeather(data, day, now)?.label,
  selectedForecast(data, day, now).scene)
data.minutely.minutely[0].precip = '0'
console.log(panelDetails(data, day, now).rain)
console.log(useHolidayCountdown(dayjs('2027-02-06')))
'@ | node --experimental-strip-types --input-type=module -
```

V14.27 的实测输出如下。

```text
附近正在降雨 阴 cloud
未来两小时预计无降水
{ name: '春节', date: '2027年2月7日', days: 1 }
```

本轮前端测试 70 项通过，TypeScript 类型检查通过。界面使用模拟天气、固定时间和模拟窗口事件，检查了短时降雨、预警、接口失败、假期、未来日期、超出范围、重新打开。没有修改应用代码、重新构建安装包或执行原生登录重启测试。
