import type {CapabilityConfig, CapabilityDefinition, Provider, ProviderInput, Settings} from '../wailsjs/lal/internal/llm/models';

export type ProviderDraft = ProviderInput & {extraBodyText: string; headersText: string};
export type SettingsDraft = {providers: ProviderDraft[]; capabilities: CapabilityConfig[]; activeProviderId: string; revision: string};
export type ProviderTest = {signature: string; status: 'running' | 'success' | 'error'; message: string};

export function providerDraft(provider: Provider): ProviderDraft {
    return {...provider, apiKey: '', clearApiKey: false,
        extraBodyText: provider.extraBody && Object.keys(provider.extraBody).length ? JSON.stringify(provider.extraBody, null, 2) : '',
        headersText: Object.entries(provider.headers ?? {}).map(([key, value]) => `${key}: ${value}`).join('\n')};
}

export function settingsDraft(settings: Settings, definitions: CapabilityDefinition[]): SettingsDraft {
    const capabilities = definitions.map(definition => settings.capabilities?.find(config => config.id === definition.id) ?? structuredClone(definition.default));
    capabilities.push(...(settings.capabilities ?? []).filter(config => !definitions.some(definition => definition.id === config.id)));
    return {...settings, providers: settings.providers.map(providerDraft), capabilities};
}

export function newProvider(number: number): ProviderDraft {
    return providerDraft({id: crypto.randomUUID(), name: `连接 ${number}`, mode: 'openai', endpoint: '', model: '',
        contextChars: 131072, timeoutSeconds: 120, streaming: true, extraBody: {}, headers: {}, hasApiKey: false});
}

export function providerInput(draft: ProviderDraft): ProviderInput {
    const {extraBodyText, headersText, ...provider} = draft;
    let extraBody: Record<string, unknown> = {};
    if (extraBodyText.trim()) {
        try { extraBody = JSON.parse(extraBodyText); }
        catch { throw new Error('额外请求体必须是有效 JSON'); }
        if (!extraBody || Array.isArray(extraBody) || typeof extraBody !== 'object') throw new Error('额外请求体必须是 JSON 对象');
    }
    const headers: Record<string, string> = {};
    for (const line of headersText.split('\n').filter(line => line.trim())) {
        const separator = line.indexOf(':');
        if (separator < 1 || !line.slice(separator + 1).trim()) throw new Error('请求头应按“名称: 值”逐行填写');
        const name = line.slice(0, separator).trim();
        if (Object.keys(headers).some(key => key.toLowerCase() === name.toLowerCase())) throw new Error('请求头名称不能重复');
        headers[name] = line.slice(separator + 1).trim();
    }
    return {...provider, name: provider.name.trim(), endpoint: provider.endpoint.trim(), model: provider.model.trim(), extraBody, headers};
}
