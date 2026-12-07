import {cleanup} from '@testing-library/react';
import {afterEach, beforeEach, vi} from 'vitest';
import {alphaService, api} from './testApi';

vi.mock('../wailsjs/lal/app', () => api);
vi.mock('@wailsio/runtime', async importOriginal => ({
    ...await importOriginal<typeof import('@wailsio/runtime')>(),
    Events: {On: vi.fn(() => () => undefined)},
    Browser: {OpenURL: vi.fn()},
}));

// jsdom does not implement the pointer/measurement APIs used by Select.
Object.defineProperties(HTMLElement.prototype, {
    hasPointerCapture: {configurable: true, value: () => false},
    setPointerCapture: {configurable: true, value: () => {}},
    releasePointerCapture: {configurable: true, value: () => {}},
    scrollIntoView: {configurable: true, value: () => {}},
});

class TestPointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 1;
        this.pointerType = init.pointerType ?? 'mouse';
    }
}

beforeEach(() => {
    vi.resetAllMocks();
    api.GetAppState.mockResolvedValue({services: [alphaService], workspaces: [], configPath: '/tmp/lal.json', warning: ''});
    api.GetLogs.mockResolvedValue([]);
    api.GetResourceUsage.mockResolvedValue([]);
    vi.stubGlobal('localStorage', {getItem: vi.fn(() => null), setItem: vi.fn()});
    vi.stubGlobal('PointerEvent', TestPointerEvent);
    vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}});
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});
