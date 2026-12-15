/**
 * Angular standalone directive with ControlValueAccessor and Validator, so it
 * works with reactive forms, template-driven forms and signals. Built with
 * ngc partial compilation, so AOT apps link it like any Angular library.
 *
 * @example
 * ```ts
 * import { Tel3Directive } from '@ozankurt/tel3/angular';
 * @Component({ imports: [ReactiveFormsModule, Tel3Directive], template: `
 *   <input type="tel" [formControl]="phone" tel3 [tel3Options]="{ initialCountry: 'tr' }" (tel3CountryChange)="onCountry($event)">
 * ` })
 * ```
 * The control value is the E.164 number ("" while unparseable). The validator
 * reports `{ tel3: { error } }` for invalid, non-empty numbers once the engine
 * has loaded.
 */
import { Directive, ElementRef, EventEmitter, forwardRef, Input, NgZone, OnDestroy, OnInit, Output } from '@angular/core';
import { NG_VALIDATORS, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { AbstractControl, ControlValueAccessor, ValidationErrors, Validator } from '@angular/forms';
import { Tel3 } from '../../core/Tel3';
import type { SelectedCountry, Tel3Options } from '../../types';

@Directive({
    selector: 'input[tel3]',
    standalone: true,
    exportAs: 'tel3',
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => Tel3Directive), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => Tel3Directive), multi: true },
    ],
})
export class Tel3Directive implements OnInit, OnDestroy, ControlValueAccessor, Validator {
    @Input() tel3Options: Tel3Options = {};
    @Output() tel3CountryChange = new EventEmitter<SelectedCountry | null>();
    @Output() tel3Ready = new EventEmitter<Tel3>();

    instance: Tel3 | null = null;
    private pending: string | null = null;
    private onChange: (v: string) => void = () => {};
    private onTouched: () => void = () => {};
    private onValidatorChange: () => void = () => {};

    constructor(
        private el: ElementRef<HTMLInputElement>,
        private zone: NgZone,
    ) {}

    ngOnInit(): void {
        // Nothing to enhance during server-side rendering.
        if (typeof document === 'undefined') return;
        // Run outside Angular so typing does not trigger change detection twice.
        const t = this.zone.runOutsideAngular(() => new Tel3(this.el.nativeElement, this.tel3Options));
        this.instance = t;
        if (this.pending !== null) t.setNumber(this.pending);
        t.on('input', ({ number }) => this.zone.run(() => this.onChange(number ?? '')));
        t.on('countrychange', ({ country }) => this.zone.run(() => this.tel3CountryChange.emit(country)));
        this.el.nativeElement.addEventListener('blur', () => this.zone.run(() => this.onTouched()));
        void t.ready.then(() =>
            this.zone.run(() => {
                this.onValidatorChange();
                this.tel3Ready.emit(t);
            }),
        );
    }

    ngOnDestroy(): void {
        this.instance?.destroy();
        this.instance = null;
    }

    writeValue(value: string | null): void {
        const v = value ?? '';
        // setNumber emits no "input", so writing the model never calls onChange back.
        if (!this.instance) this.pending = v;
        else if (v !== this.instance.getNumber()) this.instance.setNumber(v);
    }

    registerOnChange(fn: (v: string) => void): void {
        this.onChange = fn;
    }

    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }

    setDisabledState(disabled: boolean): void {
        if (this.instance) this.instance.setDisabled(disabled);
        else this.el.nativeElement.disabled = disabled;
    }

    validate(_control: AbstractControl): ValidationErrors | null {
        const t = this.instance;
        if (!t || !this.el.nativeElement.value.trim()) return null;
        return t.isValid() === false ? { tel3: { error: t.getValidationError() } } : null;
    }

    registerOnValidatorChange(fn: () => void): void {
        this.onValidatorChange = fn;
    }
}
