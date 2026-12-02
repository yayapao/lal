import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it, vi} from 'vitest';
import {alphaService, api} from './testApi';
import * as main from '../wailsjs/lal/internal/launcher/models';
import ServiceDialog from './components/ServiceDialog';

const project = {
    directory: '/tmp/niu', name: 'niu', workspace: 'Studio', projectType: 'nextjs',
    command: 'pnpm run dev', url: 'http://localhost:35790', cleanCommand: 'pnpm run clean',
    scripts: [
        {name: 'dev', command: 'pnpm run dev', preview: 'next dev --port 35790', url: 'http://localhost:35790'},
        {name: 'start', command: 'pnpm run start', preview: 'next start --port 4000', url: 'http://localhost:4000'},
    ], sources: ['package.json'], warnings: [],
};
const onSaved = vi.fn().mockResolvedValue(undefined);
const onClose = vi.fn();

function createDialog() {
    return render(<ServiceDialog state={{mode: 'create', module: 'service'}} services={[
        main.ServiceView.createFrom({...alphaService, workspace: 'Studio'}),
        main.ServiceView.createFrom({...alphaService, id: 'beta', workspace: 'Studio'}),
    ]} onClose={onClose} onSaved={onSaved}/>);
}

async function chooseDirectory() {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', {name: '选择目录'}));
    await waitFor(() => expect((screen.getByRole('textbox', {name: '服务名称'}) as HTMLInputElement).value).toBe('niu'));
    return user;
}

beforeEach(() => {
    api.DetectProject.mockResolvedValue(project);
    api.ChooseDirectory.mockResolvedValue('/tmp/niu');
    api.CreateService.mockResolvedValue({...alphaService, name: 'niu'});
});

it('starts with the directory and fills project settings before saving a selected workspace', async () => {
    createDialog();
    expect(document.activeElement).toBe(screen.getByRole('textbox', {name: '项目目录'}));
    const user = await chooseDirectory();
    expect(api.DetectProject).toHaveBeenCalledWith('/tmp/niu');
    expect((screen.getByRole('textbox', {name: '启动命令'}) as HTMLInputElement).value).toBe('pnpm run dev');
    expect((screen.getByLabelText(/访问地址/) as HTMLInputElement).value).toBe('http://localhost:35790');
    expect((screen.getByRole('combobox', {name: 'Workspace'}) as HTMLSelectElement).value).toBe('Studio');
    expect(screen.getAllByRole('option', {name: 'Studio'})).toHaveLength(1);
    await user.selectOptions(screen.getByRole('combobox', {name: 'Workspace'}), 'Studio');
    await user.click(screen.getByRole('button', {name: '添加服务'}));
    expect(api.CreateService).toHaveBeenCalledWith({
        name: 'niu', module: 'service', category: 'standalone', workspace: 'Studio', directory: '/tmp/niu', command: 'pnpm run dev',
        url: 'http://localhost:35790', cleanCommand: 'pnpm run clean',
    });
    expect(onSaved).toHaveBeenCalled();
});

it('preserves edits made while project detection is pending', async () => {
    let finish!: (value: typeof project) => void;
    api.DetectProject.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    createDialog();
    await userEvent.setup().click(screen.getByRole('button', {name: '选择目录'}));
    await waitFor(() => expect(api.DetectProject).toHaveBeenCalled());
    fireEvent.change(screen.getByRole('textbox', {name: '服务名称'}), {target: {value: '我的服务'}});
    fireEvent.change(screen.getByRole('textbox', {name: '启动命令'}), {target: {value: 'npm run custom'}});
    expect((screen.getByRole('button', {name: '添加服务'}) as HTMLButtonElement).disabled).toBe(true);
    finish(project);
    await screen.findByText(/已读取 package.json/);
    expect((screen.getByRole('textbox', {name: '服务名称'}) as HTMLInputElement).value).toBe('我的服务');
    expect((screen.getByRole('textbox', {name: '启动命令'}) as HTMLInputElement).value).toBe('npm run custom');
    expect((screen.getByLabelText(/访问地址/) as HTMLInputElement).value).toBe('');
});

it('ignores a stale result after the project directory changes', async () => {
    let finishFirst!: (value: typeof project) => void;
    api.DetectProject.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
        .mockResolvedValueOnce({...project, directory: '/tmp/second', name: 'second'});
    createDialog();
    await userEvent.setup().click(screen.getByRole('button', {name: '选择目录'}));
    await waitFor(() => expect(api.DetectProject).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByRole('textbox', {name: '项目目录'}), {target: {value: '/tmp/second'}});
    await waitFor(() => expect((screen.getByRole('textbox', {name: '服务名称'}) as HTMLInputElement).value).toBe('second'));
    finishFirst(project);
    await waitFor(() => expect((screen.getByRole('textbox', {name: '服务名称'}) as HTMLInputElement).value).toBe('second'));
    expect((screen.getByRole('textbox', {name: '项目目录'}) as HTMLInputElement).value).toBe('/tmp/second');
});

it('keeps configured fields and unassigned membership when editing an existing service', async () => {
    render(<ServiceDialog state={{mode: 'edit', service: main.ServiceView.createFrom({...alphaService, workspace: 'Studio', configuredWorkspace: ''})}}
        services={[main.ServiceView.createFrom({...alphaService, workspace: 'Studio'})]} onClose={onClose} onSaved={onSaved}/>);
    expect((screen.getByRole('combobox', {name: 'Workspace'}) as HTMLSelectElement).value).toBe('');
    fireEvent.change(screen.getByRole('textbox', {name: '服务名称'}), {target: {value: 'Updated'}});
    await userEvent.setup().click(screen.getByRole('button', {name: '保存'}));
    expect(api.DetectProject).not.toHaveBeenCalled();
    expect(api.UpdateService).toHaveBeenCalledWith('alpha', expect.objectContaining({name: 'Updated', workspace: ''}));
});
