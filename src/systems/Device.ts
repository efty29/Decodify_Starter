import type Phaser from 'phaser';

/**
 * Decodify phone support helpers.
 *
 * Touch devices get on-screen controls, a fullscreen button, and (when the
 * browser allows it) a landscape orientation lock. Everything is wrapped so an
 * unsupported browser (for example iPhone Safari, which has no element
 * fullscreen) simply skips the feature instead of throwing.
 */
export function isTouchDevice(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window)
    );
  } catch {
    return false;
  }
}

/** Enter fullscreen + try to lock landscape. Call from a pointerup handler. */
export function enterFullscreen(scene: Phaser.Scene): void {
  try {
    const scale = scene.scale;
    if (scale.fullscreen.available && !scale.isFullscreen) scale.startFullscreen();
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (o: string) => Promise<void>;
    };
    void orientation?.lock?.('landscape').catch(() => undefined);
  } catch {
    // Fullscreen is a nicety; never break the game over it.
  }
}

export function toggleFullscreen(scene: Phaser.Scene): void {
  try {
    if (scene.scale.isFullscreen) scene.scale.stopFullscreen();
    else enterFullscreen(scene);
  } catch {
    // ignore
  }
}
