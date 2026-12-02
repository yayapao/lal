import {act, renderHook, waitFor} from '@testing-library/react';
import {expect, it, vi} from 'vitest';
import * as main from '../../wailsjs/lal/internal/launcher/models';
import {alphaService, api} from '../testApi';
import {useGitDetails} from './useGitDetails';

const service = (directory = '/tmp/alpha') => main.ServiceView.createFrom({...alphaService, directory});
const status = (directory = '/tmp/alpha', state = 'clean') => main.GitStatus.createFrom({serviceId: 'alpha', directory, state, branch: 'main'});
const details = (directory: string) => main.GitDetails.createFrom({status: status(directory), files: [], config: []});

it('never displays old Git details after the project directory changes', async () => {
    let resolveOld!: (value: main.GitDetails) => void;
    const onStatus = vi.fn();
    api.GetServiceGitDetails.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; })).mockResolvedValue(details('/tmp/new'));
    const {result, rerender} = renderHook(({project}) => useGitDetails(project, 0, onStatus), {initialProps: {project: service()}});
    rerender({project: service('/tmp/new')});
    await waitFor(() => expect(result.current.details?.status.directory).toBe('/tmp/new'));
    await act(async () => resolveOld(details('/tmp/alpha')));
    expect(result.current.details?.status.directory).toBe('/tmp/new');
    expect(onStatus).toHaveBeenCalledTimes(1);
});
