import {useEffect,useRef,useState,type RefObject} from 'react';
import {Search,ArrowUp,ArrowDown,X} from 'lucide-react';
import type {LogLineEntry} from '../LogLine';

export default function LogFinder({blocks,viewport,pause}:{blocks:LogLineEntry[];viewport:RefObject<HTMLDivElement|null>;pause:()=>void}){
    const [query,setQuery]=useState('');
    const [position,setPosition]=useState(0);
    const input=useRef<HTMLInputElement>(null);
    const hits=blocks.flatMap((entry,i)=>query && entry.text.toLowerCase().includes(query.toLowerCase())?[i]:[]);
    const index=position%Math.max(hits.length,1);
    const move=(step:number)=>setPosition((index+step+hits.length)%Math.max(hits.length,1));
    useEffect(()=>{
        const focus=(e:KeyboardEvent)=>{
            if(!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='f'||document.querySelector('[role=dialog],[role=alertdialog]'))return;
            if(e.target instanceof HTMLElement && e.target.closest('input,textarea,select') && e.target!==input.current)return;
            e.preventDefault();input.current?.focus();input.current?.select();
        };
        window.addEventListener('keydown',focus);
        return ()=>window.removeEventListener('keydown',focus);
    },[]);
    const hit=hits[index];
    useEffect(()=>{
        const row=viewport.current?.querySelectorAll('.log-line')[hit];
        row?.classList.add('wb-hit');
        row?.scrollIntoView?.({block:'center'});
        return ()=>row?.classList.remove('wb-hit');
    },[hit,viewport,blocks[hit]?.timestamp]);
    return <div className="wb-find"><Search/><input ref={input} placeholder="查找日志  ⌘F" aria-label="查找日志" value={query}
        onChange={e=>{setQuery(e.target.value);setPosition(0);pause()}}
        onKeyDown={e=>{if(e.key==='Enter')move(e.shiftKey?-1:1);if(e.key==='Escape'){setQuery('');input.current?.blur()}}}/>
        {query && <><small>{hits.length?index+1:0}/{hits.length}</small>
        <button aria-label="上一条" onClick={()=>move(-1)}><ArrowUp/></button>
        <button aria-label="下一条" onClick={()=>move(1)}><ArrowDown/></button>
        <button aria-label="清除查找" onClick={()=>setQuery('')}><X/></button></>}
    </div>
}
