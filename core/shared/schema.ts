import { schema, t, type SchemaType } from "@colyseus/schema";

/** Live state of one weapon slot. */
export const Slot = schema({
  weapon: t.string().default(""),
  ammo: t.uint8().default(0),
  reload: t.float32().default(0),
  cd: t.float32().default(0),
}, "Slot");
export type Slot = SchemaType<typeof Slot>;
