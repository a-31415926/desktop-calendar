import { ClockCircleOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import classNames from 'classnames';
import dayjs from 'dayjs';
import type { Lunar } from 'lunar-typescript';
import React, { type ReactElement } from 'react';
import { useCalendarViewContext } from '../../../hooks/calender/CalendarViewContext.tsx';
import type { HolidayCountdownInfo } from '../../../hooks/calender/useHolidayCountdown.ts';
import type { CalendarViewClassNames } from '../../../styles/useCalendarViewStyles.ts';
import { calendarHolidayLabel, getCalendarHoliday } from '../../../utils/calendar/calendarHolidays.ts';

export interface CalendarFooterProps {
  styles: CalendarViewClassNames;
  hasFestivalSection: boolean;
  hasYiJiSection: boolean;
  hasCountdownSection: boolean;
  calendarToday: dayjs.Dayjs;
  selectedFestivals: string[];
  onFestivalClick: (name: string) => void;
  selectedLunar: Lunar;
  holidayCountdown: HolidayCountdownInfo | null;
}

function CalendarFooter(): ReactElement | null {
  const { footerProps } = useCalendarViewContext();
  if (!footerProps) return null;

  const {
    styles,
    hasFestivalSection,
    hasYiJiSection,
    hasCountdownSection,
    calendarToday,
    selectedFestivals,
    onFestivalClick,
    selectedLunar,
    holidayCountdown,
  } = footerProps;

  const selectedSolar = selectedLunar.getSolar();
  const selectedDate = dayjs(
    `${selectedSolar.getYear()}-${String(selectedSolar.getMonth()).padStart(2, '0')}-${String(selectedSolar.getDay()).padStart(2, '0')}`,
  ).startOf('day');
  const selectedHoliday = getCalendarHoliday(selectedDate);
  const countdown = hasCountdownSection ? holidayCountdown : null;
  const progress = countdown && 'day' in countdown ? countdown : null;
  const festivals = hasFestivalSection ? selectedFestivals.filter(name =>
    !progress || name.replace(/节$/, '') !== progress.name.replace(/节$/, ''),
  ) : [];
  const listed = festivals.some(name => name.replace(/节$/, '') === selectedHoliday?.name.replace(/节$/, ''));
  const holidayLabel = hasFestivalSection && selectedHoliday && !progress
    ? calendarHolidayLabel(selectedHoliday, !listed) : undefined;
  const relativeDays = selectedDate.diff(calendarToday.startOf('day'), 'day');
  const showRelative = relativeDays !== 0 && (hasFestivalSection || hasCountdownSection);
  const showStatusCard = festivals.length > 0 || holidayLabel || showRelative || countdown;

  return (
    <div className={styles.footerInfo}>
      {showStatusCard && (
        <section className={styles.footerCard} data-date-status>
          <div className={styles.footerSectionTitle}>日期信息</div>
          {(festivals.length > 0 || holidayLabel) && (
            <div className={styles.festivalSection}>
              <div className={styles.festivalList}>
                {festivals.map((name, index) => (
                  <React.Fragment key={name}>
                    <Tooltip title={`在百度百科中查看 ${name}`}>
                      <button type="button" className={styles.festivalItem} onClick={() => onFestivalClick(name)}>
                        {name}
                      </button>
                    </Tooltip>
                    {(index < festivals.length - 1 || holidayLabel) && (
                      <span className={styles.festivalSeparator}>·</span>
                    )}
                  </React.Fragment>
                ))}
                {holidayLabel && <span>{holidayLabel}</span>}
              </div>
            </div>
          )}
          {progress && (
            <div className={styles.countdown} data-holiday-progress>
              <span>
                {hasFestivalSection
                  ? <button type="button" className={styles.festivalItem} onClick={() => onFestivalClick(progress.name)}>{progress.name}</button>
                  : progress.name}
                假期第 {progress.day} 天，共 {progress.total} 天
                {progress.makeup && ` · ${progress.makeup}补班`}
              </span>
            </div>
          )}
          {showRelative && (
            <div className={styles.countdown} aria-label={`距今天 ${Math.abs(relativeDays)} 天`}>
              <span>{Math.abs(relativeDays)} 天{relativeDays > 0 ? '后' : '前'}</span>
            </div>
          )}
          {countdown && 'days' in countdown && (
            <div className={styles.countdown} title={`${countdown.date} · ${countdown.name}放假`} data-holiday-countdown data-near={countdown.days <= 15 ? 'true' : undefined}>
              <ClockCircleOutlined className={styles.countdownIcon} />
              <span>距{countdown.name} <strong>{countdown.days} 天</strong></span>
            </div>
          )}
        </section>
      )}

      {hasYiJiSection && (
        <section className={styles.footerCard} data-yi-ji>
          <div className={styles.footerSectionTitle}>{relativeDays === 0 ? '今日宜忌' : '当日宜忌'}</div>
          <div className={styles.footerMain}>
            <div className={styles.yiJiContainer}>
              <div className={styles.yiJiItem}>
                <div className={classNames(styles.yiJiBadge, styles.yiBadge)}>宜</div>
                <Tooltip title={selectedLunar.getDayYi().join(' · ')} trigger={['hover', 'click']}>
                  <div className={styles.yiJiText}>{selectedLunar.getDayYi().join(' · ')}</div>
                </Tooltip>
              </div>
              <div className={styles.yiJiItem}>
                <div className={classNames(styles.yiJiBadge, styles.jiBadge)}>忌</div>
                <Tooltip title={selectedLunar.getDayJi().join(' · ')} trigger={['hover', 'click']}>
                  <div className={styles.yiJiText}>{selectedLunar.getDayJi().join(' · ')}</div>
                </Tooltip>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export default CalendarFooter;
