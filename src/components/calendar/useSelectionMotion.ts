import {useLayoutEffect, useRef, type RefObject} from 'react';

// Animate in place so navigation, focus, weather requests and open menus survive a selection.
export function useSelectionMotion(pane:RefObject<HTMLElement | null>, day:string, month:string, enabled:boolean) {
  const previous=useRef({day,month});
  useLayoutEffect(()=>{
    const old=previous.current;
    previous.current={day,month};
    const root=pane.current?.closest('[data-calendar-shell]');
    const flipped=old.month!==month;
    if(!root || !enabled || (!flipped && old.day===day))return;
    const quiet=window.matchMedia('(prefers-reduced-motion: reduce)');
    if(quiet.matches)return;
    const running:Animation[]=[];
    const enter=(selector:string,transform:string,duration=200)=>{
      root.querySelectorAll(selector).forEach(el=>{
        running.push(el.animate([{opacity:.38,transform},{opacity:1,transform:'none'}],
          {duration,easing:'cubic-bezier(.2,.72,.25,1)'}));
      });
    };
    enter('.calendar-wide-header > :first-child > :first-child, [data-calendar-footer], .calendar-weather-hero, .cw-glance, .date-focus','translateY(7px)');
    if(flipped)enter('[data-month-grid], [data-month-nav] > :first-child',
      'translateX('+(month>old.month?10:-10)+'px)',215);
    const stop=()=>running.forEach(animation=>animation.cancel());
    quiet.addEventListener('change',stop);
    return ()=>{quiet.removeEventListener('change',stop);stop();};
  },[pane,day,month,enabled]);
}
