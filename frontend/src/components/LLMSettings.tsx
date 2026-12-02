import {ArrowLeft, Bot, Check, LoaderCircle, Plus, Settings, Sparkles} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {useLLMSettings} from '../hooks/useLLMSettings';
import LLMProviderCard from './LLMProviderCard';
import LLMCapabilitiesPanel from './LLMCapabilitiesPanel';
import '../styles/llm-settings.css';

export default function LLMSettings({onClose}: {onClose: () => void}) {
    const settings = useLLMSettings();
    const {draft, saving, dirty} = settings;
    const [discard, setDiscard] = useState(false);
    const [page, setPage] = useState<'models' | 'capabilities'>('models');
    const root = useRef<HTMLElement>(null);
    const close = () => { if (saving) return; if (dirty) setDiscard(true); else onClose(); };
    const closeRef = useRef(close);
    closeRef.current = close;
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        root.current?.querySelector<HTMLButtonElement>('button')?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (document.querySelector('[data-slot="select-content"]')) return;
            if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeRef.current(); }
            if (event.key !== 'Tab') return;
            const controls = [...(root.current?.querySelectorAll<HTMLElement>('button, input, textarea, select, summary, [tabindex="0"]') ?? [])]
                .filter(element => !element.matches(':disabled') && !element.closest('[hidden]') && element.getClientRects().length);
            const first = controls[0], last = controls.at(-1);
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        };
        window.addEventListener('keydown', onKey, true);
        return () => { window.removeEventListener('keydown', onKey, true); queueMicrotask(() => previous?.focus()); };
    }, []);
    return <section ref={root} className="llm-settings" role="dialog" aria-modal="true" aria-labelledby="llm-settings-title">
        <header className="llm-settings-header"><button className="icon-button subtle" type="button" aria-label="返回项目" disabled={saving} onClick={close}><ArrowLeft size={17}/></button>
            <Settings size={17}/><h1 id="llm-settings-title">设置</h1></header>
        <div className="llm-settings-layout">
            <nav className="llm-settings-nav" aria-label="设置分类">
                <button type="button" aria-current={page === 'models' ? 'page' : undefined} onClick={() => setPage('models')}><Bot size={17}/>LLM 模型</button>
                <button type="button" aria-current={page === 'capabilities' ? 'page' : undefined} onClick={() => setPage('capabilities')}><Sparkles size={17}/>LLM 能力</button>
            </nav>
            <div key={page} className="llm-settings-scroll"><div className="llm-settings-content">
                {page === 'models' ? <>
                <div className="llm-page-heading"><h2>LLM 模型</h2><button className="button secondary" type="button" disabled={!draft || saving || draft.providers.length >= 20}
                    onClick={settings.add}><Plus size={15}/>添加连接</button></div>
                {!draft && !settings.error && <div className="llm-empty" role="status"><LoaderCircle className="spin" size={20}/>正在读取配置…</div>}
                {draft?.providers.length === 0 && <div className="llm-empty"><Bot size={29}/><p>还没有模型连接</p>
                    <button className="button secondary" type="button" onClick={settings.add}><Plus size={15}/>添加连接</button></div>}
                {draft?.providers.map(provider => <LLMProviderCard key={provider.id} provider={provider} active={draft.activeProviderId === provider.id}
                    expanded={settings.expanded.includes(provider.id)} disabled={saving} result={settings.tests[provider.id]}
                    onToggle={() => settings.toggle(provider.id)} onActive={() => settings.setActive(provider.id)}
                    onChange={patch => settings.update(provider.id, patch)} onRemove={() => settings.remove(provider.id)}
                    onTest={() => void settings.test(provider)} onCancelTest={() => settings.cancelTest(provider.id)}/>)}
                </> : draft ? <LLMCapabilitiesPanel draft={draft} definitions={settings.definitions} disabled={saving} onChange={settings.updateCapability}/>
                    : <div className="llm-empty" role="status">{settings.error || '正在读取配置…'}</div>}
            </div></div>
        </div>
        <footer className="llm-settings-footer">
            <div className="llm-save-status" role="status">{settings.error ? <span className="llm-error" role="alert">{settings.error}</span>
                : settings.saved ? <span className="llm-saved"><Check size={14}/>已保存</span> : dirty ? '有未保存的修改' : page === 'capabilities' ? '所有更改已保存' : draft?.activeProviderId ? '使用默认连接' : '尚未启用默认连接'}</div>
            {discard ? <><span>放弃未保存的修改？</span><button className="button secondary" type="button" onClick={() => setDiscard(false)}>继续编辑</button>
                <button className="button danger" type="button" onClick={onClose}>放弃修改</button></>
                : <>{!draft && settings.error && <button className="button secondary" type="button" onClick={() => void settings.load()}>重新读取</button>}
                    <button className="button secondary" type="button" disabled={saving} onClick={close}>取消</button>
                    <button className="button primary" type="button" disabled={!dirty || saving} onClick={() => void settings.save()}>{saving && <LoaderCircle className="spin" size={14}/>}保存配置</button></>}
        </footer>
    </section>;
}
