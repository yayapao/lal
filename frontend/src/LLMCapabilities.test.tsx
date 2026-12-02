import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it, vi} from 'vitest';
import type {Settings, SettingsInput} from '../wailsjs/lal/internal/llm/models';
import {api} from './testApi';
import {llmCapabilityFixtures} from './llmTestFixtures';
import LLMSettings from './components/LLMSettings';
import {chooseOption} from './testSelect';

const initial = (): Settings => {
    const provider = {id: 'primary', name: '日常模型', mode: 'openai', endpoint: 'https://example.com/v1', model: 'first-model',
        contextChars: 65536, timeoutSeconds: 120, streaming: true, extraBody: {}, headers: {}, hasApiKey: true};
    return {revision: 'revision-1', activeProviderId: 'primary', capabilities: llmCapabilityFixtures().map(item => item.default),
        providers: [provider, {...provider, id: 'secondary', name: '周报模型', model: 'second-model'}]};
};

beforeEach(() => {
    api.GetLLMSettings.mockResolvedValue(initial());
    api.GetLLMCapabilities.mockResolvedValue(llmCapabilityFixtures());
    api.CancelLLMTest.mockResolvedValue(undefined);
    api.SaveLLMSettings.mockImplementation(async (input: SettingsInput) => {
        const next = {...input, revision: 'revision-2'};
        api.GetLLMSettings.mockResolvedValue(next);
        return next;
    });
});

async function openCapabilities() {
    const user = userEvent.setup();
    await screen.findByLabelText('Provider 名称');
    await user.click(screen.getByRole('button', {name: 'LLM 能力'}));
    return user;
}

it('saves capability enablement, routing, prompt and input scope and restores them after reopening', async () => {
    const view = render(<LLMSettings onClose={vi.fn()}/>);
    const user = await openCapabilities();
    expect(screen.getByText('0 / 2 已启用')).toBeTruthy();
    await user.click(screen.getByRole('switch', {name: '启用周报汇总'}));
    await chooseOption(user, screen.getByLabelText('使用模型'), '周报模型 · second-model');
    fireEvent.change(screen.getByLabelText('提示词'), {target: {value: '按项目合并，突出交付结果'}});
    await user.click(screen.getByRole('checkbox', {name: '未提交变更'}));
    fireEvent.change(screen.getByLabelText('输入资料预算（字符）'), {target: {value: '16384'}});
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    await screen.findByText('已保存');
    const saved = api.SaveLLMSettings.mock.calls[0][0].capabilities[0];
    expect(saved).toMatchObject({id: 'weekly-report', enabled: true, providerId: 'secondary', prompt: '按项目合并，突出交付结果', maxInputChars: 16384});
    expect(saved.inputSources).toContain('working-tree');
    expect(api.TestLLMProvider).not.toHaveBeenCalled();
    view.unmount();
    render(<LLMSettings onClose={vi.fn()}/>);
    await openCapabilities();
    expect(screen.getByLabelText('使用模型')).toHaveProperty('textContent', '周报模型 · second-model');
    expect(screen.getByLabelText('提示词')).toHaveProperty('value', saved.prompt);
    expect(screen.getByRole('checkbox', {name: '未提交变更'})).toHaveProperty('checked', true);
});

it('keeps the staged diff mandatory for commit messages and allows other sources to be changed', async () => {
    render(<LLMSettings onClose={vi.fn()}/>);
    const user = await openCapabilities();
    const header = screen.getByRole('button', {name: /^生成提交信息/});
    await user.click(header);
    const card = within(header.closest('article')!);
    const staged = card.getByRole('checkbox', {name: /已暂存差异/});
    expect(staged).toHaveProperty('checked', true);
    expect(staged).toHaveProperty('disabled', true);
    await user.click(card.getByRole('checkbox', {name: '近期提交风格'}));
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    await screen.findByText('已保存');
    const sources = api.SaveLLMSettings.mock.calls[0][0].capabilities[1].inputSources;
    expect(sources).toContain('staged-diff');
    expect(sources).not.toContain('recent-commits');
});

it('does not silently reassign a capability when its pinned model is deleted', async () => {
    render(<LLMSettings onClose={vi.fn()}/>);
    const user = await openCapabilities();
    await chooseOption(user, screen.getByLabelText('使用模型'), '周报模型 · second-model');
    await user.click(screen.getByRole('button', {name: 'LLM 模型'}));
    const header = screen.getByRole('button', {name: /^周报模型.*OpenAI/});
    await user.click(header);
    const card = within(header.closest('article')!);
    await user.click(card.getByRole('button', {name: '删除连接'}));
    await user.click(card.getByRole('button', {name: '确认删除'}));
    await user.click(screen.getByRole('button', {name: 'LLM 能力'}));
    expect(screen.getByLabelText('使用模型')).toHaveProperty('textContent', '所选连接已删除，请重新选择');
    await user.click(screen.getByLabelText('使用模型'));
    expect(screen.getByRole('option', {name: '所选连接已删除，请重新选择'}).getAttribute('aria-disabled')).toBe('true');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', {name: '设置'})).toBeTruthy();
    api.SaveLLMSettings.mockRejectedValueOnce(new Error('周报汇总：所选模型连接已不存在，请重新选择'));
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', '周报汇总：所选模型连接已不存在，请重新选择');
    expect(api.SaveLLMSettings.mock.calls[0][0].capabilities[0].providerId).toBe('secondary');
});
