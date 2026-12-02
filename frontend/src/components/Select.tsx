import {useId} from 'react';
import {Select as SelectRoot, SelectContent, SelectItem, SelectTrigger, SelectValue} from './ui/select';

type SelectOption = {value: string; label: string; disabled?: boolean};

export default function Select({id, value, options, onChange, disabled, label, className = ''}: {
    id?: string; value: string; options: SelectOption[]; onChange: (value: string) => void;
    disabled?: boolean; label?: string; className?: string;
}) {
    const emptyValue = useId();
    return <SelectRoot value={value || emptyValue} disabled={disabled} onValueChange={next => onChange(next === emptyValue ? '' : next)}>
        <SelectTrigger id={id} className={className} aria-label={label}><SelectValue/></SelectTrigger>
        <SelectContent onClick={event => event.stopPropagation()} onEscapeKeyDown={event => event.stopPropagation()}>
            {options.map(option => <SelectItem key={option.value} value={option.value || emptyValue} disabled={option.disabled}>{option.label}</SelectItem>)}
        </SelectContent>
    </SelectRoot>;
}
