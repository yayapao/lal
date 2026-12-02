import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

const game = {
    ...alphaService,
    id: 'amg', name: 'Anti-Magic Gem', module: 'game', projectType: 'godot',
    directory: '/Users/demo/Projects/match-game', command: 'godot --path .',
    url: 'http://127.0.0.1:18040/index.html', cleanCommand: 'rm -rf .godot',
};

beforeEach(() => {
    api.GetAppState.mockResolvedValue({services: [alphaService, game], workspaces: [], configPath: '/tmp/lal.json', warning: ''});

    api.RevealService.mockResolvedValue(undefined);
    api.ChooseDirectory.mockResolvedValue('/tmp/amg');
    api.DetectProject.mockResolvedValue({
        name: 'Anti-Magic Gem', directory: '/tmp/amg', workspace: '', projectType: 'godot',
        command: 'godot --path .', url: 'http://127.0.0.1:18040/index.html', cleanCommand: 'rm -rf .godot', scripts: [], sources: ['project.godot', '.lal.json'], warnings: [],
    });
    api.CreateService.mockResolvedValue({...game, id: 'new-game', directory: '/tmp/amg'});
});

it('persists the launch mode and starts the selected command through the game entry', async () => {
    const user = userEvent.setup();
    const releaseGame = {...game, iconPath: '/tmp/amg/assets/app/icon-512.png', iconVersion: '1', launchMode: 'release', releaseCommand: "'dist/Game.app/Contents/MacOS/Game'"};
    api.GetServiceIcon.mockResolvedValue('data:image/png;base64,AAA');
    api.GetAppState.mockResolvedValue({services: [releaseGame], workspaces: [], configPath: '/tmp/lal.json', warning: ''});
    api.SetGameLaunchMode.mockImplementation(async (_id, mode) => {
        api.GetAppState.mockResolvedValue({services: [{...releaseGame, launchMode: mode}], workspaces: [], configPath: '/tmp/lal.json', warning: ''});
    });
    render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    const library = within(screen.getByRole('region', {name: '游戏列表'}));
    const logo = library.getByRole('img', {name: 'Anti-Magic Gem：Godot'});
    await waitFor(() => expect(logo.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAA'));
    expect(screen.getByRole('tab', {name: '游戏'}).querySelector('svg.gamepad-color')).not.toBeNull();
    fireEvent.error(logo.querySelector('img')!);
    expect(library.getByRole('img', {name: 'Anti-Magic Gem：Godot'}).querySelector('svg.gamepad-color')).not.toBeNull();
    expect(await screen.findByRole('button', {name: '启动 正式版 Anti-Magic Gem'})).toBeDefined();
    await user.click(screen.getByRole('button', {name: 'Debug'}));
    await waitFor(() => expect(api.SetGameLaunchMode).toHaveBeenCalledWith('amg', 'debug'));
    expect(api.StartService).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', {name: '启动 Debug Anti-Magic Gem'}));
    expect(api.StartService).toHaveBeenCalledWith('amg');
});

it('builds without launching and labels formal startup with its build step', async () => {
    const user = userEvent.setup();
    const configured = {...game, launchMode: 'release', releaseCommand: 'dist/Game', buildCommand: 'make export', buildBeforeLaunch: true};
    api.GetAppState.mockResolvedValue({services: [configured], workspaces: [], warning: ''});
    render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    expect(await screen.findByRole('button', {name: '构建并启动 Anti-Magic Gem'})).toBeDefined();
    await user.click(screen.getByRole('button', {name: '构建 Anti-Magic Gem'}));
    expect(api.BuildGame).toHaveBeenCalledWith('amg');
    expect(api.StartService).not.toHaveBeenCalled();
});

it('allows cancelling a build and blocks duplicate builds and mode switches', async () => {
    const user = userEvent.setup();
    api.GetAppState.mockResolvedValue({services: [{...game, status: 'building', buildCommand: 'make export'}], workspaces: [], warning: ''});
    render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    expect((await screen.findAllByText('构建中')).length).toBeGreaterThan(0);
    expect((screen.getByRole('button', {name: '构建 Anti-Magic Gem'}) as HTMLButtonElement).disabled).toBe(true);
    for (const button of within(screen.getByRole('group', {name: 'Anti-Magic Gem 启动模式'})).getAllByRole('button')) {
        expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    await user.click(screen.getByRole('button', {name: '取消构建 Anti-Magic Gem'}));
    expect(api.StopService).toHaveBeenCalledWith('amg');
    expect(api.StartService).not.toHaveBeenCalled();
});
