import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it, vi} from 'vitest';
import type {Settings} from '../wailsjs/lal/internal/llm/models';
import {api} from './testApi';
import LLMSettings from './components/LLMSettings';
import App from './App';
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

it('opens settings from the actual toolbar and returns focus without changing services', async () => {
    const user = userEvent.setup();
    render(<App/>);
    const entry = screen.getByRole('button', {name: '设置'});
    await user.click(entry);
    expect(await screen.findByLabelText('Provider 名称')).toHaveProperty('value', '工作模型');
    await user.click(screen.getByRole('button', {name: '返回项目'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(entry);
    expect(api.StartService).not.toHaveBeenCalled();
    expect(api.StopService).not.toHaveBeenCalled();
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

it('tests the current draft without saving and marks edited results as stale', async () => {
    const user = userEvent.setup();
    render(<LLMSettings onClose={vi.fn()}/>);
    await screen.findByLabelText('模型');
    await user.click(screen.getByRole('button', {name: '测试连接'}));
    await screen.findByText('测试成功 · 27 ms · OK');
    expect(api.TestLLMProvider.mock.calls[0][1]).toMatchObject({id: 'primary', apiKey: '', model: 'example-model'});
    expect(api.SaveLLMSettings).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('模型'), '-changed');
    expect(screen.getByText('配置已修改，请重新测试')).toBeTruthy();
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

it('requires an explicit discard and saves only one active provider', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<LLMSettings onClose={onClose}/>);
    await screen.findByLabelText('模型');
    await user.click(screen.getByRole('button', {name: '添加连接'}));
    const switches = screen.getAllByRole('switch');
    await user.click(switches[1]);
    expect(switches[0].getAttribute('aria-checked')).toBe('false');
    expect(switches[1].getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: '继续编辑'}));
    expect(screen.getAllByLabelText('Provider 名称')).toHaveLength(2);
    await user.click(screen.getByRole('button', {name: '取消'}));
    await user.click(screen.getByRole('button', {name: '放弃修改'}));
    expect(onClose).toHaveBeenCalledOnce();
});

it('cancels outstanding draft tests on save and ignores their late results', async () => {
    const user = userEvent.setup();
    let resolve!: (result: {reply: string; elapsedMs: number}) => void;
    api.TestLLMProvider.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    render(<LLMSettings onClose={vi.fn()}/>);
    await screen.findByLabelText('模型');
    await user.type(screen.getByLabelText('模型'), '-updated');
    await user.click(screen.getByRole('button', {name: '测试连接'}));
    const id = api.TestLLMProvider.mock.calls[0][0];
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    await screen.findByText('已保存');
    expect(api.CancelLLMTest).toHaveBeenCalledWith(id);
    await act(async () => resolve({reply: 'late-result', elapsedMs: 5}));
    expect(screen.queryByText(/late-result/)).toBeNull();
});

it('shows load failures and retries without displaying an empty editable configuration', async () => {
    const user = userEvent.setup();
    api.GetLLMSettings.mockRejectedValueOnce(new Error('配置损坏'));
    render(<LLMSettings onClose={vi.fn()}/>);
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', '配置损坏');
    expect(screen.getByRole('button', {name: '添加连接'})).toHaveProperty('disabled', true);
    await user.click(screen.getByRole('button', {name: '重新读取'}));
    expect(await screen.findByLabelText('Provider 名称')).toHaveProperty('value', '工作模型');
});
