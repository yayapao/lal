import {Hammer, LoaderCircle, X} from 'lucide-react';
import {useEffect, useId, useRef, useState} from 'react';
import {PreviewGameBuild} from '../../wailsjs/lal/app';
import type {BuildMatrix, BuildOption, BuildSelection, ServiceView} from '../types';
import {errorMessage} from '../utils';
import Select from './Select';

const supported = (options: BuildOption[], system: string) => options.filter(option => !option.systems?.length || option.systems.includes(system));
const first = (options: BuildOption[], system: string) => supported(options, system)[0]?.id ?? '';

export default function GameBuildDialog({service, matrix, onClose, onBuild}: {
    service: ServiceView; matrix: BuildMatrix; onClose: () => void; onBuild: (selection: BuildSelection) => void;
}) {
    const [selection, setSelection] = useState<BuildSelection>(() => {
        const system = matrix.systems[0]?.id ?? '';
        return {system, distribution: first(matrix.distributions, system), language: first(matrix.languages, system), advertising: first(matrix.advertising, system)};
    });
    const [preview, setPreview] = useState<{command: string; outputRoot: string} | null>(null);
    const [error, setError] = useState('');
    const dialog = useRef<HTMLDivElement>(null);
    const titleID = useId();
    const matrixRevision = JSON.stringify(matrix);
    useEffect(() => {
        let current = true;
        setPreview(null); setError('');
        PreviewGameBuild(service.id, selection).then(value => { if (current) setPreview(value); })
            .catch(failure => { if (current) setError(errorMessage(failure)); });
        return () => { current = false; };
    }, [service.id, matrixRevision, selection]);
    useEffect(() => { dialog.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus(); }, []);
    const change = (field: keyof BuildSelection, value: string) => {
        setPreview(null);
        setSelection(current => {
            const next = {...current, [field]: value};
            if (field === 'system') {
                for (const [key, options] of [['distribution', matrix.distributions], ['language', matrix.languages], ['advertising', matrix.advertising]] as const) {
                    if (!supported(options, value).some(option => option.id === next[key])) next[key] = first(options, value);
                }
            }
            return next;
        });
    };
    return <div className="modal-backdrop" role="presentation" onClick={event => event.stopPropagation()}
        onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <div ref={dialog} className="service-dialog game-build-dialog" role="dialog" aria-modal="true" aria-labelledby={titleID}
            onKeyDown={event => {
                if (event.key === 'Escape') { event.preventDefault(); onClose(); }
                if (event.key !== 'Tab') return;
                const controls = Array.from(dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled)'));
                const index = controls.indexOf(document.activeElement as HTMLElement);
                if (event.shiftKey && index === 0) { event.preventDefault(); controls.at(-1)?.focus(); }
                if (!event.shiftKey && index === controls.length - 1) { event.preventDefault(); controls[0]?.focus(); }
            }}>
            <div className="dialog-heading"><h2 id={titleID}>构建 {service.name}</h2>
                <button className="icon-button subtle" type="button" aria-label="关闭" onClick={onClose}><X size={18}/></button></div>
            <div className="build-select-grid">
                {([['system', '系统', matrix.systems], ['distribution', '发布平台', matrix.distributions],
                    ['language', '语言', matrix.languages], ['advertising', '广告', matrix.advertising]] as const).map(([field, label, options]) =>
                    <label key={field}><span>{label}</span><Select label={label} value={selection[field]} onChange={value => change(field, value)}
                        options={[...(!selection[field] ? [{value: '', label: '无可用选项', disabled: true}] : []),
                            ...options.map(option => ({value: option.id, label: option.name, disabled: Boolean(option.systems?.length && !option.systems.includes(selection.system))}))]}/></label>)}
            </div>
            <div className="build-command-preview" aria-live="polite">
                <span>构建命令</span><pre aria-label="构建命令">{preview?.command ?? (error ? '命令不可用' : '正在生成命令…')}</pre>
                <div className="build-output-path"><span>产物目录</span><code>{preview?.outputRoot || '—'}</code></div>
            </div>
            {error && <p role="alert" className="form-error">{error}</p>}
            <div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>取消</button>
                <button className="button primary" type="button" disabled={!preview || Boolean(error)} onClick={() => onBuild(selection)}>
                    {preview || error ? <Hammer size={15}/> : <LoaderCircle size={15} className="spin"/>}构建并打包</button></div>
        </div>
    </div>;
}
