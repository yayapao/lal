import {Plus, Search, ServerCog, Settings, X} from 'lucide-react';
import {useEffect, useRef} from 'react';
import type {AppModule} from '../types';
import GamepadIcon from './GamepadIcon';

export default function Toolbar({query, module, onModuleChange, onQueryChange, onAdd, onSettings}: {
    query: string; module: AppModule; onModuleChange: (module: AppModule) => void; onQueryChange: (value: string) => void; onAdd: () => void;
    onSettings: () => void;
}) {
    const search = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const focusSearch = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('[role=dialog],[role=alertdialog]')) {
                event.preventDefault(); search.current?.focus(); search.current?.select();
            }
        };
        window.addEventListener('keydown', focusSearch);
        return () => window.removeEventListener('keydown', focusSearch);
    }, []);
    const noun = module === 'game' ? '游戏' : '服务';
    return <header className="titlebar">
        <div className="module-switcher" role="tablist" aria-label="LAL 模块">
            <button type="button" role="tab" aria-selected={module === 'service'} className={module === 'service' ? 'is-active' : ''}
                onClick={() => onModuleChange('service')}><ServerCog size={14}/><span>服务</span></button>
            <button type="button" role="tab" aria-selected={module === 'game'} className={module === 'game' ? 'is-active' : ''}
                onClick={() => onModuleChange('game')}><GamepadIcon size={18}/><span>游戏</span></button>
        </div>
        <label className="search-field titlebar-search">
            <Search size={15}/>
            <input ref={search} onKeyDown={e=>{
                if(e.key==='Escape'){onQueryChange('');search.current?.blur()}
                const first=document.querySelector<HTMLButtonElement>('.global-search-result');
                if(e.key==='ArrowDown'){e.preventDefault();first?.focus()}
                if(e.key==='Enter'&&!e.nativeEvent.isComposing)first?.click();
            }} value={query} onChange={event => onQueryChange(event.target.value)} placeholder="全局搜索" aria-label="全局搜索"/>
            {query ? <button type="button" onClick={() => onQueryChange('')} aria-label="清除搜索" title="清除搜索"><X size={14}/></button> : <kbd>⌘ K</kbd>}
        </label>
        <button className="button primary titlebar-add" type="button" onClick={onAdd} aria-label={`添加${noun}`}><Plus size={16}/>添加{noun}</button>
        <button className="icon-button subtle titlebar-settings" type="button" onClick={onSettings} aria-label="设置" title="设置"><Settings size={17}/></button>
    </header>;
}
