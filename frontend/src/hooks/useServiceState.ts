import {useCallback, useEffect, useRef, useState} from 'react';
import {GetAppState, GetLogs} from '../../wailsjs/lal/app';
import * as main from '../../wailsjs/lal/internal/launcher/models';
import {Events} from '@wailsio/runtime';
import type {LogEntry, ServiceView} from '../types';
import {errorMessage} from '../utils';

export function useServiceState(showToast: (message: string, kind?: 'success' | 'error') => void) {
    const [services, setServices] = useState<ServiceView[]>([]);
    const [workspaces, setWorkspaces] = useState<string[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [iconRefreshKey, setIconRefreshKey] = useState(0);
    const selectedIdRef = useRef('');
    const refreshSequence = useRef(0);
    const logGeneration=useRef(0);

    const refreshState = useCallback(async (forceIconRefresh = false) => {
        const sequence = ++refreshSequence.current;
        try {
            const state = await GetAppState();
            if (sequence !== refreshSequence.current) return;
            const nextServices = state.services ?? [];
            setServices(nextServices);
            setWorkspaces([...new Set([...(state.workspaces ?? []), ...nextServices.map(service => service.workspace ?? '').filter(Boolean)])]);
            if (forceIconRefresh) setIconRefreshKey(current => current + 1);
            setSelectedId(current => current && nextServices.some(service => service.id === current)
                ? current
                : nextServices[0]?.id ?? '');
            setCheckedIds(current => {
                const validIDs = new Set(nextServices.map(service => service.id));
                const next = new Set([...current].filter(id => validIDs.has(id)));
                return next.size === current.size ? current : next;
            });
            if (state.warning) showToast(state.warning, 'error');
        } catch (error) {
            showToast(errorMessage(error), 'error');
        } finally {
            setLoading(false);
        }
    }, [showToast]);

    useEffect(() => {
        void refreshState();
        const offState = Events.On('service:state', () => void refreshState());
        const offServices = Events.On('services:changed', () => void refreshState());
        const offLog = Events.On('service:log', event => {
            const entry = main.LogEntry.createFrom(event.data);
            if (entry.serviceId !== selectedIdRef.current) return;
            setLogs(current => {
                const next=[...current,entry];
                const runs=new Set<string>();
                let count=0;
                for(let i=next.length-1;i>=0;i--){
                    const run=next[i].run;
                    if(run)runs.add(run);
                    if((run===entry.run && ++count>1200)||runs.size>3){
                        const old=next[i];
                        return runs.size>3?next.filter(e=>e.run!==old.run):next.filter(e=>e!==old);
                    }
                }
                return next;
            });
        });
        const offClear = Events.On('service:logs-cleared', event => {
            if (event.data.serviceId === selectedIdRef.current) {
                logGeneration.current++;
                setLogs([]);
            }
        });
        let polling = false;
        const poll = async () => {
            if (polling || document.hidden) return;
            polling = true;
            try { await refreshState(); } finally { polling = false; }
        };
        const timer = window.setInterval(() => void poll(), 5000);
        window.addEventListener('focus', poll);
        return () => { window.clearInterval(timer); window.removeEventListener('focus', poll); offState(); offServices(); offLog(); offClear(); };
    }, [refreshState]);

    useEffect(() => {
        selectedIdRef.current = selectedId;
        setLogs([]);
        if (!selectedId) return;
        let current = true;
        const generation=logGeneration.current;
        GetLogs(selectedId)
            .then(entries => { if (current && generation===logGeneration.current) setLogs(live=>{
                const snapshot=entries??[];
                const seen=new Set(snapshot.map(e=>e.timestamp));
                return [...snapshot,...live.filter(e=>!seen.has(e.timestamp))];
            }); })
            .catch(error => showToast(errorMessage(error), 'error'));
        return () => { current = false; };
    }, [selectedId, showToast, iconRefreshKey]);

    return {services, workspaces, selectedId, setSelectedId, checkedIds, setCheckedIds, logs, setLogs, loading, refreshState, iconRefreshKey};
}
