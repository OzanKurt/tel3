/**
 * Dropdown positioning + modal compatibility.
 *
 * Two strategies:
 *  - in-flow (parent === null): the dropdown stays inside the wrap and is laid
 *    out by CSS; we only toggle a flip-up class when there's no room below.
 *  - portaled (parent !== null): the dropdown is moved into `parent` and placed
 *    with viewport (fixed) coordinates. Portaling into a modal/dialog ancestor
 *    is what makes tel3 work inside Bootstrap 4/5/6 modals, native <dialog>
 *    and Alpine (`x-trap`) modals: the modal's focus trap treats the search
 *    input as "inside" the modal, and the dropdown escapes any
 *    `overflow:hidden` clipping. Fixed coordinates need no knowledge of the
 *    parent's scroll offset or positioning.
 */

export type DropdownParent = 'auto' | 'self' | 'body' | HTMLElement;

const MODAL_SELECTOR = 'dialog, .modal, [role="dialog"], [x-trap], .fixed[x-data]';
const MIN_WIDTH = 288;
const EDGE = 8;

/** Resolve where the dropdown should live. null => keep it in-flow in the wrap. */
export function resolveDropdownParent(control: HTMLElement, appendTo: DropdownParent): HTMLElement | null {
    // nodeType instead of instanceof: an element from another frame is still an element.
    if (typeof appendTo === 'object' && appendTo?.nodeType === 1) return appendTo;
    if (appendTo === 'self') return null;
    if (appendTo === 'body') return document.body;
    // 'auto': portal into a modal/dialog ancestor if present, else stay in-flow.
    return control.closest<HTMLElement>(MODAL_SELECTOR);
}

/** Open upward when there isn't room below but there is above. */
export function computeFlip(
    rect: { top: number; bottom: number },
    dropdownHeight: number,
    viewportHeight: number,
): boolean {
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    return spaceBelow < dropdownHeight && spaceAbove > spaceBelow;
}

/** Place a portaled dropdown with fixed (viewport) coordinates, clamped to the screen. */
export function placeDropdown(control: HTMLElement, dropdown: HTMLElement, gap: number, z: number): void {
    const s = dropdown.style;
    // Fixed before measuring: an in-flow dropdown can add a scrollbar to the modal and shift the control.
    s.position = 'fixed';
    const cr = control.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    s.zIndex = String(z);
    s.right = 'auto';
    const width = Math.min(Math.max(cr.width, MIN_WIDTH), vw - 2 * EDGE);
    s.width = `${width}px`;
    s.left = `${Math.max(EDGE, Math.min(cr.left, vw - width - EDGE))}px`;
    s.maxHeight = '';
    const flipUp = computeFlip(cr, dropdown.offsetHeight || 0, vh);
    const room = (flipUp ? cr.top : vh - cr.bottom) - gap - EDGE;
    s.maxHeight = `${Math.max(160, Math.min(320, room))}px`;
    if (flipUp) {
        s.top = 'auto';
        s.bottom = `${vh - cr.top + gap}px`;
    } else {
        s.bottom = 'auto';
        s.top = `${cr.bottom + gap}px`;
    }
}

/** Clear inline coords applied by placeDropdown or in-flow placement so CSS takes over again. */
export function resetDropdown(dropdown: HTMLElement): void {
    const s = dropdown.style;
    for (const k of ['position', 'top', 'bottom', 'left', 'right', 'width', 'zIndex', 'display', 'maxHeight'] as const) s[k] = '';
}
