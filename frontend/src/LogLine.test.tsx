import {describe, expect, it} from 'vitest';
import {parseLogText} from './LogLine';

describe('LogLine', () => {

    it('gives actual failures precedence over passing tests and ignores zero failure counters', () => {
        expect(parseLogText('Tests: 2 failed, 8 passed', 'stdout').severity).toBe('error');
        expect(parseLogText('Tests: 0 failed, 8 passed', 'stdout').severity).toBe('success');
        expect(parseLogText('构建并导出失败：进程已退出，退出码 2', 'system').severity).toBe('error');
    });
});
