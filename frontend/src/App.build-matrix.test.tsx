import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import type {BuildMatrix, BuildSelection} from './types';
import App from './App';
import GameBuildDialog from './components/GameBuildDialog';
import {chooseOption} from './testSelect';

const matrix: BuildMatrix = {
    command: 'python3 build.py --archive', outputRoot: 'dist/{distribution}/{advertising}',
    systems: [{id: 'macos', name: 'Mac', args: ['--platform', 'macos']}, {id: 'web', name: 'Web', args: ['--platform', 'web']}],
    distributions: [{id: 'standalone', name: '通用', args: ['--distribution', 'standalone']}, {id: 'taptap', name: 'TapTap', args: ['--distribution', 'taptap']}],
    languages: [{id: 'zh', name: '中文', args: ['--lang', 'zh']}, {id: 'en', name: 'English', args: ['--lang', 'en']}],
    advertising: [{id: 'none', name: '无广告', args: ['--ads-provider', 'none']}, {id: 'taptap', name: 'TapTap 广告', args: ['--ads-provider', 'taptap'], systems: ['web']}],
};
const game = {...alphaService, id: 'amg', name: 'Anti-Magic Gem', module: 'game', projectType: 'godot',
    buildCommand: '', command: 'godot --path .', buildMatrix: matrix};

beforeEach(() => {
    api.GetAppState.mockResolvedValue({services: [game], workspaces: [], warning: ''});
    api.PreviewGameBuild.mockImplementation(async (_id: string, selection: BuildSelection) => ({
        command: `build ${selection.system} ${selection.distribution} ${selection.language} ${selection.advertising}`,
        outputRoot: `dist/${selection.distribution}/${selection.advertising}`,
    }));
});

it('combines four choices and builds without a preset or default command', async () => {
    const user = userEvent.setup(); render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    await user.click(await screen.findByRole('button', {name: '构建 Anti-Magic Gem'}));
    const dialog = screen.getByRole('dialog', {name: '构建 Anti-Magic Gem'});
    expect(within(dialog).getAllByRole('combobox')).toHaveLength(4);
    await chooseOption(user, within(dialog).getByRole('combobox', {name: '系统'}), 'Web');
    await chooseOption(user, within(dialog).getByRole('combobox', {name: '发布平台'}), 'TapTap');
    await chooseOption(user, within(dialog).getByRole('combobox', {name: '语言'}), 'English');
    await waitFor(() => expect(within(dialog).getByLabelText('构建命令').textContent).toBe('build web taptap en none'));
    await user.click(within(dialog).getByRole('button', {name: '构建并打包'}));
    expect(api.BuildGameSelection).toHaveBeenCalledWith('amg', {system: 'web', distribution: 'taptap', language: 'en', advertising: 'none'});
    expect(api.BuildGameProfile).not.toHaveBeenCalled();
    expect(api.BuildGame).not.toHaveBeenCalled();
    expect(api.StartService).not.toHaveBeenCalled();
});

it('keeps advertising independent and resets it for an unsupported system', async () => {
    const user = userEvent.setup(); render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    const trigger = await screen.findByRole('button', {name: '构建 Anti-Magic Gem'});
    await user.click(trigger);
    await chooseOption(user, screen.getByRole('combobox', {name: '系统'}), 'Web');
    await chooseOption(user, screen.getByRole('combobox', {name: '广告'}), 'TapTap 广告');
    expect(screen.getByRole('combobox', {name: '发布平台'})).toHaveProperty('textContent', '通用');
    await chooseOption(user, screen.getByRole('combobox', {name: '系统'}), 'Mac');
    expect(screen.getByRole('combobox', {name: '广告'})).toHaveProperty('textContent', '无广告');
    await user.click(screen.getByRole('combobox', {name: '广告'}));
    expect(screen.getByRole('option', {name: 'TapTap 广告'}).getAttribute('aria-disabled')).toBe('true');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(api.BuildGameSelection).not.toHaveBeenCalled();
});

it('ignores a stale preview and blocks building after a preview error', async () => {
    let resolveOld!: (value: {command: string; outputRoot: string}) => void;
    api.PreviewGameBuild.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
        .mockRejectedValueOnce(new Error('组合已失效'));
    const user = userEvent.setup(); render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    await user.click(await screen.findByRole('button', {name: '构建 Anti-Magic Gem'}));
    expect((screen.getByRole('button', {name: '构建并打包'}) as HTMLButtonElement).disabled).toBe(true);
    await chooseOption(user, screen.getByRole('combobox', {name: '系统'}), 'Web');
    await screen.findByRole('alert');
    resolveOld({command: 'old-command', outputRoot: 'old'});
    await waitFor(() => expect(screen.getByLabelText('构建命令').textContent).toBe('命令不可用'));
    expect((screen.getByRole('button', {name: '构建并打包'}) as HTMLButtonElement).disabled).toBe(true);
});

it('keeps the preview and dropdown stable across runtime refreshes and reloads changed build configuration', async () => {
    const user = userEvent.setup();
    const view = render(<GameBuildDialog service={game} matrix={matrix} onClose={() => {}} onBuild={() => {}}/>);
    await waitFor(() => expect(screen.getByLabelText('构建命令').textContent).toBe('build macos standalone zh none'));
    const calls = api.PreviewGameBuild.mock.calls.length;
    await user.click(screen.getByRole('combobox', {name: '广告'}));
    const options = screen.getByRole('listbox');
    view.rerender(<GameBuildDialog service={{...game}} matrix={structuredClone(matrix)} onClose={() => {}} onBuild={() => {}}/>);
    await waitFor(() => expect(screen.getByLabelText('构建命令').textContent).toBe('build macos standalone zh none'));
    expect(api.PreviewGameBuild).toHaveBeenCalledTimes(calls);
    expect(screen.getByRole('listbox')).toBe(options);
    await user.keyboard('{Escape}');
    view.rerender(<GameBuildDialog service={game} matrix={{...matrix, command: 'new-build'}} onClose={() => {}} onBuild={() => {}}/>);
    await waitFor(() => expect(api.PreviewGameBuild).toHaveBeenCalledTimes(calls + 1));
});
