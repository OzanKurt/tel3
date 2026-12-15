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
 * `onChange` fires for user edits only; setting `value` never echoes back.
 * The ref is the Tel3 instance (null until mounted), e.g. `ref.current?.setNumber('')`
 * to clear a half-typed number that has no E.164 value yet.
 */
import { forwardRef, useEffect, useRef } from 'react';
import type { CSSProperties, MutableRefObject, ReactElement, Ref } from 'react';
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
    /** Read once on mount; change later with `ref.current.setOptions()`. */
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

/** Applies the props as attributes; returns the attribute names set, so removed props can be cleared next time. */
function applyAttrs(input: HTMLInputElement, p: Tel3InputProps, prev: Set<string>): Set<string> {
    const attrs: Record<string, string | undefined> = { name: p.name, id: p.id, placeholder: p.placeholder, ...p.inputProps };
    const now = new Set<string>();
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined) continue;
        input.setAttribute(k, v);
        now.add(k);
    }
    for (const k of prev) if (!now.has(k)) input.removeAttribute(k);
    // tel3__input stays: tel3's own styles hang on it.
    input.className = ['tel3__input', p.inputClassName].filter(Boolean).join(' ');
    input.required = !!p.required;
    input.autofocus = !!p.autoFocus;
    input.disabled = !!p.disabled;
    input.readOnly = !!p.readOnly;
    return now;
}

function assignRef<T>(ref: Ref<T> | undefined, value: T): void {
    if (typeof ref === 'function') ref(value);
    else if (ref) (ref as MutableRefObject<T>).current = value;
}

const Tel3InputInner = (props: Tel3InputProps, ref: Ref<Tel3 | null>): ReactElement => {
    const box = useRef<HTMLDivElement>(null);
    const inst = useRef<Tel3 | null>(null);
    const last = useRef<string | undefined>(undefined);
    const attrs = useRef(new Set<string>());
    const cb = useRef(props);
    cb.current = props;
    const refRef = useRef(ref);
    refRef.current = ref;

    useEffect(() => {
        const input = document.createElement('input');
        input.type = 'tel';
        box.current!.appendChild(input);
        const p = cb.current;
        // Attributes go on first so tel3 sees the host's placeholder and disabled state.
        attrs.current = applyAttrs(input, p, attrs.current);
        const t = new Tel3(input, p.options);
        inst.current = t;
        // The instance exists only after mount, so the ref is set here rather than with useImperativeHandle.
        assignRef(refRef.current, t);
        const start = p.value ?? p.defaultValue;
        if (start) t.setNumber(start);
        last.current = p.value;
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
            assignRef(refRef.current, null);
        };
    }, []);

    useEffect(() => {
        const t = inst.current;
        if (!t || props.value === undefined || props.value === last.current) return;
        last.current = props.value;
        t.setNumber(props.value);
    }, [props.value]);

    useEffect(() => {
        const t = inst.current;
        if (t) attrs.current = applyAttrs(t.input, props, attrs.current);
    }, [props.name, props.id, props.placeholder, props.inputClassName, props.required, props.disabled, props.readOnly, props.autoFocus, props.inputProps]);

    return <div ref={box} className={props.className} style={props.style} />;
};

export const Tel3Input = forwardRef(Tel3InputInner);
Tel3Input.displayName = 'Tel3Input';
export default Tel3Input;
