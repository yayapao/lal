import {act, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

describe('selected service actions', () => {
    beforeEach(() => {
        api.StartServices.mockResolvedValue({changed: 1, skipped: 0, errors: []});
        api.RestartService.mockResolvedValue(undefined);
        api.ClearNextCache.mockResolvedValue(undefined);
    });

    it('starts only the checked service', async () => {
        const user = userEvent.setup();
        render(<App/>);

        await user.click(await screen.findByRole('checkbox', {name: '选择 Alpha'}));
        await user.click(screen.getByRole('button', {name: '启动选中服务'}));

        await waitFor(() => expect(api.StartServices).toHaveBeenCalledWith(['alpha']));
        expect(api.StartAll).not.toHaveBeenCalled();
    });

    it('shows the started service logs immediately while startup is still pending', async () => {
        const user = userEvent.setup();
        const beta = {...alphaService, id: 'beta', name: 'Beta', directory: '/tmp/beta'};
        api.GetAppState.mockResolvedValue({services: [alphaService, beta], warning: ''});
        api.GetLogs.mockImplementation(async id => [{
            serviceId: id, timestamp: '2026-11-04T12:00:00+08:00', stream: 'stdout', text: `${id} output`,
        }]);
        let finishStartup!: () => void;
        const startup = new Promise<void>(resolve => { finishStartup = resolve; });
        api.StartService.mockReturnValueOnce(startup);
        render(<App/>);

        const initialPane = await screen.findByRole('region', {name: '服务日志'});
        expect(within(initialPane).getByText('Alpha', {selector: '.log-title > span'})).toBeDefined();
        await user.click(screen.getByRole('button', {name: '查看网络详情'}));
        expect(screen.queryByRole('region', {name: '服务日志'})).toBeNull();
        await user.click(screen.getByRole('button', {name: '启动 Beta'}));

        const pane = screen.getByRole('region', {name: '服务日志'});
        expect(within(pane).getByText('Beta', {selector: '.log-title > span'})).toBeDefined();
        expect(await within(pane).findByText('beta output')).toBeDefined();
        expect(within(pane).queryByText('alpha output')).toBeNull();
        expect(api.StartService).toHaveBeenCalledWith('beta');
        expect(api.GetAppState).toHaveBeenCalledTimes(1);

        await act(async () => { finishStartup(); await startup; });
        expect(within(pane).getByText('Beta', {selector: '.log-title > span'})).toBeDefined();
    });

    it('shows startup diagnostics when a service cannot start', async () => {
        const user = userEvent.setup();
        api.StartService.mockRejectedValue('端口 3900 已被 node 占用。\n检查命令：lsof');
        render(<App/>);

        await user.click(await screen.findByRole('button', {name: '启动 Alpha'}));

        expect(await screen.findByRole('alertdialog', {name: 'Alpha 无法启动'})).toBeDefined();
        expect(screen.getByText(/检查命令：lsof/)).toBeDefined();
    });

    it('restarts a service from its action menu', async () => {
        const user = userEvent.setup();
        render(<App/>);

        await user.click(await screen.findByRole('button', {name: 'Alpha 更多操作'}));
        await user.click(screen.getByRole('menuitem', {name: '重启服务'}));

        await waitFor(() => expect(api.RestartService).toHaveBeenCalledWith('alpha'));
    });

    it('confirms and executes the configured cache cleanup', async () => {
        const user = userEvent.setup();
        render(<App/>);

        await user.click(await screen.findByRole('button', {name: 'Alpha 更多操作'}));
        await user.click(screen.getByRole('menuitem', {name: '执行缓存清理'}));
        expect(screen.getByRole('alertdialog', {name: '执行 Alpha 的缓存清理？'})).toBeDefined();
        await user.click(screen.getByRole('button', {name: '清除缓存'}));

        await waitFor(() => expect(api.ClearNextCache).toHaveBeenCalledWith('alpha'));
    });
});
