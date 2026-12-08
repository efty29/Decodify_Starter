/**
 * Decodify AI features (optional bonus track).
 *
 *  A. SYS-ORACLE dialogue: an NPC whose lines react to the run (deaths, cause
 *     of death, time, shards). AI-written when a gateway answers, otherwise
 *     deterministic offline lines built from the same stats.
 *  C. Adaptive hints: after repeated deaths in one level, a one-sentence tip
 *     aimed at what is actually killing the player.
 *
 * Safety rules (docs/AI.md):
 *  - every call has its own short timeout on top of the client's 25 s one;
 *  - every call resolves to *something* (AI text or offline text), never throws;
 *  - nothing here is awaited inside the game loop;
 *  - the endpoint/key come from `.env.local` through src/ai/client.ts.
 */
import { ask, askLines } from '@/ai/client';
import { bus } from '@/core/EventBus';
import type { DeathCause } from '@/types';

/** Gameplay must never wait longer than this for the model. */
export const AI_TIMEOUT_MS = 7000;

export type AiSource = 'ai' | 'offline';

export interface OracleContext {
  levelName: string;
  lore?: string;
  deaths: number;
  causes: Record<DeathCause, number>;
  timeMs: number;
  shards: number;
  shardsTotal: number;
  tips?: string[];
}

/** Resolve to null if the promise takes longer than `ms` (or rejects). */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/* ---------------------------------------------------------------- status */

let probe: Promise<boolean> | null = null;
let online = false;

/** Current best guess about the gateway. */
export function aiOnline(): boolean {
  return online;
}

/**
 * AI is only attempted when an endpoint is configured in `.env.local`
 * (VITE_AI_BASE_URL). Without it the game makes **no network requests at
 * all**: no failed fetches, no console noise, instant offline fallback.
 */
export function aiConfigured(): boolean {
  const base: unknown = import.meta.env?.VITE_AI_BASE_URL;
  return typeof base === 'string' && base.trim().length > 0;
}

/**
 * Ping the gateway once per session. Offline is the default answer, so a
 * judge running without `.env.local` gets an instant, silent fallback.
 */
export function probeAi(): Promise<boolean> {
  if (!probe && !aiConfigured()) {
    probe = Promise.resolve(false);
    bus.emit('ai:status', { online: false });
  }
  if (!probe) {
    probe = withTimeout(ask('Reply with the single word OK.', { temperature: 0 }), AI_TIMEOUT_MS)
      .then((reply) => {
        online = typeof reply === 'string' && reply.length > 0;
        bus.emit('ai:status', { online });
        return online;
      })
      .catch(() => false);
  }
  return probe;
}

/* --------------------------------------------------------------- helpers */

export function dominantCause(causes: Record<DeathCause, number>): DeathCause | null {
  let best: DeathCause | null = null;
  let count = 0;
  for (const key of Object.keys(causes) as DeathCause[]) {
    if (causes[key] > count) {
      best = key;
      count = causes[key];
    }
  }
  return best;
}

/** Keep model output short, plain and safe to render in a speech bubble. */
export function cleanLines(lines: string[] | null, max = 3): string[] | null {
  if (!lines) return null;
  const cleaned = lines
    .map((l) => l.replace(/^["'`*\s]+|["'`*\s]+$/g, '').replace(/\s+/g, ' '))
    .filter((l) => l.length >= 3 && l.length <= 110)
    .slice(0, max);
  return cleaned.length > 0 ? cleaned : null;
}

const CAUSE_WORDS: Record<DeathCause, string> = {
  spike: 'spikes',
  fall: 'falling into the void',
  enemy: 'enemies',
  crush: 'bit blocks',
};

/* ------------------------------------------------------ A. Oracle dialogue */

/** Deterministic offline dialogue. Pure, unit-tested. */
export function offlineOracleLines(ctx: OracleContext): string[] {
  const lines: string[] = [];
  const secs = Math.round(ctx.timeMs / 1000);

  if (ctx.deaths === 0) {
    lines.push(`Signal clean, Dex. ${ctx.levelName} has not touched you yet.`);
  } else {
    const cause = dominantCause(ctx.causes);
    lines.push(
      `${ctx.deaths} crash${ctx.deaths === 1 ? '' : 'es'} logged${cause ? `, mostly ${CAUSE_WORDS[cause]}` : ''}. Rebooting is allowed.`,
    );
  }

  if (ctx.shards < ctx.shardsTotal) {
    lines.push(
      `${ctx.shardsTotal - ctx.shards} data shard${ctx.shardsTotal - ctx.shards === 1 ? '' : 's'} still hidden here. Look off the main path.`,
    );
  } else if (ctx.shardsTotal > 0) {
    lines.push('Every shard recovered. The grid remembers you.');
  }

  lines.push(
    secs > 0
      ? `Uptime ${secs}s. Bits flip on a beat. Count it.`
      : 'Bits flip on a beat. Count it before you leap.',
  );
  if (ctx.lore) lines.push(ctx.lore);
  return lines.slice(0, 4);
}

/**
 * Ask the model for Oracle lines. Always resolves: AI lines when the gateway
 * answers in time with something sensible, otherwise the offline lines.
 */
export async function oracleLines(
  ctx: OracleContext,
): Promise<{ lines: string[]; source: AiSource }> {
  const fallback = { lines: offlineOracleLines(ctx), source: 'offline' as const };
  if (!(await probeAi())) return fallback;

  const cause = dominantCause(ctx.causes);
  const prompt = [
    'You are SYS-ORACLE, a dry, kind terminal AI inside the platformer game Decodify.',
    'The hero is Dex, a small decoder bot repairing a corrupted circuit world.',
    `Level: "${ctx.levelName}". ${ctx.lore ?? ''}`,
    `Run so far: ${ctx.deaths} deaths${cause ? ` (mostly ${CAUSE_WORDS[cause]})` : ''},`,
    `${Math.round(ctx.timeMs / 1000)} seconds, ${ctx.shards}/${ctx.shardsTotal} data shards found.`,
    'Write exactly 3 short lines (max 14 words each) reacting to this run.',
    'One line should be a practical hint. No numbering, no quotes, no emojis.',
  ].join('\n');

  const lines = cleanLines(
    await withTimeout(askLines(prompt, { temperature: 0.8 }), AI_TIMEOUT_MS),
  );
  return lines ? { lines, source: 'ai' } : fallback;
}

/* -------------------------------------------------------- C. Adaptive hints */

const OFFLINE_TIPS: Record<DeathCause, string[]> = {
  spike: [
    'Spikes only hurt on their lower half. Tap jump for a short hop over them.',
    'Release jump early for a lower arc and you will clear spikes without hitting ceilings.',
  ],
  fall: [
    'Gap too wide? Jump first, then Overclock dash (SHIFT/X) at the top of the arc.',
    'Gold glow means your dash is banked. Orbs refill it in mid-air.',
  ],
  enemy: [
    'Land on enemies from above to stomp them. Glitch Bugs also die to a dash.',
    'Packet Hoppers crouch before they leap. Wait for the hop, then stomp.',
  ],
  crush: ['Bit blocks blink before they vanish. Jump on the blink.'],
};

/** Deterministic offline hint. Pure, unit-tested. */
export function offlineHint(ctx: OracleContext): string {
  const cause = dominantCause(ctx.causes) ?? 'fall';
  const levelTips = ctx.tips ?? [];
  if (levelTips.length > 0) {
    return levelTips[(ctx.deaths - 1 + levelTips.length) % levelTips.length];
  }
  const pool = OFFLINE_TIPS[cause];
  return pool[ctx.deaths % pool.length];
}

/** One adaptive hint. Always resolves. */
export async function adaptiveHint(
  ctx: OracleContext,
): Promise<{ text: string; source: AiSource }> {
  const fallback = { text: offlineHint(ctx), source: 'offline' as const };
  if (!(await probeAi())) return fallback;

  const cause = dominantCause(ctx.causes) ?? 'fall';
  const prompt = [
    'You are SYS-ORACLE in the 2D platformer Decodify.',
    `The player has died ${ctx.deaths} times in "${ctx.levelName}", mostly from ${CAUSE_WORDS[cause]}.`,
    'Controls: arrows/WASD move, Space jump (hold for higher), Shift or X = horizontal air dash (one per jump, refilled by gold orbs).',
    'Mechanics: bit blocks flip solid/empty on a beat and blink before vanishing; firewall gates need a cipher key; save nodes are checkpoints.',
    ctx.tips?.length ? `Designer notes for this level: ${ctx.tips.join(' | ')}` : '',
    'Give ONE encouraging, concrete tip in at most 22 words. No quotes.',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = cleanLines(
    await withTimeout(askLines(prompt, { temperature: 0.6 }), AI_TIMEOUT_MS),
    1,
  );
  return lines ? { text: lines[0], source: 'ai' } : fallback;
}
