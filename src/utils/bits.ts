/**
 * Bit-Flip Block clock, kept Phaser-free so it is unit-tested.
 *
 * A block with `phase: 1` is solid during the first half of each period,
 * `phase: 0` during the second half. All blocks share the scene clock, so
 * opposite phases always alternate perfectly.
 */
export function bitIsOn(time: number, period: number, phase: 0 | 1): boolean {
  const half = Math.floor(time / (period / 2)) % 2; // 0 = first half
  return phase === 1 ? half === 0 : half === 1;
}

/** Milliseconds until the current half-cycle ends. */
export function msUntilFlip(time: number, period: number): number {
  return period / 2 - (time % (period / 2));
}
