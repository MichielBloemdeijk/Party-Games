import type { InstancedBufferAttribute } from "three";

/** These batches are packed from zero on every frame, even when the previous frame went undrawn. */
export function uploadActive(attribute: InstancedBufferAttribute, count: number): void {
  if (!count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
