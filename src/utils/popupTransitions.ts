type After = 'open-main' | undefined;
interface Effects {
  visible:(value:boolean)=>void;
  schedule:(callback:()=>void,ms:number)=>unknown;
  cancel:(handle:unknown)=>void;
  requestClose:(epoch:number)=>Promise<unknown>;
  finishHide:(epoch:number)=>Promise<boolean>;
  afterHide:(epoch:number)=>Promise<unknown>;
  error:(error:unknown)=>void;
}
/** Late native events and expired animation timers belong to their own opening. */
export function popupTransitions(effects:Effects) {
  let epoch=0, wanted=false, timer:unknown, after:After;
  const clear=()=>{if(timer!==undefined){effects.cancel(timer);timer=undefined;}};
  return {
    enter(next:number) {
      if(next<epoch)return;
      epoch=next;wanted=true;after=undefined;clear();
      // Always restore the rendered surface. Native and renderer visibility can drift.
      effects.visible(true);
    },
    exit(next:number,then?:After) {
      if(next<epoch)return;
      if(next===epoch&&!wanted&&timer!==undefined){after=then??after;return;}
      epoch=next;wanted=false;after=then??after;clear();effects.visible(false);
      timer=effects.schedule(()=>{
        timer=undefined;
        if(wanted||epoch!==next)return;
        void effects.finishHide(next).then(async hidden=>{
          if(hidden&&!wanted&&epoch===next&&after==='open-main'){
            after=undefined;await effects.afterHide(next);
          }
        }).catch(effects.error);
      },167);
      // Register the transition before native acknowledgement can echo a hide event.
      void effects.requestClose(next).catch(effects.error);
    },
    current:()=>epoch,
    dispose:clear,
  };
}


// A successful ready notification can consume a pending click. Never send it
// twice just because reading the subsequent visibility snapshot failed.
export async function syncPopupReady(
  notify:()=>Promise<unknown>,
  snapshot:()=>Promise<{epoch:number;visible:boolean}>,
  cancelled:()=>boolean,
  wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms)),
) {
  let notified=false;
  for (const delay of [0,125,250,500,1000,2000]) {
    if(delay)await wait(delay);
    if(cancelled())return;
    try {
      if(!notified){
        await notify();
        notified=true;
      }
      if(cancelled())return;
      const result=await snapshot();
      if(!cancelled())return result;
      return;
    } catch (error) {
      if(cancelled())return;
      if(delay===2000)throw error;
    }
  }
}
