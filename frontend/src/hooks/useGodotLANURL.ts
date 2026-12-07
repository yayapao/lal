import {useEffect, useState} from 'react';
import {GetGodotWebLANURL} from '../../wailsjs/lal/app';
import type {ServiceView} from '../types';

export function useGodotLANURL(service: ServiceView, lanIPv4: string) {
    const running = ['running', 'external'].includes(service.godotWeb?.status ?? '');
    const key = JSON.stringify([service.id, service.godotWeb?.url, running, lanIPv4]);
    const [result, setResult] = useState({key: '', url: ''});
    useEffect(() => {
        if (!running || !lanIPv4) return;
        let active = true;
        const check = async () => {
            let url = '';
            try { url = await GetGodotWebLANURL(service.id, lanIPv4); } catch { /* The local game remains usable when the LAN probe fails. */ }
            if (active) setResult({key, url});
        };
        void check();
        const timer = window.setInterval(() => void check(), 15_000);
        return () => { active = false; window.clearInterval(timer); };
    }, [service.id, key, running, lanIPv4]);
    const current = running && Boolean(lanIPv4) && result.key === key;
    return {url: current ? result.url : '', loading: running && Boolean(lanIPv4) && !current};
}
