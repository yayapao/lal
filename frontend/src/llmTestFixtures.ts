import type {CapabilityDefinition} from '../wailsjs/lal/internal/llm/models';

export function llmCapabilityFixtures(): CapabilityDefinition[] {
    return [
        {id: 'weekly-report', name: '周报汇总', inputs: [
            {id: 'git-history', name: '统计期内的 Git 提交与差异', required: false},
            {id: 'project-docs', name: '项目 README 与执行约定', required: false},
            {id: 'working-tree', name: '未提交变更', required: false},
            {id: 'user-notes', name: '用户补充记录', required: false},
        ], default: {id: 'weekly-report', enabled: false, providerId: '', prompt: '默认周报提示词',
            inputSources: ['git-history', 'project-docs', 'user-notes'], maxInputChars: 131072}},
        {id: 'commit-message', name: '生成提交信息', inputs: [
            {id: 'staged-diff', name: '已暂存差异', required: true},
            {id: 'recent-commits', name: '近期提交风格', required: false},
            {id: 'project-docs', name: '项目 README 与执行约定', required: false},
            {id: 'user-notes', name: '用户补充说明', required: false},
        ], default: {id: 'commit-message', enabled: false, providerId: '', prompt: '默认提交提示词',
            inputSources: ['staged-diff', 'recent-commits', 'user-notes'], maxInputChars: 32768}},
    ];
}
