import {useState} from 'react';
import type {ServiceView} from '../types';
import {isActive,serviceVisualState} from '../utils';

const key='lal:stars';
export function useLibrary(){
    const [filter,setFilter]=useState('全部');
    const [stars,setStars]=useState<string[]>(()=>{
        try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value:[]}catch{return []}
    });
    function star(id:string){
        const next=stars.includes(id)?stars.filter(v=>v!==id):[...stars,id];
        setStars(next);
        try{localStorage.setItem(key,JSON.stringify(next))}catch{/* session only */}
    }
    function matches(s:ServiceView){
        if(filter==='收藏')return stars.includes(s.id);
        if(filter==='运行中')return isActive(s);
        if(filter==='异常')return s.scriptStatus==='failed'||['invalid','failed','conflict','unreachable'].includes(serviceVisualState(s));
        return true;
    }
    return {filter,setFilter,stars,star,matches};
}
