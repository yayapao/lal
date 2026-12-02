import {useCallback, useEffect, useRef, useState} from 'react';
import {CancelLLMTest, GetLLMCapabilities, GetLLMSettings, SaveLLMSettings, TestLLMProvider} from '../../wailsjs/lal/app';
import type {CapabilityConfig, CapabilityDefinition} from '../../wailsjs/lal/internal/llm/models';
import {newProvider, providerInput, settingsDraft} from '../llmSettings';
import type {ProviderDraft, ProviderTest, SettingsDraft} from '../llmSettings';
import {errorMessage} from '../utils';

export function useLLMSettings() {
    const [draft, setDraft] = useState<SettingsDraft | null>(null);
    const [definitions, setDefinitions] = useState<CapabilityDefinition[]>([]);
    const [baseline, setBaseline] = useState('');
    const [expanded, setExpanded] = useState<string[]>([]);
    const [tests, setTests] = useState<Record<string, ProviderTest>>({});
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const mounted = useRef(false);
    const pending = useRef(new Map<string, string>());

    const load = useCallback(async () => {
        setError('');
        try {
            const [settings, catalog] = await Promise.all([GetLLMSettings(), GetLLMCapabilities()]);
            const next = settingsDraft(settings, catalog);
            if (!mounted.current) return;
            setDefinitions(catalog);
            setDraft(next); setBaseline(JSON.stringify(next));
            setExpanded([next.activeProviderId || next.providers[0]?.id || '']);
        } catch (error) { if (mounted.current) setError(errorMessage(error)); }
    }, []);

    useEffect(() => {
        mounted.current = true;
        void load();
        const requests = pending.current;
        return () => {
            mounted.current = false;
            for (const id of requests.values()) void CancelLLMTest(id).catch(() => {});
            requests.clear();
        };
    }, [load]);

    const change = (next: SettingsDraft) => { setDraft(next); setSaved(false); setError(''); };
    const update = (id: string, patch: Partial<ProviderDraft>) => {
        if (draft) change({...draft, providers: draft.providers.map(p => p.id === id ? {...p, ...patch} : p)});
    };
    const add = () => {
        if (!draft) return;
        const provider = newProvider(draft.providers.length + 1);
        change({...draft, providers: [...draft.providers, provider], activeProviderId: draft.activeProviderId || provider.id});
        setExpanded(ids => [...ids, provider.id]);
    };
    const remove = (id: string) => {
        if (!draft) return;
        const testID = pending.current.get(id);
        if (testID) { void CancelLLMTest(testID).catch(() => {}); pending.current.delete(id); }
        change({...draft, providers: draft.providers.filter(p => p.id !== id), activeProviderId: draft.activeProviderId === id ? '' : draft.activeProviderId});
    };
    const save = async () => {
        if (!draft) return;
        for (const id of pending.current.values()) void CancelLLMTest(id).catch(() => {});
        pending.current.clear();
        setTests({});
        setError(''); setSaving(true); setSaved(false);
        try {
            const next = settingsDraft(await SaveLLMSettings({...draft, providers: draft.providers.map(providerInput)}), definitions);
            if (!mounted.current) return;
            setDraft(next); setBaseline(JSON.stringify(next)); setSaved(true); setTests({});
        } catch (error) { if (mounted.current) setError(errorMessage(error)); }
        finally { if (mounted.current) setSaving(false); }
    };
    const test = async (provider: ProviderDraft) => {
        if (pending.current.has(provider.id)) return;
        const id = crypto.randomUUID();
        const signature = JSON.stringify(provider);
        pending.current.set(provider.id, id);
        setTests(current => ({...current, [provider.id]: {signature, status: 'running', message: '正在发送测试请求…'}}));
        try {
            const result = await TestLLMProvider(id, providerInput(provider));
            if (mounted.current && pending.current.get(provider.id) === id) setTests(current => ({...current,
                [provider.id]: {signature, status: 'success', message: `测试成功 · ${result.elapsedMs} ms · ${result.reply}`}}));
        } catch (error) {
            if (mounted.current && pending.current.get(provider.id) === id) setTests(current => ({...current,
                [provider.id]: {signature, status: 'error', message: errorMessage(error)}}));
        } finally { if (pending.current.get(provider.id) === id) pending.current.delete(provider.id); }
    };
    const cancelTest = (id: string) => {
        const testID = pending.current.get(id);
        if (testID) void CancelLLMTest(testID).catch(() => {});
    };
    const updateCapability = (id: string, patch: Partial<CapabilityConfig>) => {
        if (draft) change({...draft, capabilities: draft.capabilities.map(config => config.id === id ? {...config, ...patch} : config)});
    };
    return {draft, definitions, expanded, tests, error, saving, saved, dirty: !!draft && JSON.stringify(draft) !== baseline,
        updateCapability,
        load, update, add, remove, save, test, cancelTest,
        setActive: (id: string) => draft && change({...draft, activeProviderId: draft.activeProviderId === id ? '' : id}),
        toggle: (id: string) => setExpanded(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id])};
}
