import type {ProviderDraft} from '../llmSettings';

export default function LLMAdvancedFields({provider, onChange}: {provider: ProviderDraft; onChange: (patch: Partial<ProviderDraft>) => void}) {
    const id = provider.id;
    return <details className="llm-advanced">
        <summary>高级配置</summary>
        <div className="llm-fields">
            <label htmlFor={`${id}-body`}>额外请求体（JSON）</label>
            <textarea id={`${id}-body`} value={provider.extraBodyText} onChange={event => onChange({extraBodyText: event.target.value})}
                placeholder={'{\n  "enable_thinking": false\n}'} rows={4} spellCheck={false}/>
            <p className="llm-hint">填写接口的可选参数，消息、模型和输出控制由 LAL 管理</p>
            <label htmlFor={`${id}-headers`}>自定义请求头</label>
            <textarea id={`${id}-headers`} value={provider.headersText} onChange={event => onChange({headersText: event.target.value})}
                placeholder="X-Tenant-ID: team-a" rows={3} spellCheck={false}/>
            <div className="llm-field-grid">
                <div><label htmlFor={`${id}-context`}>输入资料预算（字符）</label>
                    <input id={`${id}-context`} type="number" min={4096} max={1000000} step={1} value={provider.contextChars}
                        onChange={event => onChange({contextChars: Number(event.target.value)})}/></div>
                <div><label htmlFor={`${id}-timeout`}>请求超时（秒）</label>
                    <input id={`${id}-timeout`} type="number" min={10} max={1800} step={1} value={provider.timeoutSeconds}
                        onChange={event => onChange({timeoutSeconds: Number(event.target.value)})}/></div>
            </div>
            <label className="llm-checkbox"><input type="checkbox" checked={provider.streaming} onChange={event => onChange({streaming: event.target.checked})}/>启用流式输出</label>
        </div>
    </details>;
}
