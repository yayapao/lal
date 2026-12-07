import PortNotice from './PortNotice';
import {portActionLabel} from '../hooks/usePortActions';
import {CircleAlert, ExternalLink, FolderOpen, LoaderCircle, MoreHorizontal, Play, Square} from 'lucide-react';
import type {KeyboardEvent} from 'react';
import ProjectIcon from './ProjectIcon';
import StatusLabel from './StatusLabel';
import GameBuildButton from './GameBuildButton';
import GodotWebPreview from './GodotWebPreview';
import {displayURL, formatCPU, formatMemory, isActive, serviceVisualState} from '../utils';
import type {BuildRequest, ResourceUsage, ServiceView} from '../types';

const engineLabels: Record<string, string> = {
    godot: 'Godot',
    unity: 'Unity',
    phaser: 'Phaser',
    node: 'Web Game',
    generic: 'Game',
};

export default function GameCard({service, selected, busy, usage, iconURL, lanIPv4, onSelect, onToggle, onBuild, onModeChange, onReveal, onOpenURL, onMenu, onWebChanged, onWebError}: {
    service: ServiceView; selected: boolean; busy: boolean; usage?: ResourceUsage; iconURL?: string; lanIPv4: string;
    onSelect: () => void; onToggle: () => void; onReveal: () => void; onOpenURL: () => void;
    onBuild: (request?: BuildRequest) => void;
    onModeChange: (mode: 'release' | 'debug') => void;
    onMenu: (event: React.MouseEvent<HTMLButtonElement>) => void;
    onWebChanged: () => Promise<void>; onWebError: (message: string) => void;
}) {
    const release = service.launchMode === 'release';
    const modeLabel = release ? '正式版' : 'Debug';
    const building = service.status === 'building';
    const buildFirst = release && Boolean(service.buildCommand && service.buildBeforeLaunch);
    const startLabel = buildFirst ? '构建并启动' : `启动 ${modeLabel}`;
    const portLabel = portActionLabel(service);
    const toggleLabel = portLabel || (building ? '取消构建' : isActive(service) ? `停止 ${modeLabel}` : startLabel);
    const transition = service.status === 'starting' || service.status === 'stopping';
    const engine = service.projectType in engineLabels ? service.projectType : 'generic';
    const tone = Array.from(service.name).reduce((hash, char) => Math.imul(hash ^ char.codePointAt(0)!, 16777619) >>> 0, 2166136261) % 6;
    const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        if ((event.target as HTMLElement).closest('button, input')) return;
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(); }
    };
    return <article className={`game-card engine-${engine} state-${serviceVisualState(service)}${selected ? ' is-selected' : ''}`}
        data-tone={tone} onClick={onSelect} onKeyDown={handleKeyDown} tabIndex={0} aria-current={selected}>
        <div className="game-card-top">
            <ProjectIcon projectType={service.projectType} projectName={service.name} iconURL={iconURL}/>
            <div className="game-identity"><div className="game-name-line"><h3 title={service.name}>{service.name}</h3>
                <button type="button" className={`icon-button game-play${isActive(service) ? ' is-stoppable' : ''}`} onClick={event => { event.stopPropagation(); onToggle(); }}
                    disabled={busy || transition || !service.pathExists || (!isActive(service) && buildFirst && service.godotWeb?.status === 'running')}
                    title={toggleLabel} aria-label={portLabel ? `${portLabel} ${service.name}` : isActive(service) ? `${building ? '取消构建' : '停止'} ${service.name}` : `${startLabel} ${service.name}`}>
                    {busy || transition ? <LoaderCircle className="spin" size={15}/> : isActive(service) ? <Square size={13}/> : <Play size={16}/>}
                </button></div><div className="game-metadata"><span className="game-engine">{engineLabels[engine]}</span><span className="game-metadata-separator" aria-hidden="true">·</span>
                <StatusLabel service={service} compact/></div></div>
            <button className="icon-button game-menu" type="button" aria-label={`${service.name} 更多操作`} title="更多操作" onClick={event => { event.stopPropagation(); onMenu(event); }}><MoreHorizontal size={17}/></button>
        </div>
        {!service.pathExists && <div className="game-error"><CircleAlert size={12}/>项目目录不可用</div>}
        {building && service.activeBuildName && <div className="game-build-progress">{service.activeBuildName}</div>}
        {((service.url && !service.godotWeb) || isActive(service)) && <div className="game-runtime-line">
            {service.url && !service.godotWeb && <button className="game-url" type="button" onClick={event => { event.stopPropagation(); onOpenURL(); }}><ExternalLink size={11}/><span>{displayURL(service.url)}</span></button>}
            {isActive(service) && <span className="game-usage">CPU {formatCPU(usage?.cpuPercent ?? 0)} · MEM {formatMemory(usage?.memoryBytes ?? 0)}</span>}
        </div>}
        {service.lastError && !(service.port && service.lastError.startsWith('启动失败：端口')) && <div className="game-error" title={service.lastError}>{service.lastError}</div>}
        {!service.port?.previewOnly && <PortNotice service={service}/>}
        <div className="game-controls">
            <div className="game-mode-switch" role="group" aria-label={`${service.name} 启动模式`}>
                {(['release', 'debug'] as const).map(mode => <button type="button" key={mode} aria-pressed={(mode === 'release') === release}
                    disabled={busy || transition || isActive(service)} title={mode === 'release' && !service.releaseCommand ? '配置正式版启动命令' : isActive(service) ? '停止游戏后可切换' : mode === 'release' ? buildFirst ? '启动前构建并导出' : '已导出的版本' : '当前源码'}
                    onClick={event => { event.stopPropagation(); onModeChange(mode); }}>{mode === 'release' ? '正式' : 'Debug'}</button>)}
            </div>
            <div className="game-actions">
                <GameBuildButton service={service} onBuild={onBuild} disabled={busy || isActive(service) || service.godotWeb?.status === 'running' || !service.pathExists}/>
                <button type="button" className="game-action game-reveal" onClick={event => { event.stopPropagation(); onReveal(); }} disabled={!service.pathExists}
                    aria-label={`在 Finder 中显示 ${service.name}`} title="在 Finder 中显示"><FolderOpen size={14}/><span>Finder</span></button>
            </div>
        </div>
        {service.projectType === 'godot' && <GodotWebPreview service={service} lanIPv4={lanIPv4} onChanged={onWebChanged} onError={onWebError}/>}
    </article>;
}
