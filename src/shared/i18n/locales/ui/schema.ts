import type { uiPtBR } from './pt-BR';

/** Same keys in every language (checked by the i18n parity test). */
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type UiSchema = Widen<typeof uiPtBR>;
