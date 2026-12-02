import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import type {BuildMatrix, BuildSelection} from './types';
import App from './App';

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
    await user.selectOptions(within(dialog).getByRole('combobox', {name: '系统'}), 'web');
    await user.selectOptions(within(dialog).getByRole('combobox', {name: '发布平台'}), 'taptap');
    await user.selectOptions(within(dialog).getByRole('combobox', {name: '语言'}), 'en');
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
    await user.selectOptions(screen.getByRole('combobox', {name: '系统'}), 'web');
    await user.selectOptions(screen.getByRole('combobox', {name: '广告'}), 'taptap');
    expect((screen.getByRole('combobox', {name: '发布平台'}) as HTMLSelectElement).value).toBe('standalone');
    await user.selectOptions(screen.getByRole('combobox', {name: '系统'}), 'macos');
    expect((screen.getByRole('combobox', {name: '广告'}) as HTMLSelectElement).value).toBe('none');
    expect((screen.getByRole('option', {name: 'TapTap 广告'}) as HTMLOptionElement).disabled).toBe(true);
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
    await user.selectOptions(screen.getByRole('combobox', {name: '系统'}), 'web');
    await screen.findByRole('alert');
    resolveOld({command: 'old-command', outputRoot: 'old'});
    await waitFor(() => expect(screen.getByLabelText('构建命令').textContent).toBe('命令不可用'));
    expect((screen.getByRole('button', {name: '构建并打包'}) as HTMLButtonElement).disabled).toBe(true);
});

it('imports the matrix and saves edited settings while preserving startup', async () => {
    api.GetAppState.mockResolvedValue({services: [{...game, buildMatrix: null, buildCommand: 'saved-default'}], workspaces: [], warning: ''});
    api.DetectProject.mockResolvedValue({directory: game.directory, warnings: [], buildMatrix: matrix});
    api.UpdateService.mockResolvedValue(game);
    const user = userEvent.setup(); render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    await user.click(await screen.findByRole('button', {name: 'Anti-Magic Gem 更多操作'}));
    await user.click(screen.getByRole('menuitem', {name: '编辑配置'}));
    const dialog = screen.getByRole('dialog', {name: '编辑游戏'});
    await user.click(within(dialog).getByRole('button', {name: '从项目读取'}));
    const command = await within(dialog).findByRole('textbox', {name: '基础构建命令'});
    await user.clear(command); await user.type(command, 'python3 new-build.py --archive');
    await user.click(within(dialog).getByRole('button', {name: '保存'}));
    await waitFor(() => expect(api.UpdateService).toHaveBeenCalledWith('amg', expect.objectContaining({
        buildMatrix: {...matrix, command: 'python3 new-build.py --archive'}, buildProfiles: [], buildCommand: 'saved-default', command: game.command,
    })));
});
