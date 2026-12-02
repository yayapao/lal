import {describe, expect, it} from 'vitest';
import {analyzeBuildLogs, createRepairPrompt} from './buildDiagnostics';
import type {LogLineEntry} from './LogLine';
import {alphaService} from './testApi';

const service = {...alphaService, module: 'game', buildCommand: 'wrong-default'};
const log = (text: string, stream = 'stdout'): LogLineEntry => ({timestamp: '2026-11-18T18:11:25+08:00', stream, text});
const failed = [
    log('开始构建并导出 [Web · English]：python3 build.py --web --en', 'system'),
    log('asset hashes: passed'),
    log('ERROR: missing import', 'stderr'),
    log('  at scripts/main.gd:42', 'stderr'),
    log('cleaning up temporary output'),
    log('[Web · English] 构建并导出失败：进程已退出，退出码 1', 'system'),
    log('unrelated later output'),
];

describe('build diagnostics', () => {

    it('resets the repair action on a new run and keeps successful or cancelled runs out of the failure range', () => {
        expect(analyzeBuildLogs([...failed, failed[0]], service).latest).toBeUndefined();
        for (const end of ['构建并导出完成', '构建已取消']) {
            const result = analyzeBuildLogs([...failed.slice(0, 4), log(end, 'system')], service);
            expect(result.ranges).toHaveLength(0);
            expect(result.latest).toBeUndefined();
        }
    });

    it('caps oversized prompts while retaining the first error and process exit', () => {
        const entries = [failed[0], failed[2], ...Array.from({length: 500}, () => log('x'.repeat(500))), failed[5]];
        const result = analyzeBuildLogs(entries, service);
        const prompt = createRepairPrompt(service, entries, result.latest!);
        expect(prompt.length).toBeLessThan(35000);
        expect(prompt).toContain('ERROR: missing import');
        expect(prompt).toContain('退出码 1');
        expect(prompt).toContain('截断');
    });
});
