import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Browser} from '@wailsio/runtime';
import {beforeEach, expect, it} from 'vitest';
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

beforeEach(() => {
    api.GetNetworkInfo.mockResolvedValue({primaryInterface: 'en0', interfaces: [{name: 'en0', ipv4: ['192.168.31.108']}], warnings: []});
    api.GetGodotWebLANURL.mockResolvedValue('http://192.168.31.108:18040/play.html');
});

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
    const address = await within(panel).findByRole('button', {name: '局域网游玩 Godot Game：http://192.168.31.108:18040/play.html'});
    expect(within(panel).queryByRole('button', {name: '打开游玩 Godot Game'})).toBeNull();
    expect(api.GetGodotWebLANURL).toHaveBeenCalledWith('godot', '192.168.31.108');
    await user.click(address);
    expect(Browser.OpenURL).toHaveBeenCalledWith('http://192.168.31.108:18040/play.html');
    await user.click(within(panel).getByRole('button', {name: '复制Godot Game 局域网游玩地址'}));
    expect(api.CopyNetworkValue).toHaveBeenCalledWith('http://192.168.31.108:18040/play.html');
    expect(within(screen.getByRole('region', {name: '游戏列表'})).getByText('已停止')).toBeDefined();
    api.StopGodotWeb.mockImplementation(async () => state());
    await user.click(within(panel).getByRole('button', {name: '停止浏览器服务 Godot Game'}));
    await waitFor(() => expect(within(panel).queryByRole('button', {name: /^局域网游玩/})).toBeNull());
});

it('shows the checked LAN entry for an external server without offering to stop it', async () => {
    const user = userEvent.setup();
    state({...game, godotWeb: {...game.godotWeb, status: 'external', url: 'https://127.0.0.1:18443/play.html?lang=zh'}});
    api.GetGodotWebLANURL.mockResolvedValue('https://192.168.31.108:18443/play.html?lang=zh');
    render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    const panel = within(screen.getByRole('region', {name: 'Godot Game 浏览器服务'}));
    expect(await panel.findByText('192.168.31.108:18443/play.html?lang=zh')).toBeDefined();
    expect(panel.queryByText('外部可访问')).toBeNull();
    expect(panel.queryByRole('button', {name: '停止浏览器服务 Godot Game'})).toBeNull();
});

it('does not advertise an unreachable LAN entry for a local-only external server', async () => {
    const user = userEvent.setup();
    state({...game, godotWeb: {...game.godotWeb, status: 'external', url: 'http://127.0.0.1:18040/play.html'}});
    api.GetGodotWebLANURL.mockResolvedValue('');
    render(<App/>);
    await user.click(await screen.findByRole('tab', {name: '游戏'}));
    const panel = within(screen.getByRole('region', {name: 'Godot Game 浏览器服务'}));
    expect(await panel.findByText('局域网不可达')).toBeDefined();
    expect(panel.queryByRole('button', {name: /^局域网游玩/})).toBeNull();
    await user.click(panel.getByRole('button', {name: '打开游玩 Godot Game'}));
    expect(api.OpenGodotWeb).toHaveBeenCalledWith('godot');
    expect(Browser.OpenURL).not.toHaveBeenCalled();
    expect(api.StartService).not.toHaveBeenCalled();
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
