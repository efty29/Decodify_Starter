import { registerEntity, type EntityFactory } from '@/core/Registry';
import { BitBlock } from '@/entities/grid/BitBlock';
import { FirewallGate } from '@/entities/grid/FirewallGate';
import { GlitchBug } from '@/entities/grid/GlitchBug';
import { Oracle } from '@/entities/grid/Oracle';
import { PacketHopper } from '@/entities/grid/PacketHopper';
import { Pickup, SaveNode } from '@/entities/grid/Pickups';
import { gameState } from '@/systems/GameState';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

/*
 * ===== DECODIFY: "The Glitch Grid" content =====
 * Every type below is original to this entry. See README.md for the list.
 */

const spawnId = (prefix: string, spec: { x: number; y: number }) => `${prefix}@${spec.x},${spec.y}`;

/** Bit-Flip Block: `{ "type": "block.bit", "w": 3, "phase": 1, "period": 2400 }` */
registerEntity('block.bit', (scene, spec) => {
  return new BitBlock(scene, spec.x, spec.y, {
    w: Math.max(1, Math.round(Number(spec.w ?? 1))),
    phase: Number(spec.phase ?? 1) === 0 ? 0 : 1,
    period: Math.max(600, Number(spec.period ?? 2400)),
  });
});

/** Firewall Gate: `{ "type": "gate.firewall", "h": 3 }` (needs a Cipher Key). */
registerEntity('gate.firewall', (scene, spec) => {
  const id = spawnId('gate', spec);
  const gate = new FirewallGate(scene, spec.x, spec.y, Math.max(1, Number(spec.h ?? 3)), id);
  if (gameState.checkpoint?.openedGates.includes(id)) gate.unlock(true);
  return gate;
});

/** Pickups that must not respawn after a save node: keys and shards. */
const oneOff = (kind: 'key' | 'shard', prefix: string): EntityFactory => {
  return (scene, spec) => {
    const id = spawnId(prefix, spec);
    const pickup = new Pickup(scene, spec.x, spec.y, kind, id);
    if (gameState.taken.has(id)) pickup.destroy();
    return pickup;
  };
};
registerEntity('key.cipher', oneOff('key', 'key'));
registerEntity('shard', oneOff('shard', 'shard'));

/** Overclock Orb: refills the dash in mid-air, respawns after ~2 s. */
registerEntity('orb.overclock', (scene, spec) => {
  return new Pickup(scene, spec.x, spec.y, 'orb', spawnId('orb', spec));
});

/** Save Node checkpoint. */
registerEntity('checkpoint', (scene, spec) => {
  const lit =
    !!gameState.checkpoint &&
    Math.abs(gameState.checkpoint.x - spec.x) < 1 &&
    gameState.checkpoint.levelId === scene.levelDef.id;
  return new SaveNode(scene, spec.x, spec.y, lit);
});

/** Glitch Bug: flying, dashable. `rangeX`, `rangeY` in tiles, `speed` multiplier. */
registerEntity('enemy.bug', (scene, spec) => {
  return new GlitchBug(
    scene,
    spec.x,
    spec.y,
    Number(spec.rangeX ?? 3),
    Number(spec.rangeY ?? 1),
    Number(spec.speed ?? 1),
  );
});

/** Packet Hopper: leaps at the player. */
registerEntity('enemy.hopper', (scene, spec) => new PacketHopper(scene, spec.x, spec.y));

/** SYS-ORACLE: AI-voiced guide with offline lines from JSON. */
registerEntity('npc.oracle', (scene, spec) => {
  return new Oracle(
    scene,
    spec.x,
    spec.y,
    String(spec.name ?? 'SYS-ORACLE'),
    Array.isArray(spec.lines) ? spec.lines.map(String) : [],
  );
});

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
