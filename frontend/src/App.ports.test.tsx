import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

const port = {pid: 123, command: 'python3 -m http.server 18040', directory: '/tmp/alpha', identity: 'start-time command', matchesProject: true, accessible: true, previewOnly: false};
const external = {...alphaService, url: 'http://127.0.0.1:18040', port};

beforeEach(() => {
    api.GetAppState.mockResolvedValue({services: [external], workspaces: [], warning: ''});

    api.StopExternalAndStart.mockResolvedValue(undefined);
});

it('shows external state and requires confirmation before stopping and starting', async () => {
    const user = userEvent.setup();
    render(<App/>);
    await user.click(await screen.findByRole('button', {name: '处理外部服务 Alpha'}));
    expect(screen.getAllByText('外部运行').length).toBeGreaterThan(0);
    expect(api.StartService).not.toHaveBeenCalled();
    expect(api.StopExternalAndStart).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: '停止外部服务并由 LAL 启动'}));
    await waitFor(() => expect(api.StopExternalAndStart).toHaveBeenCalledWith('alpha', 123, 'start-time command'));
});

it('offers editing for an unrelated listener and never stops it', async () => {
    api.GetAppState.mockResolvedValue({services: [{...external, port: {...port, matchesProject: false}}], workspaces: [], warning: ''});
    const user = userEvent.setup();
    render(<App/>);
    await user.click(await screen.findByRole('button', {name: '处理端口冲突 Alpha'}));
    expect(screen.queryByRole('button', {name: '停止外部服务并由 LAL 启动'})).toBeNull();
    await user.click(screen.getByRole('button', {name: '编辑配置'}));
    expect(screen.getByRole('dialog', {name: '编辑服务'})).toBeDefined();
    expect(api.StopExternalAndStart).not.toHaveBeenCalled();
});
