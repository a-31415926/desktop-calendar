import { useEffect, useState } from 'react';
import {
  defaults,
  sizePercent,
  sizes,
  type Appearance,
} from '../../../hooks/calender/appearance.ts';
import {
  setAppearance,
  useCalendarAppearance,
} from '../../../hooks/calender/useCalendarAppearance.ts';
import './appearanceSettings.css';

function Range({
  name,
  value,
  min,
  max,
  step,
  change,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  change: (v: number) => void;
}) {
  // Commit geometry only at the end of a drag, so the native popup does not move under the pointer.
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="ap-range">
      <span>{name}</span>
      <input
        type="range"
        style={{backgroundSize:((draft-min)/(max-min)*100)+'% 100%'}}
        min={min}
        max={max}
        step={step}
        aria-label={name}
        value={draft}
        aria-valuetext={draft + '%'}
        onChange={(e) => setDraft(e.currentTarget.valueAsNumber)}
        onPointerUp={(e) => change(e.currentTarget.valueAsNumber)}
        onPointerCancel={() => setDraft(value)}
        onKeyUp={(e) => change(e.currentTarget.valueAsNumber)}
        onBlur={() => {
          if (value !== draft) change(draft);
        }}
      />
      <output>{draft}%</output>
    </label>
  );
}

export default function AppearanceSettings() {
  const view = useCalendarAppearance();
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)');
    const sync=()=>setReduced(query.matches);
    query.addEventListener('change',sync);
    return ()=>query.removeEventListener('change',sync);
  },[]);
  const zoom = sizePercent(view.size);
  const options = <K extends 'motion' | 'palette'>(
    key: K,
    name: string,
    values: [Appearance[K], string][],
  ) => (
    <div className="ap-options" role="group" aria-label={name}>
      <span>{name}</span>
      {values.map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={view[key] === v}
          onClick={() => setAppearance({ [key]: v })}
        >
          {label}
        </button>
      ))}
    </div>
  );
  return (
    <div
      className="calendar-appearance"
      data-no-month-scroll
      data-no-drag
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') e.stopPropagation();
      }}
    >
      <div className="ap-preset" role="group" aria-label="界面大小">
        {(['compact', 'standard', 'large'] as const).map((v, i) => (
          <button
            type="button"
            key={v}
            aria-pressed={zoom === sizes[v]}
            onClick={() => setAppearance({ size: v })}
          >
            {['小', '标准', '大'][i]}
          </button>
        ))}
        <button type="button" onClick={() => setAppearance(defaults)}>
          恢复默认
        </button>
      </div>
      <Range
        name="窗口大小"
        value={zoom}
        min={75}
        max={110}
        step={1}
        change={(size) => setAppearance({ size })}
      />
      <Range
        name="文字大小"
        value={view.text}
        min={90}
        max={110}
        step={5}
        change={(text) => setAppearance({ text })}
      />
      {options('motion', '动画', [
        ['static', '静态'],
        ['gentle', '轻柔'],
        ['standard', '标准'],
        ['rich', '丰富'],
      ])}
      {reduced && view.motion!=='static' && <small>系统已开启减少动画，天气暂时静止</small>}
      {options('palette', '外观', [
        ['auto', '自动'],
        ['light', '浅色'],
        ['dark', '深色'],
      ])}
      {view.palette==='auto' && <small>18:00 至次日 06:00 使用深色</small>}
    </div>
  );
}
