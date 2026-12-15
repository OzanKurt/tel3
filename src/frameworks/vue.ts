/**
 * Tel3Input: Vue 3 component with `v-model` (E.164 number). The `<input>` is
 * created and owned by tel3 inside the component's root element. Vue is a
 * peer dependency. `class` and `style` go on the root; other attributes
 * (aria-*, data-*, autocomplete, ...) go on the input.
 *
 * @example
 * ```vue
 * <Tel3Input v-model="phone" name="phone" :options="{ initialCountry: 'tr' }" @countrychange="onCountry" />
 * ```
 */
import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { PropType } from 'vue';
import { Tel3 } from '../core/Tel3';
import type { Tel3Options } from '../types';

const ATTRS = ['name', 'id', 'placeholder'] as const;

export const Tel3Input = defineComponent({
    name: 'Tel3Input',
    inheritAttrs: false,
    props: {
        modelValue: { type: String, default: undefined },
        /** Read once on mount. */
        options: { type: Object as PropType<Tel3Options>, default: () => ({}) },
        name: String,
        id: String,
        placeholder: String,
        inputClass: String,
        required: Boolean,
        disabled: Boolean,
        readonly: Boolean,
    },
    emits: ['update:modelValue', 'countrychange', 'validate', 'ready'],
    setup(props, { emit, expose, attrs }) {
        const root = ref<HTMLElement | null>(null);
        let t: Tel3 | null = null;
        let last: string | undefined;

        const apply = (input: HTMLInputElement): void => {
            for (const k of ATTRS) {
                const v = props[k];
                if (v !== undefined) input.setAttribute(k, v);
                else input.removeAttribute(k);
            }
            for (const [k, v] of Object.entries(attrs)) {
                if (k === 'class' || k === 'style' || /^on[A-Z]/.test(k)) continue;
                if (v === false || v == null) input.removeAttribute(k);
                else input.setAttribute(k, v === true ? '' : String(v));
            }
            // tel3__input stays: tel3's own styles hang on it.
            input.className = ['tel3__input', props.inputClass].filter(Boolean).join(' ');
            input.required = props.required;
            input.disabled = props.disabled;
            input.readOnly = props.readonly;
        };

        onMounted(() => {
            const input = document.createElement('input');
            input.type = 'tel';
            apply(input);
            root.value!.appendChild(input);
            t = new Tel3(input, props.options);
            if (props.modelValue) t.setNumber(props.modelValue);
            last = props.modelValue;
            t.on('input', ({ number }) => {
                last = number ?? '';
                emit('update:modelValue', last);
            });
            t.on('countrychange', ({ country }) => emit('countrychange', country));
            t.on('validate', (r) => emit('validate', r));
            void t.ready.then(() => t && emit('ready', t));
        });

        watch(
            () => props.modelValue,
            (v) => {
                if (!t || v === undefined || v === last) return;
                last = v;
                t.setNumber(v);
            },
        );
        watch(
            () => [props.name, props.id, props.placeholder, props.inputClass, props.required, props.disabled, props.readonly, { ...attrs }],
            () => t && apply(t.input),
        );

        onBeforeUnmount(() => {
            t?.destroy();
            t = null;
        });

        expose({ instance: () => t });
        return () => h('div', { ref: root, class: ['tel3-vue', attrs.class], style: attrs.style });
    },
});

export default Tel3Input;
