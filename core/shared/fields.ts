/**
 * What can be tuned. Every field declared here automatically gets validation, syncing to all players,
 * saving, and a control in the admin console. To add a setting: add a field, then read it in the game code.
 */
export interface NumField { type: "num"; def: number; min: number; max: number; help: string }
export interface BoolField { type: "bool"; def: boolean; help: string }
export interface TextField { type: "text"; def: string; help: string; long?: boolean }
export interface ColorField { type: "color"; def: string; help: string }
export interface PickField<O extends string = string> { type: "pick"; def: O; options: readonly O[]; help: string }
export interface RefField { type: "ref"; def: string; group: string; optional?: boolean; help: string }
export type Field = NumField | BoolField | TextField | ColorField | PickField | RefField;

export const num = (def: number, min: number, max: number, help = ""): NumField => ({ type: "num", def, min, max, help });
export const bool = (def: boolean, help = ""): BoolField => ({ type: "bool", def, help });
export const text = (def: string, help = "", long = false): TextField => ({ type: "text", def, help, long });
export const color = (def: string, help = ""): ColorField => ({ type: "color", def, help });
export const pick = <const O extends string>(def: NoInfer<O>, options: readonly O[], help = ""): PickField<O> => ({ type: "pick", def, options, help });
export const ref = (def: string, group: string, help = "", optional = false): RefField => ({ type: "ref", def, group, optional, help });

export type ValueOf<F> = F extends NumField ? number : F extends BoolField ? boolean : F extends PickField<infer O> ? O : string;
/** The values that belong to a group of fields. */
export type EntryOf<S> = { -readonly [K in keyof S]: ValueOf<S[K]> };
