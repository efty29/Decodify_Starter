/**
 * Decodify AI feature B: schema-validated procedural "Glitch Sectors".
 *
 * The model never writes raw tiles. It only picks a *plan*: a name, three lore
 * lines and an ordered list of hand-made, known-good chunk ids. We then:
 *
 *   1. guard the JSON shape (`isSectorPlan`),
 *   2. sanitise it (unknown ids dropped, length clamped),
 *   3. assemble the level from the chunk library (`buildSector`),
 *   4. run the same `validateLevel()` the CLI uses,
 *   5. and only then `registerLevel()`.
 *
 * Offline (or on any failure) the same pipeline runs on a seeded random plan,
 * so the feature works identically without a gateway. Everything except the
 * single AI call is pure and unit-tested (tests/unit/sector.test.ts).
 */
import { askJson } from '@/ai/client';
import { AI_TIMEOUT_MS, probeAi, withTimeout, type AiSource } from '@/ai/oracle';
import { validateLevel } from '@/utils/validateLevel';
import { seededRandom } from '@/utils/math';
import type { LevelDef, SpawnSpec } from '@/types';

/** Total map height in rows. Chunks describe the bottom 8 rows (6..13). */
const HEIGHT = 14;
const CHUNK_TOP = 6;

interface Chunk {
  /** 8 equal-length rows: absolute rows 6..13. Row 12-13 is the floor. */
  rows: string[];
  /** Objects with x relative to the chunk, y absolute. */
  objects: SpawnSpec[];
}

const F = '#'; // keep the strings readable

/** Hand-built, playtested pieces. Every one starts and ends on solid floor. */
export const CHUNKS: Record<string, Chunk> = {
  flat: {
    rows: [
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      F.repeat(10),
      F.repeat(10),
    ],
    objects: [3, 4, 5, 6].map((x) => ({ type: 'coin', x, y: 10 })),
  },
  gap: {
    rows: [
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '###....###',
      '###....###',
    ],
    objects: [
      { type: 'coin', x: 4, y: 8 },
      { type: 'coin', x: 5, y: 8 },
    ],
  },
  spikes: {
    rows: [
      '...........',
      '...........',
      '...........',
      '...====....',
      '...........',
      '....^^^....',
      '###########',
      '###########',
    ],
    objects: [
      { type: 'coin', x: 4, y: 8 },
      { type: 'coin', x: 5, y: 8 },
      { type: 'coin', x: 6, y: 8 },
      { type: 'shard', x: 5, y: 6 },
    ],
  },
  bitbridge: {
    rows: [
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '##........####',
      '##........####',
    ],
    objects: [
      { type: 'block.bit', x: 2, y: 11, w: 4, phase: 1, period: 2400 },
      { type: 'block.bit', x: 6, y: 11, w: 4, phase: 0, period: 2400 },
      { type: 'coin', x: 3, y: 9 },
      { type: 'coin', x: 7, y: 9 },
    ],
  },
  climb: {
    rows: [
      '............',
      '.....===....',
      '............',
      '...===..===.',
      '............',
      '.===......==',
      '############',
      '############',
    ],
    objects: [
      { type: 'shard', x: 6, y: 5 },
      { type: 'coin', x: 4, y: 8 },
      { type: 'coin', x: 9, y: 8 },
    ],
  },
  bugair: {
    rows: [
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
      '...........',
      '###.....###',
      '###.....###',
    ],
    objects: [
      { type: 'enemy.bug', x: 5, y: 9, rangeX: 1.5, rangeY: 1 },
      { type: 'coin', x: 5, y: 7 },
    ],
  },
  hopper: {
    rows: [
      '............',
      '............',
      '............',
      '............',
      '............',
      '............',
      F.repeat(12),
      F.repeat(12),
    ],
    objects: [
      { type: 'enemy.hopper', x: 7, y: 11 },
      { type: 'coin', x: 3, y: 10 },
      { type: 'coin', x: 10, y: 10 },
    ],
  },
  spring: {
    rows: [
      '.......##...',
      '.......##...',
      '.......##...',
      '.......##...',
      '.......##...',
      '...S...##...',
      F.repeat(12),
      F.repeat(12),
    ],
    objects: [
      { type: 'shard', x: 7, y: 4 },
      { type: 'coin', x: 10, y: 10 },
    ],
  },
  gatekey: {
    rows: [
      '.............',
      '.............',
      '.............',
      '.===.........',
      '.............',
      '.............',
      F.repeat(13),
      F.repeat(13),
    ],
    objects: [
      { type: 'key.cipher', x: 2, y: 8 },
      { type: 'gate.firewall', x: 10, y: 11, h: 12 },
    ],
  },
  orbgap: {
    rows: [
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '..............',
      '##.........###',
      '##.........###',
    ],
    objects: [
      { type: 'orb.overclock', x: 6, y: 8 },
      { type: 'coin', x: 4, y: 9 },
      { type: 'coin', x: 8, y: 9 },
    ],
  },
  walkers: {
    rows: [
      '............',
      '............',
      '............',
      '............',
      '....====....',
      '............',
      F.repeat(12),
      F.repeat(12),
    ],
    objects: [
      { type: 'enemy.walker', x: 5, y: 11 },
      { type: 'enemy.walker', x: 9, y: 11 },
      { type: 'coin', x: 5, y: 9 },
      { type: 'coin', x: 6, y: 9 },
    ],
  },
};

export const CHUNK_IDS = Object.keys(CHUNKS);

export interface SectorPlan {
  name: string;
  lore: string[];
  chunks: string[];
}

/** Type guard for model output. Shape only; content is sanitised later. */
export function isSectorPlan(value: unknown): value is SectorPlan {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.name === 'string' &&
    Array.isArray(v.lore) &&
    v.lore.every((l) => typeof l === 'string') &&
    Array.isArray(v.chunks) &&
    v.chunks.every((c) => typeof c === 'string')
  );
}

/** Drop unknown ids, clamp sizes, strip odd characters. Never throws. */
export function sanitizePlan(plan: SectorPlan, seed: number): SectorPlan {
  const chunks = plan.chunks
    .map((c) => c.trim().toLowerCase())
    .filter((c) => c in CHUNKS)
    .slice(0, 8);
  const fallback = randomPlan(seed);
  const name = plan.name
    .replace(/[^\w\s'-]/g, '')
    .trim()
    .slice(0, 26);
  const lore = plan.lore
    .map((l) => l.replace(/\s+/g, ' ').trim().slice(0, 100))
    .filter((l) => l.length > 2)
    .slice(0, 3);
  return {
    name: name.length >= 3 ? name : fallback.name,
    lore: lore.length > 0 ? lore : fallback.lore,
    chunks: chunks.length >= 4 ? chunks : fallback.chunks,
  };
}

const NAME_A = ['Null', 'Stack', 'Kernel', 'Cache', 'Phantom', 'Overflow', 'Static', 'Hex'];
const NAME_B = ['Corridor', 'Sector', 'Spillway', 'Maze', 'Relay', 'Vault', 'Garden', 'Drift'];
const LORE = [
  'This sector rewrote itself while you were away.',
  'Bits here flip on a beat. Learn it, then leap.',
  'Something keeps patching the floor with holes.',
  'Packets hop when they hear footsteps.',
  'The firewall still remembers its old keys.',
  'Uplink at the far end. Probably.',
];

/** Deterministic plan from a seed (the offline generator). */
export function randomPlan(seed: number): SectorPlan {
  const rand = seededRandom(seed * 7919 + 17);
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length) % arr.length];
  const count = 5 + Math.floor(rand() * 3);
  const chunks: string[] = [];
  for (let i = 0; i < count; i++) {
    let id = pick(CHUNK_IDS);
    if (id === chunks[chunks.length - 1]) id = pick(CHUNK_IDS);
    chunks.push(id);
  }
  const lore = [pick(LORE), pick(LORE), pick(LORE)].filter((l, i, a) => a.indexOf(l) === i);
  return { name: `${pick(NAME_A)} ${pick(NAME_B)}`, lore, chunks };
}

/** Assemble a playable LevelDef from a plan. Pure. */
export function buildSector(plan: SectorPlan, seed: number): LevelDef {
  const rows: string[] = Array.from({ length: HEIGHT }, () => '');
  const objects: SpawnSpec[] = [];

  const append = (chunk: Chunk) => {
    const offset = rows[0].length;
    const width = chunk.rows[0].length;
    for (let y = 0; y < HEIGHT; y++) {
      const local = y - CHUNK_TOP;
      rows[y] += local >= 0 ? chunk.rows[local] : '.'.repeat(width);
    }
    for (const o of chunk.objects) objects.push({ ...o, x: o.x + offset });
  };

  // Start pad with the Oracle, then the plan, then an exit pad.
  const startPad: Chunk = {
    rows: [
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      F.repeat(8),
      F.repeat(8),
    ],
    objects: [{ type: 'npc.oracle', x: 5, y: 11, name: 'SYS-ORACLE', lines: plan.lore }],
  };
  const endPad: Chunk = {
    rows: [
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      F.repeat(9),
      F.repeat(9),
    ],
    objects: [{ type: 'goal', x: 6, y: 11 }],
  };

  append(startPad);
  plan.chunks.forEach((id) => append(CHUNKS[id] ?? CHUNKS.flat));
  append(endPad);

  // A wall on the left so the player cannot walk off the start.
  for (let y = 0; y < HEIGHT; y++) rows[y] = '#' + rows[y].slice(1);

  return {
    id: `sector-${seed}`,
    world: 9,
    name: `Glitch Sector: ${plan.name}`,
    theme: seed % 2 === 0 ? 'grid' : 'core',
    playerStart: { x: 2, y: 11 },
    legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' },
    map: rows,
    objects,
    hint: 'A generated Glitch Sector. Every layout is validated before you enter.',
    lore: plan.lore[0],
    parTime: 15 + plan.chunks.length * 6,
    tips: [
      'Wide gap? Jump, then dash at the top of the arc.',
      'Bit bridges alternate. Jump onto the next one as the current one blinks.',
    ],
  };
}

export interface SectorResult {
  level: LevelDef;
  source: AiSource;
}

/**
 * Produce a validated sector. Tries the AI plan first (bounded by
 * AI_TIMEOUT_MS), then falls back to the seeded plan. Always resolves.
 */
export async function generateSector(seed: number): Promise<SectorResult> {
  const offline = (): SectorResult => ({
    level: buildSector(randomPlan(seed), seed),
    source: 'offline',
  });

  if (await probeAi()) {
    const prompt = [
      'Design a level for the platformer Decodify by choosing building blocks.',
      `Allowed chunk ids: ${CHUNK_IDS.join(', ')}.`,
      'Return JSON: {"name": string (2-3 words, a glitchy place name), "lore": [3 short strings, max 12 words each, spoken by a terminal AI], "chunks": [5 to 8 chunk ids, easy first, harder later]}',
    ].join('\n');
    const plan = await withTimeout(
      askJson(prompt, isSectorPlan, { temperature: 0.9 }),
      AI_TIMEOUT_MS,
    );
    if (plan) {
      const level = buildSector(sanitizePlan(plan, seed), seed);
      if (validateLevel(level).errors.length === 0) return { level, source: 'ai' };
    }
  }

  const result = offline();
  // The offline builder is unit-tested to validate, but check anyway.
  if (validateLevel(result.level).errors.length > 0) {
    return {
      level: buildSector({ ...randomPlan(seed), chunks: ['flat', 'gap', 'flat', 'spikes'] }, seed),
      source: 'offline',
    };
  }
  return result;
}
