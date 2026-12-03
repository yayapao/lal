import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

const game = {
    ...alphaService, id: 'godot', name: 'Godot Game', module: 'game', projectType: 'godot',
    command: 'godot --path .',
    godotWeb: {status: 'stopped', url: '', entryPath: '/tmp/game/dist/play.html', preset: 'Web', available: true, lastError: ''},
};

function state(service = game) {
    api.GetAppState.mockResolvedValue({services: [service], workspaces: [], warning: ''});
}

it('starts the browser server and opens the game without starting native play', async () => {
    const user = userEvent.setup();
    state();
    api.StartGodotWeb.mockImplementation(async () => state({...game, godotWeb: {...game.godotWeb, status: 'running', url: 'http://127.0.0.1:18040/play.html'}}));
    render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    const panel = screen.getByRole('region', {name: 'Godot Game 浏览器服务'});
    expect(within(panel).getByRole('status').textContent).toBe('已停止');
    await user.click(within(panel).getByRole('button', {name: '启动浏览器 Godot Game'}));
    await waitFor(() => expect(api.OpenGodotWeb).toHaveBeenCalledWith('godot'));
    expect(api.StartGodotWeb).toHaveBeenCalledWith('godot');
    expect(api.StartService).not.toHaveBeenCalled();
    expect(await within(panel).findByRole('button', {name: '打开游玩 Godot Game'})).toBeDefined();
    expect(within(panel).getByRole('status').textContent).toBe('运行中');
    expect(within(panel).getByRole('status', {name: '浏览器服务：运行中'})).toBeDefined();
    expect(within(screen.getByRole('region', {name: '游戏列表'})).getByText('已停止')).toBeDefined();
});

it('shows a failed start and allows retry without opening a stale URL', async () => {
    const user = userEvent.setup();
    state();
    api.StartGodotWeb.mockImplementation(async () => {
        state({...game, godotWeb: {...game.godotWeb, status: 'failed', lastError: '浏览器服务端口已被占用'}});
        throw new Error('浏览器服务端口已被占用');
    });
    render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    await user.click(screen.getByRole('button', {name: '启动浏览器 Godot Game'}));
    await waitFor(() => expect(screen.getByText('启动失败')).toBeDefined());
    expect(api.OpenGodotWeb).not.toHaveBeenCalled();
    expect((screen.getByRole('button', {name: '启动浏览器 Godot Game'}) as HTMLButtonElement).disabled).toBe(false);
});
