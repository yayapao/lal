import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect, it, vi} from 'vitest';
import {alphaService, api} from './testApi';
import * as main from '../wailsjs/lal/internal/launcher/models';
import LaunchTargetPanel from './components/LaunchTargetPanel';
import App from './App';

const targets = [
    {id: 'web', name: 'Web', command: 'npm run dev:web', url: '', default: true},
    {id: 'ppt', name: 'PPT', command: 'npm run dev:ppt', url: 'http://localhost:3930', default: false},
];
const project = () => main.ServiceView.createFrom({...alphaService, launchTargets: targets,
    targetViews: targets.map(target => ({...alphaService, ...target, id: `alpha::${target.id}`}))});

it('links process cards and log scope in both directions, including URLs and returning to all logs', async () => {
    const user = userEvent.setup();
    api.GetAppState.mockResolvedValue({services: [project(), {...alphaService, id: 'beta', name: 'Beta'}], workspaces: []});
    api.GetLogs.mockResolvedValue([
        {serviceId: 'alpha', targetId: 'alpha::web', timestamp: '2026-11-25T00:00:00Z', stream: 'stdout', text: '[Web] web-only-output'},
        {serviceId: 'alpha', targetId: 'alpha::ppt', timestamp: '2026-11-25T00:00:01Z', stream: 'stdout', text: '[PPT] ppt-only-output'},
    ]);
    render(<App/>);
    await user.click(await screen.findByRole('button', {name: 'Monorepo 1'}));
    await screen.findByText('web-only-output');
    await user.click(screen.getByRole('button', {name: '查看 PPT 的日志'}));
    const filter = screen.getByRole('combobox', {name: '日志进程'});
    const logPane = within(screen.getByRole('region', {name: '服务日志'}));
    expect((filter as HTMLSelectElement).value).toBe('alpha::ppt');
    expect(screen.queryByText('web-only-output')).toBeNull();
    expect(screen.getByText('ppt-only-output')).toBeDefined();
    await user.click(logPane.getByTitle('打开 http://localhost:3930'));
    expect(api.OpenServiceURL).toHaveBeenCalledWith('alpha::ppt');
    await user.selectOptions(filter, 'alpha::web');
    expect(screen.getByRole('button', {name: '查看 Web 的日志'}).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('ppt-only-output')).toBeNull();
    expect(logPane.queryByTitle('打开 http://localhost:3930')).toBeNull();
    await user.selectOptions(filter, '');
    expect(screen.getByText('web-only-output')).toBeDefined();
    expect(screen.getByText('ppt-only-output')).toBeDefined();
    await user.click(screen.getByRole('button', {name: '查看 PPT 的日志'}));
    await user.click(screen.getByRole('button', {name: '全部日志'}));
    expect((filter as HTMLSelectElement).value).toBe('');
    await user.click(screen.getByRole('button', {name: '查看 PPT 的日志'}));
    await user.click(screen.getByRole('button', {name: '普通服务 1'}));
    await user.click(screen.getByRole('heading', {name: 'Beta'}));
    expect(screen.queryByRole('combobox', {name: '日志进程'})).toBeNull();
    await user.click(screen.getByRole('button', {name: 'Monorepo 1'}));
    expect((screen.getByRole('combobox', {name: '日志进程'}) as HTMLSelectElement).value).toBe('');
    await user.click(screen.getByRole('button', {name: '查看 PPT 的日志'}));
    const withoutPPT = project();
    withoutPPT.launchTargets = withoutPPT.launchTargets!.filter(target => target.id !== 'ppt');
    withoutPPT.targetViews = withoutPPT.targetViews!.filter(target => target.id !== 'alpha::ppt');
    api.GetAppState.mockResolvedValue({services: [withoutPPT], workspaces: []});
    await user.click(screen.getByRole('button', {name: '刷新状态'}));
    expect((screen.getByRole('combobox', {name: '日志进程'}) as HTMLSelectElement).value).toBe('');
    expect(screen.queryByRole('button', {name: '查看 PPT 的日志'})).toBeNull();
    expect(api.StartService).not.toHaveBeenCalled();
    expect(api.SetDefaultLaunchTargets).not.toHaveBeenCalled();
});

it('surfaces an unavailable service even when its watcher process remains alive', async () => {
    const user = userEvent.setup();
    const service = project();
    service.targetViews![0].status = 'running';
    service.targetViews![1].status = 'running';
    service.targetViews![1].health = 'unreachable';
    render(<LaunchTargetPanel service={service} disabled={false} selectedTargetId="" onSelectTarget={vi.fn()}/>);
    const disclosure = screen.getByRole('button', {name: /2 \/ 2 个进程运行中\s*· 1 个不可用/});
    expect(disclosure).toBeDefined();
    await user.click(disclosure);
    expect(screen.getByText('地址不可达')).toBeDefined();
});
