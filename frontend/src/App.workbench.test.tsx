import {render,screen,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect,it} from 'vitest';
import App from './App';
import {alphaService,api} from './testApi';

it('previews the full group across filters, skipping running and external projects',async()=>{
    const user=userEvent.setup();
    const base={...alphaService,workspace:'Lab'};
    api.GetAppState.mockResolvedValue({services:[base,{...base,id:'b',name:'Beta',status:'failed'},
        {...base,id:'c',name:'External',port:{matchesProject:true}},{...base,id:'d',name:'Live',status:'running'}]});
    api.StartServices.mockResolvedValue({changed:1,errors:[]});
    render(<App/>);
    await user.click(await screen.findByRole('button',{name:'异常'}));
    await user.click(screen.getByRole('button',{name:'启动组 Lab'}));
    const dialog=screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Alpha');
    expect(dialog.textContent).not.toContain('External');
    expect(api.StartServices).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button',{name:'启动'}));
    expect(api.StartServices.mock.calls.map(call=>call[0])).toEqual([['alpha'],['b']]);
});

it('isolates script output and finds text inside service logs',async()=>{
    const user=userEvent.setup();
    const base={serviceId:'alpha',stream:'stdout',timestamp:'2026-12-31T11:00:00Z'};
    api.GetLogs.mockResolvedValue([{...base,text:'web ready'},{...base,run:base.timestamp+' check',text:'script check'}]);
    render(<App/>);
    await screen.findByText('script check');
    expect(screen.queryByText('web ready')).toBeNull();
    await user.selectOptions(screen.getByLabelText('日志来源'),'');
    await user.type(screen.getByLabelText('查找日志'),'ready');
    expect(document.querySelector('.wb-hit')?.textContent).toContain('web ready');
    expect(screen.queryByText('script check')).toBeNull();
});
