import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it} from 'vitest';
import {alphaService, api} from './testApi';
import App from './App';

const wifi = {name: 'en0', label: 'Wi-Fi', up: true, hardware: true, loopback: false,
    ipv4: ['192.168.31.108'], ipv6: ['fe80::1234%en0'], subnetMask: '255.255.255.0', gateway: '192.168.31.1', mac: '12:34:56:78:90:ab', mtu: 1500};
const snapshot = {primaryInterface: 'en0', interfaces: [wifi, {...wifi, name: 'utun0', label: 'utun0', hardware: false, gateway: '', ipv4: []}],
    dns: ['192.168.31.1', '223.5.5.5'], hostname: 'Mac.local', ifconfig: 'en0: flags=8863<UP>\n\tinet 192.168.31.108', warnings: [], checkedAt: '2026-10-29T12:00:00+08:00'};

beforeEach(() => {
    api.GetAppState.mockResolvedValue({services: [alphaService], workspaces: [], configPath: '', warning: ''});

    api.GetNetworkInfo.mockResolvedValue(snapshot);
    api.CopyNetworkValue.mockResolvedValue(undefined);
});

describe('network information', () => {

    it('copies exact summary, scoped IPv6 and raw values, with failure feedback', async () => {
        const user = userEvent.setup();
        render(<App/>);
        await screen.findByText(wifi.ipv4[0]);
        await user.click(screen.getByRole('button', {name: '复制局域网 IPv4'}));
        expect(api.CopyNetworkValue).toHaveBeenLastCalledWith(wifi.ipv4[0]);
        expect(await screen.findByText('局域网 IPv4已复制')).toBeDefined();
        await user.click(screen.getByRole('button', {name: '查看网络详情'}));
        await user.click(screen.getByRole('button', {name: '复制IPv6 地址'}));
        expect(api.CopyNetworkValue).toHaveBeenLastCalledWith('fe80::1234%en0');
        await user.click(screen.getByRole('tab', {name: 'ifconfig'}));
        await user.click(screen.getByRole('button', {name: '复制ifconfig 输出'}));
        expect(api.CopyNetworkValue).toHaveBeenLastCalledWith(snapshot.ifconfig);
        api.CopyNetworkValue.mockRejectedValueOnce('剪贴板不可用');
        await user.click(screen.getByRole('button', {name: '复制ifconfig 输出'}));
        expect(await screen.findByText('复制失败：剪贴板不可用')).toBeDefined();
    });
});
