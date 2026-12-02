import {ChevronDown, ChevronRight, RotateCcw} from 'lucide-react';
import {useState} from 'react';
import type {CapabilityConfig, CapabilityDefinition} from '../../wailsjs/lal/internal/llm/models';
import type {SettingsDraft} from '../llmSettings';
import Select from './Select';
import '../styles/llm-capabilities.css';

export default function LLMCapabilitiesPanel({draft, definitions, disabled, onChange}: {
    draft: SettingsDraft; definitions: CapabilityDefinition[]; disabled: boolean;
    onChange: (id: string, patch: Partial<CapabilityConfig>) => void;
}) {
    const [expanded, setExpanded] = useState<string[]>([definitions[0]?.id ?? '']);
    return <>
        <div className="llm-page-heading"><h2>LLM 能力</h2><span className="llm-capability-count">{draft.capabilities.filter(config => config.enabled).length} / {definitions.length} 已启用</span></div>
        {definitions.map(definition => {
            const config = draft.capabilities.find(config => config.id === definition.id)!;
            const provider = draft.providers.find(provider => provider.id === (config.providerId || draft.activeProviderId));
            const ready = !!provider?.model.trim() && !!provider?.endpoint.trim();
            const open = expanded.includes(definition.id);
            const prefix = `capability-${definition.id}`;
            return <article className={`llm-provider llm-capability ${config.enabled ? 'is-default' : ''}`} key={definition.id}>
                <div className="llm-provider-heading">
                    <button className="llm-provider-toggle" type="button" aria-expanded={open} aria-controls={`${prefix}-fields`}
                        onClick={() => setExpanded(ids => open ? ids.filter(id => id !== definition.id) : [...ids, definition.id])}>
                        {open ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
                        <span><span className="llm-provider-name">{definition.name}<span className={`llm-default-badge ${config.enabled && !ready ? 'llm-capability-warning' : ''}`}>
                            {!config.enabled ? '未启用' : ready ? '已启用' : '待配置模型'}</span></span>
                            <small>{provider ? `${config.providerId ? provider.name : '跟随默认连接'} · ${provider.model || '未填写模型'}` : '未选择模型连接'}</small></span>
                    </button>
                    <button className="llm-switch" type="button" role="switch" aria-label={`启用${definition.name}`} aria-checked={config.enabled}
                        disabled={disabled} onClick={() => onChange(config.id, {enabled: !config.enabled})}><span/></button>
                </div>
                {open && <fieldset className="llm-provider-body" id={`${prefix}-fields`} disabled={disabled}>
                    <div className="llm-fields">
                        <label htmlFor={`${prefix}-model`}>使用模型</label>
                        <Select id={`${prefix}-model`} label="使用模型" value={config.providerId} disabled={disabled}
                            onChange={providerId => onChange(config.id, {providerId})} options={[
                                ...(config.providerId && !draft.providers.some(p => p.id === config.providerId)
                                    ? [{value: config.providerId, label: '所选连接已删除，请重新选择', disabled: true}] : []),
                                {value: '', label: `跟随默认连接${draft.providers.find(p => p.id === draft.activeProviderId)?.model ? ` · ${draft.providers.find(p => p.id === draft.activeProviderId)!.model}` : '（未设置）'}`},
                                ...draft.providers.map(provider => ({value: provider.id, label: `${provider.name || '未命名连接'} · ${provider.model || '未填写模型'}`})),
                            ]}/>
                        <div className="llm-prompt-heading"><label htmlFor={`${prefix}-prompt`}>提示词</label>
                            <button className="text-button" type="button" onClick={() => onChange(config.id, {prompt: definition.default.prompt})}><RotateCcw size={12}/>恢复默认提示词</button></div>
                        <textarea id={`${prefix}-prompt`} className="llm-capability-prompt" rows={7} value={config.prompt} maxLength={20000} spellCheck={false}
                            onChange={event => onChange(config.id, {prompt: event.target.value})}/>
                        <fieldset className="llm-input-sources"><legend>输入范围</legend>
                            {definition.inputs.map(source => <label key={source.id} className="llm-checkbox">
                                <input type="checkbox" checked={config.inputSources.includes(source.id)} disabled={source.required}
                                    onChange={event => onChange(config.id, {inputSources: event.target.checked ? [...config.inputSources, source.id] : config.inputSources.filter(id => id !== source.id)})}/>
                                {source.name}{source.required && <span className="llm-required-source">必需</span>}</label>)}
                        </fieldset>
                        <label htmlFor={`${prefix}-budget`}>输入资料预算（字符）</label>
                        <input id={`${prefix}-budget`} type="number" min={4096} max={1000000} value={config.maxInputChars}
                            onChange={event => onChange(config.id, {maxInputChars: Number(event.target.value)})}/>
                        {provider && <p className="llm-hint">同时受模型连接的 {provider.contextChars.toLocaleString()} 字符预算限制</p>}
                    </div>
                </fieldset>}
            </article>;
        })}
    </>;
}
