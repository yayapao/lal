import {Check, ChevronDown, ChevronRight, Eye, EyeOff, LoaderCircle, Trash2, X} from 'lucide-react';
import {useState} from 'react';
import type {ProviderDraft, ProviderTest} from '../llmSettings';
import LLMAdvancedFields from './LLMAdvancedFields';

export default function LLMProviderCard({provider, active, expanded, disabled, result, onToggle, onActive, onChange, onRemove, onTest, onCancelTest}: {
    provider: ProviderDraft; active: boolean; expanded: boolean; disabled: boolean; result?: ProviderTest;
    onToggle: () => void; onActive: () => void; onChange: (patch: Partial<ProviderDraft>) => void;
    onRemove: () => void; onTest: () => void; onCancelTest: () => void;
}) {
    const [showKey, setShowKey] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const id = provider.id;
    const running = result?.status === 'running';
    const stale = result && result.signature !== JSON.stringify(provider);
    return <article className={`llm-provider ${active ? 'is-default' : ''}`}>
        <div className="llm-provider-heading">
            <button className="llm-provider-toggle" type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={`${id}-fields`}>
                {expanded ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}
                <span><span className="llm-provider-name">{provider.name || '未命名连接'}{active && <span className="llm-default-badge">默认</span>}</span>
                    <small>{provider.mode === 'anthropic' ? 'Anthropic 兼容' : 'OpenAI 兼容'}{provider.model && ` · ${provider.model}`}</small></span>
            </button>
            <button className="llm-switch" type="button" role="switch" aria-checked={active} aria-label={`将 ${provider.name || '未命名连接'} 设为默认连接`}
                disabled={disabled} onClick={onActive}><span/></button>
        </div>
        {expanded && <fieldset id={`${id}-fields`} className="llm-provider-body" disabled={disabled}>
            <div className="llm-fields">
                <label htmlFor={`${id}-name`}>Provider 名称</label>
                <input id={`${id}-name`} value={provider.name} maxLength={80} autoComplete="off" onChange={event => onChange({name: event.target.value})}/>
                <span className="llm-field-label" id={`${id}-mode`}>API 模式</span>
                <div className="llm-mode" role="group" aria-labelledby={`${id}-mode`}>
                    {(['openai', 'anthropic'] as const).map(mode => <button key={mode} type="button" aria-pressed={provider.mode === mode}
                        onClick={() => onChange({mode})}>{mode === 'openai' ? 'OpenAI 兼容' : 'Anthropic 兼容'}</button>)}
                </div>
                <label htmlFor={`${id}-endpoint`}>Endpoint</label>
                <input id={`${id}-endpoint`} type="url" value={provider.endpoint} spellCheck={false} autoComplete="off" placeholder={provider.mode === 'openai' ? 'https://api.example.com/v1' : 'https://api.example.com'}
                    onChange={event => onChange({endpoint: event.target.value})}/>
                <label htmlFor={`${id}-key`}>API 密钥</label>
                <div className="llm-key-field"><input id={`${id}-key`} type={showKey ? 'text' : 'password'} value={provider.apiKey} autoComplete="new-password" spellCheck={false}
                    disabled={provider.clearApiKey} placeholder={provider.clearApiKey ? '保存后移除已存密钥' : provider.hasApiKey ? '已保存密钥，留空保留' : '填写 API 密钥；本地免密接口可留空'}
                    onChange={event => onChange({apiKey: event.target.value})}/>
                    <button className="icon-button subtle" type="button" aria-label={showKey ? '隐藏密钥' : '显示密钥'} onClick={() => setShowKey(value => !value)}>
                        {showKey ? <EyeOff size={15}/> : <Eye size={15}/>}</button></div>
                {provider.hasApiKey && <label className="llm-checkbox"><input type="checkbox" checked={provider.clearApiKey}
                    onChange={event => onChange({clearApiKey: event.target.checked, apiKey: ''})}/>移除已保存的密钥</label>}
                <label htmlFor={`${id}-model`}>模型</label>
                <input id={`${id}-model`} value={provider.model} maxLength={256} spellCheck={false} autoComplete="off" placeholder="填写模型 ID"
                    onChange={event => onChange({model: event.target.value})}/>
            </div>
            <LLMAdvancedFields provider={provider} onChange={onChange}/>
            {result && <div className={`llm-test-result ${stale ? 'is-stale' : result.status}`} role={result.status === 'error' && !stale ? 'alert' : 'status'}>
                {stale ? '配置已修改，请重新测试' : result.message}</div>}
            <div className="llm-card-actions">
                {confirmDelete ? <div className="llm-delete-confirm"><span>删除此连接？</span><button className="text-button" type="button" onClick={() => setConfirmDelete(false)}>取消</button>
                    <button className="text-button llm-danger" type="button" onClick={onRemove}>确认删除</button></div>
                    : <button className="text-button llm-danger" type="button" onClick={() => setConfirmDelete(true)}><Trash2 size={14}/>删除连接</button>}
                {running ? <button className="button secondary" type="button" onClick={onCancelTest}><X size={14}/>取消测试</button>
                    : <button className="button secondary" type="button" onClick={onTest}>{result?.status === 'success' && !stale ? <Check size={14}/> : null}测试连接</button>}
                {running && <LoaderCircle className="spin" size={15} aria-label="正在测试"/>}
            </div>
        </fieldset>}
    </article>;
}
