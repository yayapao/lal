import {StartServices,StopServices} from '../../wailsjs/lal/app';
import type {BatchBusyState,ServiceView,OperationIssue} from '../types';
import {errorMessage} from '../utils';

export function createGroupRun({setOperationIssue,setBatchBusy,showToast,refreshState}:{
    setOperationIssue:(issue:OperationIssue|null)=>void;
    setBatchBusy:(state:BatchBusyState)=>void;
    showToast:(message:string)=>void;
    refreshState:()=>Promise<void>;
}){
    const groupRun=(items:ServiceView[],action:'start'|'stop',name:string)=>{
        items=items.filter(item=>action==='stop'||!item.port||item.port.previewOnly);
        if(!items.length){showToast('没有可操作的服务，已跳过占用端口');return}
        const verb=action==='start'?'启动':'停止';
        const onAction=async()=>{
            setOperationIssue(null);
            setBatchBusy('all-'+action as BatchBusyState);
            const failed:ServiceView[]=[];
            const errors:string[]=[];
            try{
                for(const item of items){
                    try{
                        const result=await (action==='start'?StartServices:StopServices)([item.id]);
                        if(result.errors?.length)throw Error(result.errors.join('\n'));
                    }catch(e){failed.push(item);errors.push(item.name+' · '+errorMessage(e))}
                    showToast(name+' · 已处理 '+(items.indexOf(item)+1)+'/'+items.length);
                }
                if(failed.length)setOperationIssue({title:name+' · '+failed.length+' 项失败',message:errors.join('\n'),actionLabel:'重试失败项',onAction:async()=>groupRun(failed,action,name)});
            }finally{setBatchBusy(null);await refreshState()}
        };
        setOperationIssue({title:verb+' '+name+' · '+items.length+' 项',message:'操作范围不受筛选影响，仅处理以下项目。\n'+items.map(s=>s.name+'  '+s.directory).join('\n'),actionLabel:verb,onAction});
    };
    return groupRun;
}
