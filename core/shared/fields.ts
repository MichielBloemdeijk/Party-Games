/**
 * What can be tuned. Every field declared here automatically gets validation, syncing to all players,
 * saving, and a control in the admin console. To add a setting: add a field, then read it in the game code.
 */
/**
 * May a match count for the leaderboards when somebody changed this from `normal` to `value`? Without a rule, numbers may be between half
 * and double the normal value, and anything else has to stay the same.
 */
export type Fair = (value: any, normal: any) => boolean;
interface Rule { fair?: Fair }
export interface NumField extends Rule {
  type: "num"; def: number; min: number; max: number; help: string;
  /** Something you measure and don't count, so the console offers 1.5 as well. Only needed when all its numbers happen to be whole. */ fine?: boolean;
  /** The console offers only multiples of this. Without it, `steps.ts` chooses a few values that are far enough apart to notice. */ step?: number;
}
export interface BoolField extends Rule { type: "bool"; def: boolean; help: string }
export interface TextField extends Rule { type: "text"; def: string; help: string; long?: boolean }
export interface ColorField extends Rule { type: "color"; def: string; help: string }
export interface PickField<O extends string = string> extends Rule { type: "pick"; def: O; options: readonly O[]; help: string }
export interface RefField extends Rule { type: "ref"; def: string; group: string; optional?: boolean; help: string }
export type Field = NumField | BoolField | TextField | ColorField | PickField | RefField;

export const num = (def: number, min: number, max: number, help = ""): NumField => ({ type: "num", def, min, max, help });
/** The same for something you measure, such as a speed or how many times as much, when its numbers are whole. */
export const fine = (def: number, min: number, max: number, help = ""): NumField => ({ ...num(def, min, max, help), fine: true });
/** The console offers only multiples of this. */
export const every = (step: number, f: NumField): NumField => ({ ...f, step });
export const bool = (def: boolean, help = ""): BoolField => ({ type: "bool", def, help });
export const text = (def: string, help = "", long = false): TextField => ({ type: "text", def, help, long });
export const color = (def: string, help = ""): ColorField => ({ type: "color", def, help });
export const pick = <const O extends string>(def: NoInfer<O>, options: readonly O[], help = ""): PickField<O> => ({ type: "pick", def, options, help });
export const ref = (def: string, group: string, help = "", optional = false): RefField => ({ type: "ref", def, group, optional, help });
/** Gives a setting its own rule for what still counts for the leaderboards. */
export const fair = <F extends Field>(rule: Fair, f: F): F => ({ ...f, fair: rule });
/** This setting makes nothing easier, or the same for everybody. */
export const anyway: Fair = () => true;
/** More only makes it less a matter of luck. */
export const halfOrMore: Fair = (value, normal) => value >= normal / 2;
/** The same, where 0 is no limit at all. */
export const noneOrHalf: Fair = (value, normal) => value === 0 || value >= normal / 2;
/** For a time after which a round ends, where 0 is no limit. */
export const longEnough: Fair = (value) => value === 0 || value >= 60;

export type ValueOf<F> = F extends NumField ? number : F extends BoolField ? boolean : F extends PickField<infer O> ? O : string;
/** The values that belong to a group of fields. */
export type EntryOf<S> = { -readonly [K in keyof S]: ValueOf<S[K]> };
