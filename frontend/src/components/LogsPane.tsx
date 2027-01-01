import {Download, ExternalLink, ListEnd, LoaderCircle, TerminalSquare, Trash2} from 'lucide-react';
import LogLine, {groupLogEntries} from '../LogLine';
import GitBadge from './GitBadge';
import PackagePanel from './PackagePanel';
import ResourceMonitor from './ResourceMonitor';
import StatusLabel from './StatusLabel';
import {displayURL} from '../utils';
import type {AppModule, GitStatus, LogEntry, ResourceUsage, ServiceView} from '../types';
import {gitCounts} from '../gitUtils';
import WorkbenchTools from './WorkbenchTools';
import LogFinder from './LogFinder';
import {useState,useLayoutEffect, useMemo, useRef} from 'react';
import {analyzeBuildLogs, createRepairPrompt, failurePosition} from '../buildDiagnostics';
import BuildFailureActions from './BuildFailureActions';
import ProjectIcon from './ProjectIcon';
import GamepadIcon from './GamepadIcon';

export default function LogsPane({service, selectedTargetId, onSelectTarget, logs, logBlocks, autoScroll, onToggleAutoScroll, downloadingLogs, onDownloadLogs,
    onClearLogs, scriptBusy, onRunScript, onStopScript, usage, history, onOpenURL, gitStatus, onOpenGit, module = 'service', iconURL}: {
    iconURL?: string;
    service: ServiceView | null;
    selectedTargetId: string;
    onSelectTarget: (id: string) => void;
    gitStatus?: GitStatus;
    onOpenGit: () => void;
    logs: LogEntry[];
    logBlocks: ReturnType<typeof groupLogEntries>;
    autoScroll: boolean;
    onToggleAutoScroll: () => void;
    downloadingLogs: boolean;
    onDownloadLogs: () => void;
    onClearLogs: () => void;
    scriptBusy: boolean;
    onRunScript: (service: ServiceView, scriptName: string) => void;
    onStopScript: (service: ServiceView) => void;
    usage?: ResourceUsage;
    history: ResourceUsage[];
    onOpenURL: (service: ServiceView) => void;
    module?: AppModule;
}) {
    const selectedTarget = service?.targetViews?.find(target => target.id === selectedTargetId);
    const activeFilter = selectedTarget?.id ?? '';
    const [source,setSource]=useState<string|null>(null);
    useLayoutEffect(()=>setSource(null),[service?.id]);
    const runs=useMemo(()=>[...new Set(logs.map(e=>e.run).filter((r):r is string=>!!r))].reverse(),[logs]);
    const lastRun=useRef(runs[0]);
    useLayoutEffect(()=>{
        if(autoScroll && lastRun.current!==runs[0])setSource(null);
        lastRun.current=runs[0];
    },[runs,autoScroll]);
    const currentRun=activeFilter?'':source!==null && (!source || runs.includes(source))?source:runs[0]??'';
    const visibleLogs=useMemo(()=>logs.filter(e=>(e.run??'')===currentRun && (!activeFilter||e.targetId===activeFilter)),[logs,currentRun,activeFilter]);
    const visibleBlocks = useMemo(()=>activeFilter || runs.length ? groupLogEntries(visibleLogs) : logBlocks,[visibleLogs,activeFilter,runs,logBlocks]);
    const diagnosticsService = selectedTarget ?? service;
    const urlService = selectedTarget ?? service;
    const viewportRef = useRef<HTMLDivElement>(null);
    const noun = module === 'game' ? '游戏' : '服务';
    const diagnostics = useMemo(() => analyzeBuildLogs(service && logs.every(entry => entry.serviceId === service.id) ? visibleBlocks : [], diagnosticsService), [visibleBlocks, logs, service, diagnosticsService]);
    const repairPrompt = useMemo(() => diagnosticsService && diagnostics.latest
        ? createRepairPrompt(diagnosticsService, visibleBlocks, diagnostics.latest) : '', [diagnosticsService, visibleBlocks, diagnostics.latest]);
    useLayoutEffect(() => {
        if (autoScroll && viewportRef.current) viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
    }, [logs, autoScroll, service?.id, activeFilter,currentRun]);
    return <section className="logs-pane" aria-label={`${noun}日志`}>
        <div className="log-heading">
            <div className="log-title">{module === 'game' ? service ? <ProjectIcon projectType={service.projectType} projectName={service.name} iconURL={iconURL}/> : <GamepadIcon size={20}/> : <TerminalSquare size={17}/>}
                <span>{service?.name ?? `${noun}日志`}</span>{service && <StatusLabel service={service} compact/>}</div>
            <div className="log-actions">
                {Boolean(service?.launchTargets?.length) && <select className={`target-log-select${activeFilter ? ' is-filtered' : ''}`} aria-label="日志进程" value={activeFilter} onChange={event => onSelectTarget(event.target.value)}><option value="">全部进程</option>{service?.targetViews?.map(target => <option key={target.id} value={target.id}>{target.name}</option>)}</select>}
                {urlService?.url && <button className="log-url" type="button" onClick={() => void onOpenURL(urlService)} title={`打开 ${urlService.url}`}>
                    <ExternalLink size={13}/><span>{displayURL(urlService.url)}</span>
                </button>}
                <button className={autoScroll ? 'icon-button subtle is-pressed' : 'icon-button subtle'} type="button" role="switch" aria-checked={autoScroll}
                    onClick={onToggleAutoScroll} aria-label="自动跟随日志" title="自动跟随日志" disabled={!service}><ListEnd size={16}/></button>
                <button className="icon-button subtle" type="button" onClick={onDownloadLogs} aria-label={activeFilter || runs.length ? '下载全部进程日志' : '下载日志'} title={activeFilter || runs.length ? '下载全部进程日志' : '下载日志'}
                    disabled={!service || logs.length === 0 || downloadingLogs}>{downloadingLogs ? <LoaderCircle className="spin" size={16}/> : <Download size={16}/>}</button>
                <button className="icon-button subtle" type="button" onClick={()=>{if(window.confirm('清空此项目全部进程和脚本记录？'))onClearLogs()}} aria-label={activeFilter || runs.length ? '清空全部进程日志' : '清空日志'} title={activeFilter || runs.length ? '清空全部进程日志' : '清空日志'} disabled={!service || logs.length === 0}><Trash2 size={16}/></button>
            </div>
        </div>
        {service && <div className="log-git-summary"><GitBadge status={gitStatus} name={service.name} onOpen={onOpenGit}/>
            <span>{gitStatus && gitCounts(gitStatus)}</span><button className="text-button" type="button" onClick={onOpenGit}>Git 详情</button></div>}
        {service && module==='service'?<WorkbenchTools key={service.directory+service.id} service={service} usage={usage} history={history}/>:<ResourceMonitor service={service} usage={usage} history={history}/>}
        {service?.packageInfo && <PackagePanel key={service.id} service={service} busy={scriptBusy}
            onRun={scriptName => onRunScript(service, scriptName)} onStop={() => onStopScript(service)}/>}
        <div className="wb-bar">
            {runs.length>0 && !activeFilter?<select aria-label="日志来源" value={currentRun} onChange={e=>setSource(e.target.value)}>
            <option value="">服务日志</option>{runs.map(run=><option key={run} value={run}>{run.slice(run.indexOf(' ')+1)} · {new Date(run.split(' ')[0]).toLocaleTimeString()}</option>)}</select>:<strong>运行日志</strong>}
            {visibleLogs.length>=1200 && <small>仅保留最近 1200 条</small>}
            {!autoScroll && <button onClick={onToggleAutoScroll}>回到最新 ↓</button>}
            <LogFinder key={service?.id} blocks={visibleBlocks} viewport={viewportRef} pause={()=>{if(autoScroll)onToggleAutoScroll()}}/>
        </div>
        {service && repairPrompt && <BuildFailureActions key={`${service.id}-${diagnostics.latest?.end}-${visibleBlocks[diagnostics.latest!.end].timestamp}`}
            service={diagnosticsService ?? service} summary={visibleBlocks[diagnostics.latest!.start].text.split('\n')[0].slice(0,140)} prompt={repairPrompt} locate={()=>{if(autoScroll)onToggleAutoScroll();viewportRef.current?.querySelectorAll('.log-line')[diagnostics.latest!.start]?.scrollIntoView?.({block:'center'})}}
            retry={currentRun && !scriptBusy && service.scriptStatus!=='running'?()=>{setSource(null);onRunScript(service,currentRun.slice(currentRun.indexOf(' ')+1))}:undefined}/>}
        <div className="log-viewport" ref={viewportRef} onWheel={e=>{if(e.deltaY<0 && autoScroll)onToggleAutoScroll()}}>
            {!service ? <div className="console-empty">未选择{noun}</div>
                : visibleLogs.length === 0 ? <div className="console-empty">暂无日志</div>
                    : <div className="log-lines">{visibleBlocks.map((entry, index) => (
                        <LogLine entry={entry} fallbackService={selectedTarget?.name ?? service.name} failurePosition={failurePosition(diagnostics.ranges, index)} key={`${entry.timestamp}-${index}`}/>
                    ))}</div>}
        </div>
        {service && <div className="console-footer"><span>{service.directory}</span><span className="console-log-scope">{selectedTarget && <span className="console-target">{selectedTarget.name}</span>}<span>{visibleLogs.length} 行</span></span></div>}
    </section>;
}
