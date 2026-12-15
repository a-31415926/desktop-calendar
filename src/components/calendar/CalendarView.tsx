import React, { useState, type CSSProperties } from 'react';
import { type WeatherData } from '../../weather/model.ts';
import {currentRain} from '../../weather/currentRain.ts';
import {dateKey} from '../../weather/model.ts';
import {sizePercent} from '../../hooks/calender/appearance.ts';
import {skyFor} from '../../weather/sky.ts';
import CitySky from './CitySky.tsx';
import {selectedForecast} from '../../weather/selectedForecast.ts';
import {CalendarWeatherContext} from '../../weather/CalendarWeatherContext.ts';
import '../../utils/calendar/setupDayjsCalendar.ts';
import { CalendarViewProvider } from '../../hooks/calender/CalendarViewContext.tsx';
import { useCalendarViewModel } from '../../hooks/calender/useCalendarViewModel.ts';
import { useCalendarAppearance } from '../../hooks/calender/useCalendarAppearance.ts';
import './calendarUsability.css';
import './calendarWide.css';
import CalendarFooter from './subs/CalendarFooter.tsx';
import CalendarWeather from './subs/CalendarWeather.tsx';
import CalendarHeader from './subs/CalendarHeader.tsx';
import CalendarMonthGrid from './subs/CalendarMonthGrid.tsx';
import CalendarMonthNav from './subs/CalendarMonthNav.tsx';

import './subs/calendarWeatherHero.css';
import './subs/calendarV1431.css';
import './subs/calendarV1433.css';
import './subs/calendarV1434.css';
import './subs/calendarGlass.css';
import {useSelectionMotion} from './useSelectionMotion.ts';
import {useGlassLight} from './useGlassLight.ts';

/** 主日历浮窗 / 桌面日历壳子的可配置项 */
export interface CalendarViewProps {
  active?:boolean;
  /** 是否允许按住空白区域拖拽窗口。 */
  enableDrag?: boolean;
  /** 是否把标题区标记成 Tauri 原生拖拽区域。 */
  dragRegion?: boolean;
  /** 是否根据内容高度自动调整窗口尺寸。 */
  autoResizeWindow?: boolean;
  /** 是否启用透明背景模式。 */
  transparent?: boolean;
  /** 日历背景不透明度。 */
  backgroundOpacity?: number;
  /** 是否显示主题切换按钮。 */
  showThemeButton?: boolean;
  /** 是否显示置顶按钮。 */
  showPinButton?: boolean;
  /** 是否显示设置按钮。 */
  showSettingsButton?: boolean;
  /** 是否显示关闭/收起按钮。 */
  showCloseButton?: boolean;
  /** 传给日历根节点的额外内联样式。 */
  style?: CSSProperties;
}

/**
 * 日历界面根：挂载 view model 上下文，子区块组件各自从 context 读取数据。
 */
const CalendarView: React.FC<CalendarViewProps> = ({
  active = true,
  enableDrag = false,
  dragRegion = false,
  autoResizeWindow = true,
  transparent = true,
  backgroundOpacity = 100,
  showPinButton = true,
  showSettingsButton = true,
  showCloseButton = true,
  style,
}) => {
  /** 聚合后的日历视图模型，供上下文与各子组件共享。 */
  const {size,text,motion} = useCalendarAppearance();
  const calendarPane=useGlassLight(active && motion!=='static');
  const [weather,setWeather]=useState<WeatherData|null>(null);
  const model = useCalendarViewModel({
    enableDrag,
    dragRegion,
    autoResizeWindow,
    transparent,
    backgroundOpacity,
    showThemeButton: false,
    showPinButton,
    showSettingsButton,
    showCloseButton,
    style,
  });
  const [clock,setClock]=useState(Date.now);
  const weatherState=React.useMemo(()=>({data:weather,clock,rainNow:currentRain(weather,clock)}),[weather,clock]);
  const day=model.headerProps.selectedDate.format('YYYY-MM-DD');
  useSelectionMotion(calendarPane,day,model.navProps.panelMonth.format('YYYY-MM'),active && motion!=='static');
  const selected=React.useMemo(()=>selectedForecast(weather,day,clock,weatherState.rainNow),[weather,day,clock,weatherState.rainNow]);
  /** V14.34：浏览超出预报范围的日期时，天空与城市剪影仍按今日实况绘制，实况仅放在日期卡下方。 */
  const referenceToday=React.useMemo(()=>selectedForecast(weather,dateKey(clock),clock,weatherState.rainNow),[weather,clock,weatherState.rainNow]);
  const sceneSelected=!selected.isToday&&!selected.available&&referenceToday.available?referenceToday:selected;
  const sky=React.useMemo(()=>skyFor(weather,sceneSelected,clock),[weather,sceneSelected,clock]);
  const weatherScene=sceneSelected.scene;
  const theme=model.headerProps.theme;
  const zoom=sizePercent(size);
  const shellStyle={...model.rootProps.style,'--calendar-scale':zoom/100,'--reading':text/100} as CSSProperties;

  return (
    <CalendarViewProvider value={model}>
      <CalendarWeatherContext.Provider value={weatherState}>
      <div {...model.rootProps} style={shellStyle} data-calendar-shell data-v1431 data-v1433 data-v1434 data-calendar-size={size} data-calendar-layout="wide"
        data-weather-scene={weatherScene} data-theme={theme} data-motion={motion} data-sky-night={!!sky.night}>
        <CitySky sky={sky} active={active} dark={theme==='dark'} motion={motion} zoom={zoom}/>
        <header className="calendar-wide-header"><CalendarHeader /></header>
        <div className="calendar-wide-columns">
          <aside className="calendar-wide-weather" aria-label="天气与出行参考">
            <CalendarWeather selectedDate={model.headerProps.selectedDate} selected={selected} data={weather} setData={setWeather} clock={clock} setClock={setClock}/>
          </aside>
          <main ref={calendarPane} className="calendar-wide-calendar" aria-label="月历和今日宜忌">
            <CalendarMonthNav />
            <CalendarMonthGrid />
            <div data-calendar-footer data-no-month-scroll><CalendarFooter /></div>
          </main>
        </div>
      </div>
      </CalendarWeatherContext.Provider>
    </CalendarViewProvider>
  );
};

export default CalendarView;
