import { ART } from '@/content/art';
import { Npc } from '@/entities/Npc';
import type { GameScene } from '@/scenes/GameScene';

/**
 * SYS-ORACLE (`npc.oracle`): a floating terminal NPC. Its lines in level JSON
 * are the offline fallback; GameScene asks the AI gateway (if any) for fresh
 * lines that react to the run, then calls `setLines()`. See src/ai/oracle.ts.
 */
export class Oracle extends Npc {
  constructor(scene: GameScene, x: number, y: number, name: string, lines: string[]) {
    super(scene, x, y, { name, lines, texture: ART.oracle });
    scene.tweens.add({
      targets: this,
      y: y - 4,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}
