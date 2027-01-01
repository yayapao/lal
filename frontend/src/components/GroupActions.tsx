import {Play,Square} from 'lucide-react';
import {isActive,isStoppable} from '../utils';
import type {ServiceView} from '../types';

export default function GroupActions({items,name,busy,run}:{items:ServiceView[];name:string;busy:boolean;run:(items:ServiceView[],action:'start'|'stop',name:string)=>void}){
    const start=items.filter(s=>!isActive(s)&&(!s.port||s.port.previewOnly));
    const stop=items.filter(isStoppable);
    return <div className="wb-group">
        <button disabled={busy||!start.length} title={'启动组 · '+start.length} aria-label={'启动组 '+name} onClick={()=>run(start,'start',name)}><Play/></button>
        <button disabled={busy||!stop.length} title={'停止组 · '+stop.length} aria-label={'停止组 '+name} onClick={()=>run(stop,'stop',name)}><Square/></button>
    </div>
}
