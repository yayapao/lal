import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect, it, vi} from 'vitest';
import * as main from '../wailsjs/lal/internal/launcher/models';
import {alphaService, api} from './testApi';
import GitConfigPanel from './components/GitConfigPanel';

const service = main.ServiceView.createFrom(alphaService);
const details = main.GitDetails.createFrom({
    status: {serviceId: 'alpha', directory: '/tmp/alpha', root: '/tmp/alpha', state: 'clean'}, configError: '', files: [],
    config: [{key: 'user.name', value: 'Yango'}, {key: 'lal.multiple', value: 'same'}, {key: 'lal.multiple', value: 'same'}, {key: 'lal.multiple', value: 'line1\nline2'}],
});
const onSaved = vi.fn().mockResolvedValue(undefined);
const onEditingChange = vi.fn();
const panel = (data = details) => <GitConfigPanel service={service} details={data} onSaved={onSaved} onEditingChange={onEditingChange}/>;

it('confirms deletion and retains the form when the backend reports an external edit', async () => {
    const user = userEvent.setup();
    render(panel());
    await user.click(screen.getByRole('button', {name: '编辑 user.name'}));
    await user.click(screen.getByRole('button', {name: '删除配置'}));
    expect(api.UpdateGitConfig).not.toHaveBeenCalled();
    api.UpdateGitConfig.mockRejectedValueOnce('user.name 已被其他程序修改，请重新读取后编辑');
    await user.click(screen.getByRole('button', {name: '确认删除'}));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'user.name 已被其他程序修改，请重新读取后编辑');
    expect(screen.getByRole('textbox', {name: '配置值'})).toHaveProperty('value', 'Yango');
    expect(onSaved).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', {name: '确认删除'}));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(api.UpdateGitConfig).toHaveBeenLastCalledWith('alpha', {
        directory: '/tmp/alpha', root: '/tmp/alpha', key: 'user.name', expectedValues: ['Yango'], values: [],
    });
});
