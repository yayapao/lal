import {useState} from 'react';
import {Sparkles, Check, Copy, Download, LoaderCircle} from 'lucide-react';
import {CopyRepairPrompt, DownloadRepairPrompt} from '../../wailsjs/lal/app';
import {errorMessage} from '../utils';
import type {ServiceView} from '../types';

export default function BuildFailureActions({service, prompt,locate,retry,summary}: {summary?:string;service: ServiceView; prompt: string;locate?:()=>void;retry?:()=>void}) {
    const [preview,setPreview]=useState(false);
    const [busy, setBusy] = useState<'copy' | 'download' | null>(null);
    const [message, setMessage] = useState('');
    const [copied, setCopied] = useState(false);
    const act = async (action: 'copy' | 'download') => {
        setBusy(action);
        setMessage('');
        try {
            if (action === 'copy') {
                await CopyRepairPrompt(prompt);
                setCopied(true);
                setMessage('已复制，粘贴给 Codex 或其他 agent 即可');
            } else {
                const path = await DownloadRepairPrompt(service.id, prompt);
                if (path) setMessage(`已导出到 ${path}`);
            }
        } catch (error) {
            setMessage(errorMessage(error));
        } finally {
            setBusy(null);
        }
    };
    return <div className="build-failure-actions">
        <div className="build-failure-title"><Sparkles size={16}/><strong>构建 / 脚本失败</strong><code title={summary}>{summary}</code></div>
        {preview && <pre className="wb-preview">{prompt}</pre>}
        <div className="build-failure-buttons">
            <button type="button" onClick={locate}>定位原文</button>
            <button type="button" onClick={()=>setPreview(!preview)}>查看上下文</button>
            {retry && <button type="button" onClick={retry}>重新运行</button>}
            <button type="button" onClick={() => void act('copy')} disabled={busy !== null}>
                {busy === 'copy' ? <LoaderCircle className="spin" size={13}/> : copied ? <Check size={13}/> : <Copy size={13}/>}
                复制修复 Prompt
            </button>
            <button type="button" onClick={() => void act('download')} disabled={busy !== null}>
                {busy === 'download' ? <LoaderCircle className="spin" size={13}/> : <Download size={13}/>}
                导出 Prompt
            </button>
        </div>
        {message && <span className="build-failure-feedback" role="status">{message}</span>}
    </div>;
}
