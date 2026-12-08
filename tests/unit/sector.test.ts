import { describe, expect, it } from 'vitest';
import {
  buildSector,
  CHUNKS,
  CHUNK_IDS,
  isSectorPlan,
  randomPlan,
  sanitizePlan,
} from '@/ai/sector';
import { validateLevel } from '@/utils/validateLevel';

describe('Glitch Sector generator (AI feature B)', () => {
  it('every chunk is 8 rows of equal width with a floor at both ends', () => {
    for (const id of CHUNK_IDS) {
      const { rows } = CHUNKS[id];
      expect(rows, id).toHaveLength(8);
      const width = rows[0].length;
      expect(
        rows.every((r) => r.length === width),
        id,
      ).toBe(true);
      expect(rows[6][0], id).toBe('#');
      expect(rows[6][width - 1], id).toBe('#');
    }
  });

  it('the offline generator always yields a valid level (200 seeds)', () => {
    for (let seed = 0; seed < 200; seed++) {
      const level = buildSector(randomPlan(seed), seed);
      const { errors } = validateLevel(level, `seed ${seed}`);
      expect(errors).toEqual([]);
      expect(level.objects?.filter((o) => o.type === 'goal')).toHaveLength(1);
    }
  });

  it('is deterministic per seed', () => {
    expect(randomPlan(42)).toEqual(randomPlan(42));
  });

  it('rejects malformed model JSON', () => {
    expect(isSectorPlan(null)).toBe(false);
    expect(isSectorPlan({ name: 'x', lore: 'nope', chunks: [] })).toBe(false);
    expect(isSectorPlan({ name: 'x', lore: ['a'], chunks: ['flat', 3] })).toBe(false);
    expect(isSectorPlan({ name: 'Null Vault', lore: ['a'], chunks: ['flat'] })).toBe(true);
  });

  it('sanitises a hostile or sloppy plan into a valid level', () => {
    const plan = sanitizePlan(
      {
        name: '<script>alert(1)</script> Very Long Name That Goes On And On',
        lore: ['   ', 'Hello   world'],
        chunks: ['FLAT', 'lava-pit', 'gap', 'gatekey', 'spikes', 'bitbridge', '../../etc'],
      },
      7,
    );
    expect(plan.chunks).toEqual(['flat', 'gap', 'gatekey', 'spikes', 'bitbridge']);
    expect(plan.name).not.toMatch(/[<>]/);
    expect(plan.name.length).toBeLessThanOrEqual(26);
    expect(plan.lore).toEqual(['Hello world']);
    expect(validateLevel(buildSector(plan, 7)).errors).toEqual([]);
  });

  it('falls back to the seeded plan when the model returns too few chunks', () => {
    const plan = sanitizePlan({ name: 'Ok Name', lore: ['x y z'], chunks: ['flat'] }, 3);
    expect(plan.chunks).toEqual(randomPlan(3).chunks);
  });
});
