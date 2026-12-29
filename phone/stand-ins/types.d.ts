declare module "phone:games" {
  /** Every game that can run on a phone, loaded when somebody opens it. */
  export const LOAD: Record<string, () => Promise<{ def: unknown; achievements?: import("../../core/shared/achievements.ts").Achievements; stats?: import("../../core/shared/stats.ts").GameStats }>>;
}
declare module "buffer/" { export { Buffer } from "node:buffer"; }
declare module "process/browser" { const process: NodeJS.Process; export default process; }
