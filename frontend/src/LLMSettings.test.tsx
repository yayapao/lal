import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it, vi} from 'vitest';
import type {Settings} from '../wailsjs/lal/internal/llm/models';
import {api} from './testApi';
import LLMSettings from './components/LLMSettings';
import {llmCapabilityFixtures} from './llmTestFixtures';

const initial = (): Settings => ({revision: 'revision-1', activeProviderId: 'primary', capabilities: [], providers: [{id: 'primary', name: '工作模型', mode: 'openai',
    endpoint: 'https://example.com/v1', model: 'example-model', contextChars: 131072, timeoutSeconds: 120, streaming: true,
    hasApiKey: true, extraBody: {}, headers: {}}]});

beforeEach(() => {
    api.GetLLMSettings.mockResolvedValue(initial());
    api.GetLLMCapabilities.mockResolvedValue(llmCapabilityFixtures());
    api.CancelLLMTest.mockResolvedValue(undefined);
    api.TestLLMProvider.mockResolvedValue({reply: 'OK', elapsedMs: 27});
    api.SaveLLMSettings.mockImplementation(async input => ({...input, revision: 'revision-2', providers: input.providers.map((p: {apiKey: string; clearApiKey: boolean; hasApiKey: boolean}) =>
        ({...p, hasApiKey: p.clearApiKey ? false : !!p.apiKey || p.hasApiKey, apiKey: undefined}))}));
});

it('keeps the stored key when blank, saves optional JSON and headers, and clears typed secrets after saving', async () => {
    const user = userEvent.setup();
    render(<LLMSettings onClose={vi.fn()}/>);
    expect(await screen.findByLabelText('API 密钥')).toHaveProperty('value', '');
    expect(screen.getByLabelText('API 密钥').getAttribute('placeholder')).toBe('已保存密钥，留空保留');
    await user.type(screen.getByLabelText('Provider 名称'), ' 2');
    await user.click(screen.getByText('高级配置'));
    fireEvent.change(screen.getByLabelText('额外请求体（JSON）'), {target: {value: '{"enable_thinking":false}'}});
    fireEvent.change(screen.getByLabelText('自定义请求头'), {target: {value: 'X-Tenant-ID: team-a'}});
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    await screen.findByText('已保存');
    expect(api.SaveLLMSettings.mock.calls[0][0]).toMatchObject({revision: 'revision-1', activeProviderId: 'primary',
        providers: [expect.objectContaining({apiKey: '', clearApiKey: false, extraBody: {enable_thinking: false}, headers: {'X-Tenant-ID': 'team-a'}})]});
    await user.type(screen.getByLabelText('API 密钥'), 'new-private-key');
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    await waitFor(() => expect(screen.getByLabelText('API 密钥')).toHaveProperty('value', ''));
});

it('supports explicit key removal and switching protocols', async () => {
    const user = userEvent.setup();
    render(<LLMSettings onClose={vi.fn()}/>);
    await screen.findByLabelText('API 密钥');
    await user.click(screen.getByRole('checkbox', {name: '移除已保存的密钥'}));
    await user.click(screen.getByRole('button', {name: 'Anthropic 兼容'}));
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    await screen.findByText('已保存');
    expect(api.SaveLLMSettings.mock.calls[0][0].providers[0]).toMatchObject({mode: 'anthropic', apiKey: '', clearApiKey: true});
    expect(screen.queryByRole('checkbox', {name: '移除已保存的密钥'})).toBeNull();
});

it('blocks malformed optional JSON and retains input after a backend save error', async () => {
    const user = userEvent.setup();
    render(<LLMSettings onClose={vi.fn()}/>);
    await screen.findByLabelText('API 密钥');
    await user.click(screen.getByText('高级配置'));
    fireEvent.change(screen.getByLabelText('额外请求体（JSON）'), {target: {value: '[]'}});
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', '额外请求体必须是 JSON 对象');
    expect(api.SaveLLMSettings).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('额外请求体（JSON）'), {target: {value: '{}'}});
    api.SaveLLMSettings.mockRejectedValueOnce(new Error('Keychain 已锁定'));
    await user.type(screen.getByLabelText('API 密钥'), 'retain-on-error');
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Keychain 已锁定');
    expect(screen.getByLabelText('API 密钥')).toHaveProperty('value', 'retain-on-error');
});

it('rejects stale success after a draft edit and cancels an in-flight request when closed', async () => {
    const user = userEvent.setup();
    let resolve!: (result: {reply: string; elapsedMs: number}) => void;
    api.TestLLMProvider.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const view = render(<LLMSettings onClose={vi.fn()}/>);
    await screen.findByLabelText('模型');
    await user.click(screen.getByRole('button', {name: '测试连接'}));
    await user.type(screen.getByLabelText('模型'), '-changed');
    await act(async () => resolve({reply: 'OK', elapsedMs: 7}));
    expect(screen.getByText('配置已修改，请重新测试')).toBeTruthy();
    expect(screen.queryByText('测试成功 · 7 ms · OK')).toBeNull();
    api.TestLLMProvider.mockReturnValueOnce(new Promise(() => {}));
    await user.click(screen.getByRole('button', {name: '测试连接'}));
    const requestID = api.TestLLMProvider.mock.calls[1][0];
    view.unmount();
    expect(api.CancelLLMTest).toHaveBeenCalledWith(requestID);
});
