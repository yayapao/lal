import {useState} from 'react';
import {Activity,ChevronDown,Code2,Terminal} from 'lucide-react';
import {SetHTTPCheck,InspectRuntime} from '../../wailsjs/lal/app';
import type {ServiceView,ResourceUsage} from '../types';
import {formatCPU,formatMemory} from '../utils';
import ResourceMonitor from './ResourceMonitor';

export default function WorkbenchTools({service,usage,history}:{service:ServiceView;usage?:ResourceUsage;history:ResourceUsage[]}) {
    const [panel,setPanel]=useState('');
    const [report,setReport]=useState('');
    const [error,setError]=useState('');
    const [busy,setBusy]=useState(false);
    const toggle=(name:string)=>setPanel(panel===name?'':name);
    async function check(){
        setBusy(true);setError('');
        try{await SetHTTPCheck(service.id,service.pid,!service.httpCheck)}
        catch(e){setError(String(e))}
        finally{setBusy(false)}
    }
    const inspect=async()=>{
        setReport('检查中');
        try{setReport(await InspectRuntime(service.id)+'\n'+new Date().toLocaleTimeString())}
        catch(error){setReport(String(error))}
    };
    return <>
        <div className="wb-tools">
            <button aria-expanded={panel==='env'} onClick={()=>toggle('env')}><Code2/>{service.projectType} · 环境<ChevronDown/></button>
            {!service.launchTargets?.length && service.url && service.status==='running' && <button disabled={busy} aria-pressed={!!service.httpCheck} title="每 5 秒 GET 本地服务地址，再次点击关闭" onClick={check}>{service.httpCheck?service.healthInfo:'检查 HTTP'}</button>}
            <button aria-expanded={panel==='cpu'} onClick={()=>toggle('cpu')}><Activity/>{usage?formatCPU(usage.cpuPercent)+' · '+formatMemory(usage.memoryBytes):'资源'}<ChevronDown/></button>
            {service.packageInfo && <button aria-expanded={panel==='npm'} onClick={()=>toggle('npm')}><Terminal/>npm {service.activeScript}<ChevronDown/></button>}
        </div>
        {error && <small role="alert">{error}</small>}
        {panel==='env' && <section className="wb-report"><code>{service.command}</code>
            <button onClick={inspect} disabled={report==='检查中'}>在可信目录检查工具版本</button>
            <pre>{report || '使用启动 Shell 检测，命令内部可能另行切换环境。'}</pre></section>}
        {panel==='cpu' && <ResourceMonitor service={service} usage={usage} history={history}/>}
    </>;
}
