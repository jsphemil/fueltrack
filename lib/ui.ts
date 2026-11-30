// Shared Tailwind class strings; colours come from theme tokens in globals.css.
// Values follow the Soft UI handoff (FuelTrack Redesign canvas, component specs).

// Card: surface, radius 24, padding 20, hairline edge, shadow-1.
export const cardClass = "rounded-3xl border border-card-border bg-surface p-5 shadow-card";
export const sectionTitleClass = "text-xs font-semibold uppercase tracking-[0.06em] text-muted";
export const labelClass = "mb-1.5 block text-sm font-medium text-subtle";
export const hintClass = "tabular mt-1.5 block text-[13px] leading-[18px] text-muted";
// Input: h 52, radius 14, 1 px border-strong, value 17/24 medium; focus = primary border + 4 px halo.
export const inputClass =
  "tabular h-[52px] w-full rounded-field border border-border-strong bg-surface px-4 text-[17px] font-medium text-foreground outline-none transition placeholder:font-normal placeholder:text-muted focus:border-primary focus:ring-4 focus:ring-focus-soft disabled:opacity-60";

// Pill buttons. L = h 52 (default), M = h 44 via smallButtonClass. Pressed: darker, no shadow, scale .98.
const buttonBase =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition active:scale-[0.98] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--background),0_0_0_6px_var(--focus)] disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface-muted disabled:text-muted disabled:shadow-none disabled:active:scale-100";
const large = "h-[52px] px-[22px] text-base";
export const primaryButtonClass = `${buttonBase} ${large} bg-primary text-primary-foreground shadow-cobalt hover:bg-primary-hover active:bg-primary-pressed active:shadow-none`;
export const secondaryButtonClass = `${buttonBase} ${large} border border-border bg-surface text-foreground shadow-card hover:bg-surface-muted active:bg-surface-3 active:shadow-none`;
export const reserveButtonClass = `${buttonBase} ${large} bg-reserve text-reserve-foreground shadow-ember hover:bg-reserve-hover active:shadow-none`;
export const dangerButtonClass = `${buttonBase} ${large} border border-border bg-surface text-danger hover:bg-danger-soft active:border-danger`;
export const smallButtonClass = "h-11! px-[18px]! text-[15px]!";

// Choice chip: h 44 pill, 1 px border-strong; selected = primary-soft fill, primary border.
export const chipClass = "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-[18px] text-[15px] font-medium transition";
export function choiceClass(selected: boolean) {
  return `${chipClass} ${selected ? "border-primary bg-primary-soft font-semibold text-on-primary-soft" : "border-border-strong bg-surface text-foreground"}`;
}

// 44 × 44 ghost icon button (always give it an aria-label).
export const iconButtonClass =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-subtle transition hover:bg-surface-muted hover:text-foreground active:bg-surface-3 focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--background),0_0_0_6px_var(--focus)]";
// Small info chip (h 26).
export const tagClass = "inline-flex h-[26px] items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold";

// Switch track drawn after a visually hidden <input type="checkbox" role="switch" className="peer sr-only">:
// 52 x 32, 2 px outline; off = small grey thumb, on = cobalt track with a 24 px thumb.
export const switchClass =
  "relative h-8 w-[52px] shrink-0 rounded-full border-2 border-border-strong bg-surface-muted transition peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:shadow-[0_0_0_3px_var(--surface),0_0_0_6px_var(--focus)] after:absolute after:left-1 after:top-1/2 after:h-4 after:w-4 after:-translate-y-1/2 after:rounded-full after:bg-muted after:transition-all peer-checked:after:left-[20px] peer-checked:after:h-6 peer-checked:after:w-6 peer-checked:after:bg-primary-foreground";

export const errorTextClass = "text-sm font-medium text-danger";
export const successTextClass = "text-sm font-medium text-good";
export const mutedTextClass = "text-sm text-muted";

// localStorage key for the light/dark preference (read by the layout script).
export const THEME_STORAGE_KEY = "fueltrack:theme";
