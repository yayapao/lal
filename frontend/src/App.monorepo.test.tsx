import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

const project = (id: string, name: string, workspace = 'Product') => ({...alphaService, id, name, workspace,
    launchTargets: [{id: 'web', name: `${name} Web`, command: 'npm run web', default: true},
        {id: 'worker', name: `${name} Worker`, command: 'npm run worker', default: false}],
    targetViews: [{...alphaService, id: `${id}::web`}, {...alphaService, id: `${id}::worker`}],
});

it('classifies projects separately and clears batch selections when switching categories', async () => {
    const user = userEvent.setup();
    api.GetAppState.mockResolvedValue({services: [project('mono', 'Mono'), alphaService]});
    const {container} = render(<App/>);
    await user.click(await screen.findByRole('checkbox', {name: '选择 Alpha'}));
    expect(screen.getAllByText('已选 1').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', {name: '查看 Mono Web 的日志'})).toBeNull();
    expect(screen.queryByRole('heading', {name: 'Mono'})).toBeNull();
    expect(screen.queryByRole('button', {name: '收起 Product'})).toBeNull();
    await user.click(screen.getByRole('button', {name: 'Monorepo 1'}));
    expect(screen.getByRole('button', {name: 'Monorepo 1'}).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', {name: '查看 Mono Web 的日志'})).toBeDefined();
    expect(screen.getByRole('button', {name: '查看 Mono Worker 的日志'})).toBeDefined();
    expect(container.querySelector('.monorepo-pane .workspace-group')).toBeNull();
    expect(container.querySelector('.monorepo-pane .service-row')).toBeNull();
    expect(screen.queryByRole('button', {name: /个进程运行中/})).toBeNull();
    await user.click(screen.getByRole('button', {name: '普通服务 1'}));
    expect((screen.getByRole('checkbox', {name: '选择 Alpha'}) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryAllByText('已选 1')).toHaveLength(0);
    expect(api.StartService).not.toHaveBeenCalled();
    expect(api.StopService).not.toHaveBeenCalled();
});

it('remembers the selected Monorepo when switching to Games and back', async () => {
    const user = userEvent.setup();
    const other = project('other', 'Other Mono');
    const game = {...alphaService, id: 'game', name: 'Game', module: 'game', projectType: 'godot'};
    api.GetAppState.mockResolvedValue({services: [project('mono', 'Mono'), other, game]});
    render(<App/>);

    await user.click(await screen.findByRole('button', {name: 'Monorepo 2'}));
    const picker = screen.getByRole('combobox', {name: 'Monorepo 项目'}) as HTMLSelectElement;
    await user.selectOptions(picker, 'other');
    expect(picker.value).toBe('other');

    await user.click(screen.getByRole('tab', {name: '游戏'}));
    expect(screen.getByRole('heading', {name: 'Game'})).toBeDefined();
    await user.click(screen.getByRole('tab', {name: '服务'}));
    expect((screen.getByRole('combobox', {name: 'Monorepo 项目'}) as HTMLSelectElement).value).toBe('other');
});
