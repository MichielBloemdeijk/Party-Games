/** Keep the most recent field paint in drawing order so a lost GPU texture can be rebuilt.
 * Copy the shader inputs, including the random shape and rotation. No pixels come back from the GPU. */
export class Stamps {
  private readonly attributes;
  private written = 0;
  constructor(private readonly capacity: number, private readonly batch: number, ...arrays: Float32Array[]) {
    this.attributes = arrays.map(values => {
      const size = values.length / batch;
      return { values, size, saved: new Float32Array(capacity * size) };
    });
  }

  clear(): void { this.written = 0; }

  keep(index: number): void {
    const next = this.written++ % this.capacity;
    for (const { values, size, saved } of this.attributes)
      for (let i = 0; i < size; i++) saved[next * size + i] = values[index * size + i];
  }

  /** Reuse the normal drawing buffers. Split at the end of the ring and at each full batch. */
  replay(draw: (count: number) => void): void {
    for (let start = Math.max(0, this.written - this.capacity); start < this.written;) {
      const at = start % this.capacity, n = Math.min(this.capacity - at, this.written - start, this.batch);
      for (const { values, size, saved } of this.attributes) values.set(saved.subarray(at * size, (at + n) * size));
      draw(n);
      start += n;
    }
  }
}
