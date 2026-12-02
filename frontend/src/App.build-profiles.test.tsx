import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

const profiles = [
    {id: 'mac-zh', name: 'Mac · 中文', command: 'build --mac --zh'},
    {id: 'web-en', name: 'Web · English', command: 'build --web --en'},
];
const game = {...alphaService, id: 'amg', name: 'Anti-Magic Gem', module: 'game', projectType: 'godot',
    directory: '/tmp/amg', command: 'godot --path .', releaseCommand: 'dist/Game', launchMode: 'release',
    buildCommand: 'build-default', buildBeforeLaunch: true, buildProfiles: profiles};

beforeEach(() => {
    api.GetAppState.mockResolvedValue({services: [game], workspaces: [], warning: ''});
});

it('runs the named profile directly without changing launch mode or starting the game', async () => {
    const user = userEvent.setup(); render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    await user.click(await screen.findByRole('button', {name: '构建 Anti-Magic Gem'}));
    const menu = screen.getByRole('menu', {name: 'Anti-Magic Gem 打包方案'});
    expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual(['默认构建', 'Mac · 中文', 'Web · English']);
    await user.click(within(menu).getByRole('menuitem', {name: 'Web · English'}));
    expect(api.BuildGameProfile).toHaveBeenCalledWith('amg', 'web-en');
    expect(api.BuildGame).not.toHaveBeenCalled();
    expect(api.StartService).not.toHaveBeenCalled();
    expect(api.SetGameLaunchMode).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
});
