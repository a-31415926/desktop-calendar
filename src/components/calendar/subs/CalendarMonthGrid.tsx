import { Tooltip } from 'antd';
import classNames from 'classnames';
import type { Dayjs } from 'dayjs';
import type { ReactElement } from 'react';
import { useCalendarViewContext } from '../../../hooks/calender/CalendarViewContext.tsx';
import type { CalendarViewClassNames } from '../../../styles/useCalendarViewStyles.ts';
import type { CalendarCellViewModel } from '../../../utils/calendar/calendarCellModel.ts';
import { weekdays } from '../../../utils/calendar/calendarFestivals.ts';
import {useCalendarWeather} from '../../../weather/CalendarWeatherContext.ts';
import {calendarDayWeather} from '../../../weather/calendarWeather.ts';
import {number} from '../../../weather/model.ts';

export interface CalendarMonthGridProps {
  /** antd-style 生成的 className 映射 */
  styles: CalendarViewClassNames;
  /** 已由逻辑层算好的 42 格展示模型 */
  cellModels: CalendarCellViewModel[];
  /** 用户点击某一格时回传该格公历日期 */
  onSelectDate: (date: Dayjs) => void;
}

/**
 * 月历主体：星期表头 + 日期格子（数据来自 `CalendarViewContext`）。
 */
function CalendarMonthGrid(): ReactElement {
  const { gridProps } = useCalendarViewContext();
  const { styles, cellModels, onSelectDate } = gridProps;
  const weather=useCalendarWeather();
  // 始终显示 42 格（六行），避免不同月份切换时根容器高度变化，触发窗口 resize 抽动。
  const visibleCells = cellModels;

  return (
    <div className={styles.calendarGrid} data-month-grid>
      {weekdays.map((day) => (
        <div data-weekday className={styles.weekday} key={day}>
          {day}
        </div>
      ))}
      {visibleCells.map((cell) => {
        const dayWeather=weather && calendarDayWeather(weather.data,cell.dateKey,weather.clock,weather.rainNow);
        /** 日期信息与天气合并为一个提示，同时用于 Ant Tooltip 与按钮无障碍标签，不再叠加原生 title。 */
        const tip=dayWeather?`${cell.tooltipTitle??cell.date.format("M月D日")} · ${dayWeather.label} ${number(dayWeather.high)} / ${number(dayWeather.low)}°`:(cell.tooltipTitle??cell.date.format("M月D日"));
        /** 周末（周六/周日）只用于日期数字的克制暖红色差。 */
        const weekend=cell.date.day()===0||cell.date.day()===6;
        /** 「休」「班」角标对应不同背景色 class */
        const badgeClass =
          cell.badgeVariant === 'rest'
            ? styles.tagRest
            : cell.badgeVariant === 'work'
              ? styles.tagWork
              : '';

        return (
          <Tooltip key={cell.dateKey} title={tip} mouseEnterDelay={0.5}>
            <button
              type="button" data-day-cell
              data-other-month={cell.isOtherMonth||undefined} data-term={cell.hasJieQi||undefined}
              data-day-kind={cell.isFestivalHoliday?'festival':cell.badgeVariant??undefined}
              aria-current={cell.isToday?'date':undefined}
              aria-pressed={cell.isSelected}
              data-selected={cell.isSelected?'true':undefined}
              data-date={cell.dateKey}
              data-weekend={weekend?'true':undefined}
              aria-label={tip}
              className={classNames(styles.cell, {
                [styles.taggedCell]: Boolean(cell.badgeText),
                [styles.otherMonth]: cell.isOtherMonth,
                [styles.restDay]: cell.badgeVariant === 'rest',
                [styles.festivalRestDay]: cell.isFestivalHoliday,
                [styles.today]: cell.isToday,
                [styles.selected]: cell.isSelected && !cell.isToday,
              })}
              onClick={() => onSelectDate(cell.date)}
            >
              {cell.badgeText && (
                <span data-holiday-badge className={classNames(styles.tag, badgeClass)}>{cell.badgeText}</span>
              )}
              <span data-date-number className={styles.dateText}>{cell.date.date()}</span>
              <span data-lunar-day className={classNames(styles.lunar, { [styles.term]: cell.hasJieQi })}>
                {cell.displayText}
              </span>
              {/* V14.31: 日期格不再放天气图标与高低温，天气只保留在悬停提示里。 */}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

export default CalendarMonthGrid;
