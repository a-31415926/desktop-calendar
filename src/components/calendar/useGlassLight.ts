import {useEffect, useRef} from 'react';

/** Track light on the rim only, without triggering React renders or moving text. */
export function useGlassLight(enabled:boolean) {
  const ref=useRef<HTMLElement>(null);
  useEffect(()=>{
    const el=ref.current;
    if(!el || !enabled) return;
    const quiet=matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)');
    let frame=0, x=0, y=0;
    function clear() {
      cancelAnimationFrame(frame);
      frame=0;
      el!.removeAttribute('data-lit');
    }
    const move=(e:PointerEvent)=>{
      if(quiet.matches || e.pointerType==='touch') return;
      x=e.clientX; y=e.clientY;
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const bounds=el.getBoundingClientRect();
        if(!bounds.width||!bounds.height)return;
        el.style.setProperty('--lx', ((x-bounds.left)*100/bounds.width).toFixed(1)+'%');
        el.style.setProperty('--ly', ((y-bounds.top)*100/bounds.height).toFixed(1)+'%');
        el.setAttribute('data-lit','');
      });
    };
    el.addEventListener('pointermove',move,{passive:true});
    el.addEventListener('pointerleave',clear);
    quiet.addEventListener('change',clear);
    return ()=>{
      clear();
      el.removeEventListener('pointermove',move);
      el.removeEventListener('pointerleave',clear);
      quiet.removeEventListener('change',clear);
    };
  },[enabled]);
  return ref;
}
