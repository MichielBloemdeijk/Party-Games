import { LIBRARY } from "./library.ts";
import { createStore } from "./make.ts";
import { SINGLES, SPEC, type Content } from "./spec.ts";

export type { ContentOp, Value } from "./make.ts";
export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { fieldsOf, defaultContent, applyOp, diffContent, loadContent } = store;
