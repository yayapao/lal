import {useState} from 'react';
import {Browser} from '@wailsio/runtime';
import {ExternalLink, Globe, LoaderCircle, Play, Square} from 'lucide-react';
import {OpenGodotWeb, StartGodotWeb, StopGodotWeb} from '../../wailsjs/lal/app';
import type {ServiceView} from '../types';
import {displayURL, errorMessage} from '../utils';
import NetworkCopyButton from './NetworkCopyButton';
import {useGodotLANURL} from '../hooks/useGodotLANURL';
import '../styles/godot-web.css';

export default function GodotWebPreview({service, lanIPv4, onChanged, onError}: {
    service: ServiceView; lanIPv4: string; onChanged: () => Promise<void>; onError: (message: string) => void;
}) {
    const [busy, setBusy] = useState(false);
    const lan = useGodotLANURL(service, lanIPv4);
    const web = service.godotWeb;
    if (!web) return null;
    const external = web.status === 'external';
    const running = web.status === 'running' || external;
    const building = service.status === 'building';
    const label = running ? '运行中' : web.status === 'failed' ? '启动失败' : web.available ? '已停止' : '待导出';
    const openLAN = async () => {
        try { await Browser.OpenURL(lan.url); } catch (error) { onError(errorMessage(error)); }
    };
    const action = async (operation: 'start' | 'stop' | 'open') => {
        setBusy(true);
        try {
            if (operation === 'stop') await StopGodotWeb(service.id);
            else {
                if (operation === 'start') await StartGodotWeb(service.id);
                await OpenGodotWeb(service.id);
            }
        } catch (error) {
            onError(errorMessage(error));
        } finally {
            try { await onChanged(); } finally { setBusy(false); }
        }
    };
    return <section className={`godot-web state-${web.status}`} aria-label={`${service.name} 浏览器服务`}>
        <div className="godot-web-row">
            <span className="godot-web-kind"><Globe size={13}/><span>{running && lan.url ? '局域网' : '浏览器游玩'}</span></span>
            {running && (lan.url ? <button className="godot-web-lan" type="button" title={`局域网游玩：${lan.url}`} aria-label={`局域网游玩 ${service.name}：${lan.url}`}
                onClick={event => { event.stopPropagation(); void openLAN(); }}>{displayURL(lan.url)}</button>
                : <span className="godot-web-status" role="status">{lan.loading ? '获取地址…' : lanIPv4 ? '局域网不可达' : '未连接局域网'}</span>)}
            <div className="godot-web-actions" onClick={event => event.stopPropagation()}>
                {running ? <>
                    {lan.url ? <NetworkCopyButton value={lan.url} label={`${service.name} 局域网游玩地址`} onError={onError}/>
                        : <button type="button" className="game-action" disabled={busy} aria-label={`打开游玩 ${service.name}`} title="在本机打开浏览器游玩"
                            onClick={() => void action('open')}>{busy ? <LoaderCircle size={13} className="spin"/> : <ExternalLink size={13}/>}本机打开</button>}
                    {!external && <button type="button" className="game-action stop" disabled={busy} aria-label={`停止浏览器服务 ${service.name}`} title="停止浏览器服务"
                        onClick={() => void action('stop')}>{busy ? <LoaderCircle size={13} className="spin"/> : <Square size={11}/>}</button>}
                </> : <button type="button" className="game-action godot-web-start" disabled={busy || !web.available || building || !service.pathExists}
                    aria-label={`启动浏览器 ${service.name}`} title={building ? '等待构建完成后启动' : web.lastError || '在浏览器中游玩'}
                    onClick={() => void action('start')}>{busy ? <LoaderCircle size={13} className="spin"/> : <Play size={12}/>}启动</button>}
            </div>
        </div>
        <span className="sr-only" role="status" aria-label={`浏览器服务：${label}`}>{label}</span>
        {web.lastError && <div className="godot-web-error" title={web.lastError}>{web.lastError}</div>}
    </section>;
}
