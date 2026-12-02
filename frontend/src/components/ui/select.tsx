// Adapted from shadcn/ui Select (MIT); styles use LAL's existing CSS variables.
// Source: https://ui.shadcn.com/r/styles/new-york-v4/select.json
import * as SelectPrimitive from '@radix-ui/react-select';
import {Check, ChevronDown, ChevronUp} from 'lucide-react';
import type {ComponentProps} from 'react';
import '../../styles/select.css';

function Select(props: ComponentProps<typeof SelectPrimitive.Root>) {
    return <SelectPrimitive.Root {...props}/>;
}

function SelectValue(props: ComponentProps<typeof SelectPrimitive.Value>) {
    return <SelectPrimitive.Value data-slot="select-value" {...props}/>;
}

function SelectTrigger({className = '', children, ...props}: ComponentProps<typeof SelectPrimitive.Trigger>) {
    return <SelectPrimitive.Trigger data-slot="select-trigger" className={`lal-select ${className}`} {...props}>
        {children}<SelectPrimitive.Icon asChild><ChevronDown size={14}/></SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>;
}

function SelectContent({className = '', children, position = 'popper', ...props}: ComponentProps<typeof SelectPrimitive.Content>) {
    return <SelectPrimitive.Portal>
        <SelectPrimitive.Content data-slot="select-content" className={`lal-select-content ${className}`} position={position} sideOffset={5} collisionPadding={8} {...props}>
            <SelectScrollUpButton/>
            <SelectPrimitive.Viewport className="lal-select-options">{children}</SelectPrimitive.Viewport>
            <SelectScrollDownButton/>
        </SelectPrimitive.Content>
    </SelectPrimitive.Portal>;
}

function SelectItem({className = '', children, ...props}: ComponentProps<typeof SelectPrimitive.Item>) {
    return <SelectPrimitive.Item data-slot="select-item" className={`lal-select-option ${className}`} {...props}>
        <span className="lal-select-check"><SelectPrimitive.ItemIndicator><Check size={14}/></SelectPrimitive.ItemIndicator></span>
        <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>;
}

function SelectScrollUpButton(props: ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
    return <SelectPrimitive.ScrollUpButton data-slot="select-scroll-up-button" className="lal-select-scroll" {...props}><ChevronUp size={14}/></SelectPrimitive.ScrollUpButton>;
}

function SelectScrollDownButton(props: ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
    return <SelectPrimitive.ScrollDownButton data-slot="select-scroll-down-button" className="lal-select-scroll" {...props}><ChevronDown size={14}/></SelectPrimitive.ScrollDownButton>;
}

export {Select, SelectContent, SelectItem, SelectScrollDownButton, SelectScrollUpButton, SelectTrigger, SelectValue};
