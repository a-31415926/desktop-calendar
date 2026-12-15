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
    const enter=(selector:string,dx=0)=>{
      root.querySelectorAll(selector).forEach(el=>{
        running.push(el.animate([{opacity:.84,transform:'translateX('+dx+'px)'},{opacity:1,transform:'none'}],
          {duration:165,easing:'cubic-bezier(.2,.72,.25,1)'}));
      });
    };
    // Never animate frosted containers or the top bar. Opacity on a parent
    // changes the backdrop sampling surface and causes a flash in WebView2.
    if(old.day!==day) enter('.wh-primary, .wh-meta, .df-day, .df-offset, [data-yi-ji]');
    if(flipped) enter('[data-month-grid], [data-month-nav] > :first-child',month>old.month?4:-4);
    const stop=()=>running.forEach(animation=>animation.cancel());
    quiet.addEventListener('change',stop);
    return ()=>{quiet.removeEventListener('change',stop);stop();};
  },[pane,day,month,enabled]);
}
