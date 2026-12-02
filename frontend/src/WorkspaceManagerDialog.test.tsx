import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {useState} from 'react';
import {expect, it, vi} from 'vitest';
import * as main from '../wailsjs/lal/internal/launcher/models';
import {alphaService} from './testApi';
import type {WorkspaceDraft} from './types';
import WorkspaceManagerDialog from './components/WorkspaceManagerDialog';

const projects = [
    main.ServiceView.createFrom({...alphaService, workspace: 'Studio'}),
    main.ServiceView.createFrom({...alphaService, id: 'beta', name: 'Beta', workspace: '', directory: '/tmp/beta'}),
    main.ServiceView.createFrom({...alphaService, id: 'gamma', name: 'Gamma', workspace: 'Star', directory: '/tmp/gamma'}),
];
const onSave = vi.fn();
const onClose = vi.fn();
function Harness({saving = false, error = ''}: {saving?: boolean; error?: string}) {
    const [draft, setDraft] = useState<WorkspaceDraft>({workspaces: ['Studio', 'Star'], assignments: {alpha: 'Studio', beta: '', gamma: 'Star'}});
    return <WorkspaceManagerDialog services={projects} draft={draft} saving={saving} error={error} onChange={setDraft} onClose={onClose} onSave={() => onSave(draft)}/>;
}

it('moves selected projects in a batch without changing other memberships', async () => {
    const user = userEvent.setup();
    render(<Harness/>);
    await user.click(screen.getByRole('checkbox', {name: '选择项目 Alpha'}));
    await user.selectOptions(screen.getByRole('combobox', {name: '移动到 Workspace'}), JSON.stringify('Star'));
    await user.click(screen.getByRole('button', {name: '移动'}));
    await user.click(screen.getByRole('button', {name: '查看 Star'}));
    expect(screen.getByRole('checkbox', {name: '选择项目 Alpha'})).toBeDefined();
    expect(screen.getByRole('checkbox', {name: '选择项目 Gamma'})).toBeDefined();
    await user.click(screen.getByRole('button', {name: '保存'}));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({assignments: {alpha: 'Star', beta: '', gamma: 'Star'}}));
});

it('requires a delete choice and returns all members to unassigned', async () => {
    const user = userEvent.setup();
    render(<Harness/>);
    await user.click(screen.getByRole('button', {name: '删除'}));
    expect(screen.getByRole('alert').textContent).toContain('1 个项目将移到未分组');
    expect(screen.getByRole('checkbox', {name: '选择项目 Alpha'})).toBeDefined();
    await user.click(screen.getByRole('button', {name: '确认删除'}));
    expect(screen.queryByRole('button', {name: '查看 Studio'})).toBeNull();
    expect(screen.getByRole('heading', {name: '未分组'})).toBeDefined();
    await user.click(screen.getByRole('button', {name: '保存'}));
    expect(onSave).toHaveBeenCalledWith({workspaces: ['Star'], assignments: {alpha: '', beta: '', gamma: 'Star'}});
});
