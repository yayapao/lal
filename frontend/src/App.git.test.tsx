import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

const status = {
    serviceId: 'alpha', directory: '/tmp/alpha', state: 'dirty', root: '/tmp/alpha', branch: 'feature/workspace', commit: 'abc1234',
    detached: false, unborn: false, upstream: 'origin/main', ahead: 2, behind: 0,
    changed: 2, staged: 1, unstaged: 0, untracked: 1, conflicts: 0, error: '', checkedAt: '2026-10-14T10:00:00+08:00',
};
const details = {
    status, gitDir: '/tmp/alpha/.git', truncated: false, configError: '',
    files: [
        {path: 'src/new name.ts', previousPath: 'src/old.ts', indexStatus: 'R', worktreeStatus: '.', untracked: false, conflict: false},
        {path: 'notes.md', previousPath: '', indexStatus: '', worktreeStatus: '', untracked: true, conflict: false},
    ],
    config: [{key: 'user.name', value: 'Yango'}, {key: 'remote.origin.url', value: 'git@example.test:lal.git'},
        {key: 'lal.multiple', value: 'line one\nline two'}, {key: 'lal.multiple', value: 'another value'}, {key: 'lal.empty', value: ''}],
};

beforeEach(() => {
    api.GetAppState.mockResolvedValue({services: [alphaService], workspaces: [], configPath: '/tmp/lal.json', warning: ''});

    api.GetGitStatuses.mockResolvedValue([status]);
    api.GetServiceGitDetails.mockResolvedValue(details);
});

it('keeps a configuration draft while switching tabs and refreshes details after saving', async () => {
    const user = userEvent.setup();
    render(<App/>);
    await user.click(await screen.findByRole('button', {name: 'Git 详情'}));
    await screen.findByText('src/new name.ts');
    await user.click(screen.getByRole('tab', {name: '本地配置 5'}));
    await user.click(screen.getByRole('button', {name: '编辑 user.name'}));
    await user.clear(screen.getByRole('textbox', {name: '配置值'}));
    await user.type(screen.getByRole('textbox', {name: '配置值'}), 'New Name');
    await user.click(screen.getByRole('tab', {name: '变更文件 2'}));
    await user.click(screen.getByRole('tab', {name: '本地配置 5'}));
    expect(screen.getByRole('textbox', {name: '配置值'})).toHaveProperty('value', 'New Name');
    await user.click(screen.getByRole('button', {name: '刷新状态'}));
    await waitFor(() => expect(api.GetGitStatuses).toHaveBeenCalledTimes(2));
    expect(api.GetServiceGitDetails).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox', {name: '配置值'})).toHaveProperty('value', 'New Name');
    api.GetServiceGitDetails.mockResolvedValue({...details, config: details.config.map(entry => entry.key === 'user.name' ? {...entry, value: 'New Name'} : entry)});
    await user.click(screen.getByRole('button', {name: '保存配置'}));
    await waitFor(() => expect(api.UpdateGitConfig).toHaveBeenCalledWith('alpha', {
        directory: '/tmp/alpha', root: '/tmp/alpha', key: 'user.name', expectedValues: ['Yango'], values: ['New Name'],
    }));
    expect(await screen.findByText('user.name 已保存')).toBeDefined();
    expect(screen.getByText('New Name')).toBeDefined();
    expect(api.GetServiceGitDetails).toHaveBeenCalledTimes(2);
});
