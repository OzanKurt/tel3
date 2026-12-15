/**
 * Tel3Input: React wrapper. The phone `<input>` is created and owned by tel3
 * inside a container React renders, so React never fights tel3 over the DOM
 * (works in StrictMode and with React 17 to 19). React is a peer dependency.
 *
 * @example
 * ```tsx
 * const [phone, setPhone] = useState('');
 * <Tel3Input name="phone" value={phone} onChange={(n) => setPhone(n)} options={{ initialCountry: 'tr', loadUtils: () => import('@ozankurt/tel3/utils') }} />
 * ```
 */
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { CSSProperties, ReactElement, Ref } from 'react';
import { Tel3 } from '../core/Tel3';
import type { SelectedCountry, Tel3Options, ValidationError } from '../types';

export interface Tel3ChangeDetails {
    valid: boolean | null;
    country: SelectedCountry | null;
    /** What the user sees in the input. */
    display: string;
}

export interface Tel3InputProps {
    /** Controlled number (E.164 or anything parseable). */
    value?: string;
    defaultValue?: string;
    /** E.164 number ("" while unparseable) plus details. */
    onChange?: (number: string, details: Tel3ChangeDetails) => void;
    onCountryChange?: (country: SelectedCountry | null) => void;
    onValidate?: (result: { valid: boolean | null; error: ValidationError | null }) => void;
    options?: Tel3Options;
    name?: string;
    id?: string;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    autoFocus?: boolean;
    /** Class on the `<input>`. */
    inputClassName?: string;
    /** Class on the container. */
    className?: string;
    style?: CSSProperties;
    /** Extra attributes for the `<input>` (aria-*, data-*, ...). */
    inputProps?: Record<string, string>;
}

function applyAttrs(input: HTMLInputElement, p: Tel3InputProps): void {
    const attrs: Record<string, string | undefined> = { name: p.name, id: p.id, placeholder: p.placeholder, class: p.inputClassName, ...p.inputProps };
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined) input.setAttribute(k, v);
    input.required = !!p.required;
    input.autofocus = !!p.autoFocus;
    input.disabled = !!p.disabled;
    input.readOnly = !!p.readOnly;
}

const Tel3InputInner = (props: Tel3InputProps, ref: Ref<Tel3 | null>): ReactElement => {
    const box = useRef<HTMLDivElement>(null);
    const inst = useRef<Tel3 | null>(null);
    const last = useRef<string | undefined>(undefined);
    const cb = useRef(props);
    cb.current = props;
    useImperativeHandle(ref, () => inst.current, []);

    useEffect(() => {
        const input = document.createElement('input');
        input.type = 'tel';
        box.current!.appendChild(input);
        const p = cb.current;
        // Attributes go on first so tel3 sees the host's placeholder and disabled state.
        applyAttrs(input, p);
        const t = new Tel3(input, p.options);
        inst.current = t;
        const start = p.value ?? p.defaultValue;
        if (start) t.setNumber(start);
        last.current = t.getNumber();
        const offs = [
            t.on('input', ({ number, valid }) => {
                last.current = number ?? '';
                cb.current.onChange?.(number ?? '', { valid, country: t.getCountry(), display: input.value });
            }),
            t.on('countrychange', ({ country }) => cb.current.onCountryChange?.(country)),
            t.on('validate', (r) => cb.current.onValidate?.(r)),
        ];
        return () => {
            offs.forEach((off) => off());
            t.destroy();
            input.remove();
            inst.current = null;
        };
        // Options are read once; change them with ref.current.setOptions().
    }, []);

    useEffect(() => {
        const t = inst.current;
        if (!t || props.value === undefined || props.value === last.current) return;
        last.current = props.value;
        t.setNumber(props.value);
    }, [props.value]);

    useEffect(() => {
        const t = inst.current;
        if (!t) return;
        applyAttrs(t.input, props);
    }, [props.name, props.id, props.placeholder, props.inputClassName, props.required, props.disabled, props.readOnly, props.autoFocus, props.inputProps]);

    return <div ref={box} className={props.className} style={props.style} />;
};

export const Tel3Input = forwardRef(Tel3InputInner);
Tel3Input.displayName = 'Tel3Input';
export default Tel3Input;
