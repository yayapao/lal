import type {BuildMatrix} from '../types';

export default function BuildMatrixFields({matrix, disabled, onChange}: {
    matrix: BuildMatrix; disabled: boolean; onChange: (matrix: BuildMatrix) => void;
}) {
    return <div className="build-profile-fields">
        <label><span>基础构建命令</span><textarea className="command-input" aria-label="基础构建命令" required rows={2}
            maxLength={2000} spellCheck={false} disabled={disabled} value={matrix.command}
            onChange={event => onChange({...matrix, command: event.target.value})}/></label>
        <label><span>产物目录</span><input className="command-input" aria-label="产物目录" required maxLength={500}
            disabled={disabled} value={matrix.outputRoot} onChange={event => onChange({...matrix, outputRoot: event.target.value})}/></label>
        <dl className="build-matrix-summary">
            {([['系统', matrix.systems], ['发布平台', matrix.distributions], ['语言', matrix.languages], ['广告', matrix.advertising]] as const)
                .map(([name, options]) => <div key={name}><dt>{name}</dt><dd>{options.map(option => option.name).join(' / ')}</dd></div>)}
        </dl>
        <span className="field-hint">选项与参数由项目 .lal.json 声明，修改后可从项目重新读取。</span>
    </div>;
}
