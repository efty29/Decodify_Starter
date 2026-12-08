import { describe, expect, it } from 'vitest';
import {
  cleanLines,
  dominantCause,
  offlineHint,
  offlineOracleLines,
  withTimeout,
  type OracleContext,
} from '@/ai/oracle';
import { formatTime, rankFor } from '@/systems/GameState';
import { SaveManager, type StorageLike } from '@/systems/SaveManager';
import { bitIsOn, msUntilFlip } from '@/utils/bits';
import { validateLevel } from '@/utils/validateLevel';
import { WORLDS } from '@/levels/worlds';
import type { LevelDef } from '@/types';

const ctx = (over: Partial<OracleContext> = {}): OracleContext => ({
  levelName: 'Bit Flip Bridge',
  deaths: 0,
  causes: { spike: 0, fall: 0, enemy: 0, crush: 0 },
  timeMs: 12_000,
  shards: 1,
  shardsTotal: 3,
  ...over,
});

describe('bit-flip clock', () => {
  it('alternates phases every half period', () => {
    expect(bitIsOn(0, 2400, 1)).toBe(true);
    expect(bitIsOn(0, 2400, 0)).toBe(false);
    expect(bitIsOn(1300, 2400, 1)).toBe(false);
    expect(bitIsOn(1300, 2400, 0)).toBe(true);
  });

  it('opposite phases are never solid at the same time', () => {
    for (let t = 0; t < 10_000; t += 37) {
      expect(bitIsOn(t, 2200, 1)).not.toBe(bitIsOn(t, 2200, 0));
    }
  });

  it('reports time to the next flip', () => {
    expect(msUntilFlip(1000, 2400)).toBe(200);
    expect(msUntilFlip(1200, 2400)).toBe(1200);
  });
});

describe('rank and time formatting', () => {
  it('gives S for a fast, deathless, full-shard clear', () => {
    expect(rankFor({ timeMs: 50_000, parTime: 60, deaths: 0, shards: 3, shardsTotal: 3 })).toBe(
      'S',
    );
  });

  it('degrades with deaths, time and missing shards', () => {
    expect(rankFor({ timeMs: 80_000, parTime: 60, deaths: 2, shards: 1, shardsTotal: 3 })).toBe(
      'B',
    );
    expect(rankFor({ timeMs: 200_000, parTime: 60, deaths: 9, shards: 0, shardsTotal: 3 })).toBe(
      'C',
    );
  });

  it('formats mm:ss.t', () => {
    expect(formatTime(0)).toBe('0:00.0');
    expect(formatTime(65_432)).toBe('1:05.4');
  });
});

describe('SYS-ORACLE offline fallbacks (judges run without a gateway)', () => {
  it('always produces dialogue', () => {
    const lines = offlineOracleLines(ctx());
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.length > 0)).toBe(true);
  });

  it('reacts to the death log', () => {
    const lines = offlineOracleLines(
      ctx({ deaths: 4, causes: { spike: 1, fall: 3, enemy: 0, crush: 0 } }),
    );
    expect(lines[0]).toContain('4 crashes');
    expect(lines[0]).toContain('void');
  });

  it('picks the dominant death cause', () => {
    expect(dominantCause({ spike: 0, fall: 0, enemy: 0, crush: 0 })).toBeNull();
    expect(dominantCause({ spike: 2, fall: 1, enemy: 5, crush: 0 })).toBe('enemy');
  });

  it('uses the level designer tips first, then cause-based tips', () => {
    expect(offlineHint(ctx({ deaths: 1, tips: ['A', 'B'] }))).toBe('A');
    expect(offlineHint(ctx({ deaths: 2, tips: ['A', 'B'] }))).toBe('B');
    const hint = offlineHint(ctx({ deaths: 3, causes: { spike: 0, fall: 3, enemy: 0, crush: 0 } }));
    expect(hint.toLowerCase()).toMatch(/dash|orb/);
  });

  it('cleans model output and rejects junk', () => {
    expect(cleanLines(null)).toBeNull();
    expect(cleanLines(['""', '  "Jump on the blink."  ', 'x'.repeat(300)])).toEqual([
      'Jump on the blink.',
    ]);
  });

  it('times out instead of hanging', async () => {
    const never = new Promise<string>(() => undefined);
    await expect(withTimeout(never, 20)).resolves.toBeNull();
    await expect(withTimeout(Promise.resolve('ok'), 20)).resolves.toBe('ok');
    await expect(withTimeout(Promise.reject(new Error('x')), 20)).resolves.toBeNull();
  });
});

describe('save bests', () => {
  const memory = (): StorageLike => {
    const m = new Map<string, string>();
    return {
      getItem: (k) => m.get(k) ?? null,
      setItem: (k, v) => void m.set(k, v),
      removeItem: (k) => void m.delete(k),
    };
  };

  it('keeps the fastest time and most shards', () => {
    const save = new SaveManager(memory());
    save.recordBest('2-1', { coins: 3, score: 100, timeMs: 60_000, shards: 1 });
    save.recordBest('2-1', { coins: 1, score: 50, timeMs: 45_000, shards: 0 });
    expect(save.bestFor('2-1')).toEqual({ coins: 3, score: 100, timeMs: 45_000, shards: 1 });
  });
});

describe('Glitch Grid levels', () => {
  const grid = WORLDS.find((w) => w.id === 2)?.levels ?? [];

  it('ships three original levels', () => {
    expect(grid.map((l) => l.id)).toEqual(['2-1', '2-2', '2-3']);
  });

  it.each(grid.map((l) => [l.id, l] as [string, LevelDef]))(
    '%s is valid and complete',
    (_id, level) => {
      expect(validateLevel(level).errors).toEqual([]);
      const objects = level.objects ?? [];
      expect(objects.filter((o) => o.type === 'shard')).toHaveLength(3);
      expect(objects.some((o) => o.type === 'npc.oracle')).toBe(true);
      expect(level.parTime).toBeGreaterThan(0);
      expect(level.tips?.length).toBeGreaterThan(0);
    },
  );

  it.each(grid.map((l) => [l.id, l] as [string, LevelDef]))(
    '%s never asks for more keys than it provides (no softlock)',
    (_id, level) => {
      const objects = level.objects ?? [];
      const gates = objects.filter((o) => o.type === 'gate.firewall').sort((a, b) => a.x - b.x);
      const keys = objects.filter((o) => o.type === 'key.cipher');
      gates.forEach((gate, i) => {
        const keysBefore = keys.filter((k) => k.x < gate.x).length;
        expect(keysBefore).toBeGreaterThanOrEqual(i + 1);
      });
    },
  );
});
