import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';

/**
 * Decodify art pack: every texture for "The Glitch Grid" world, generated at
 * runtime with the canvas API (no downloaded assets, no licence questions).
 *
 * Palette: deep net-blue, cyan data (#2de2e6), gold keys (#ffd166),
 * magenta corruption (#ff4fa3), firewall red (#ff3b5c).
 */
export const ART = {
  circuitTop: 'tile-circuit-top',
  circuit: 'tile-circuit',
  circuitOneway: 'tile-circuit-oneway',
  coreTop: 'tile-core-top',
  core: 'tile-core',
  bitOn: 'bit-on',
  bitOff: 'bit-off',
  firewall: 'firewall',
  key: 'cipher-key',
  shard: 'data-shard',
  nodeOff: 'save-node-off',
  nodeOn: 'save-node-on',
  bug: 'glitch-bug',
  hopper: 'packet-hopper',
  oracle: 'oracle',
  orb: 'overclock-orb',
  uplink: 'uplink',
  spark: 'spark',
} as const;

type Ctx = CanvasRenderingContext2D;

function canvas(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  tex.refresh();
}

function strip(scene: Phaser.Scene, key: string, count: number, w: number, h: number): void {
  const tex = scene.textures.get(key);
  if (tex.frameTotal > 1) return;
  for (let i = 0; i < count; i++) tex.add(i, 0, i * w, 0, w, h);
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function dot(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function circuitFill(ctx: Ctx, base: string, trace: string, seed: number): void {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 32, 32);
  const rand = seededRandom(seed);
  ctx.strokeStyle = trace;
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const y = 6 + Math.floor(rand() * 22) + 0.5;
    const x = Math.floor(rand() * 16);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10, y);
    ctx.lineTo(x + 14, y - 4);
    ctx.lineTo(32, y - 4);
    ctx.stroke();
    ctx.fillStyle = trace;
    ctx.fillRect(x - 1, y - 1.5, 3, 3);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function circuitTop(ctx: Ctx, base: string, trace: string, glow: string, seed: number): void {
  circuitFill(ctx, base, trace, seed);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(0, 0, 32, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 3, 32, 2);
  ctx.fillStyle = glow;
  for (let x = 4; x < 32; x += 9) ctx.fillRect(x, 5, 2, 2);
}

function circuitOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#1b2b55';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#2de2e6';
  ctx.fillRect(0, 6, 32, 2);
  ctx.fillStyle = 'rgba(45,226,230,0.35)';
  for (let x = 2; x < 32; x += 6) ctx.fillRect(x, 10, 3, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(0, 13, 32, 1);
}

/* ------------------------------------------------------------ mechanics */

function bitBlock(ctx: Ctx, on: boolean): void {
  ctx.clearRect(0, 0, 32, 32);
  if (on) {
    ctx.fillStyle = '#0f3d4a';
    rr(ctx, 1, 1, 30, 30, 4);
    ctx.fill();
    ctx.strokeStyle = '#2de2e6';
    ctx.lineWidth = 2;
    rr(ctx, 2, 2, 28, 28, 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(45,226,230,0.25)';
    ctx.fillRect(4, 4, 24, 6);
    ctx.fillStyle = '#b8fbff';
    ctx.fillRect(14, 9, 4, 15);
    ctx.fillRect(11, 11, 4, 3);
    ctx.fillRect(11, 22, 10, 3);
  } else {
    ctx.strokeStyle = 'rgba(255,79,163,0.65)';
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.5;
    rr(ctx, 3, 3, 26, 26, 4);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,79,163,0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(16, 16, 5, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function firewall(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(255,59,92,0.18)';
  ctx.fillRect(4, 0, 24, 32);
  ctx.fillStyle = '#3a0f1a';
  ctx.fillRect(2, 0, 3, 32);
  ctx.fillRect(27, 0, 3, 32);
  for (let i = 0; i < 3; i++) {
    const x = 9 + i * 7;
    ctx.fillStyle = '#ff3b5c';
    ctx.fillRect(x, 0, 2, 32);
    ctx.fillStyle = 'rgba(255,200,210,0.8)';
    ctx.fillRect(x, 0, 1, 32);
  }
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(2, 14, 3, 4);
  ctx.fillRect(27, 14, 3, 4);
}

function cipherKey(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  dot(ctx, 8, 8, 5);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.save();
  ctx.translate(12, 12);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-1, -2, 13, 4);
  ctx.fillRect(6, 1, 3, 5);
  ctx.fillRect(10, 1, 2, 4);
  ctx.restore();
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(6, 5, 2, 2);
}

function shard(ctx: Ctx): void {
  ctx.clearRect(0, 0, 22, 22);
  ctx.fillStyle = 'rgba(45,226,230,0.25)';
  dot(ctx, 11, 11, 10);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(11, 1);
  ctx.lineTo(19, 11);
  ctx.lineTo(11, 21);
  ctx.lineTo(3, 11);
  ctx.closePath();
  ctx.fillStyle = '#2de2e6';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(11, 1);
  ctx.lineTo(11, 21);
  ctx.lineTo(3, 11);
  ctx.closePath();
  ctx.fillStyle = '#9ffcff';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 6, 2, 4);
}

function saveNode(ctx: Ctx, on: boolean): void {
  ctx.clearRect(0, 0, 32, 64);
  const glow = on ? '#7ef2d0' : '#4b5a78';
  ctx.fillStyle = '#1a2238';
  rr(ctx, 8, 44, 16, 20, 3);
  ctx.fill();
  ctx.fillStyle = '#2a3554';
  ctx.fillRect(14, 18, 4, 28);
  ctx.fillStyle = '#121a2c';
  rr(ctx, 4, 6, 24, 18, 4);
  ctx.fill();
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2;
  rr(ctx, 5, 7, 22, 16, 4);
  ctx.stroke();
  ctx.fillStyle = glow;
  if (on) {
    // a check mark on the screen
    ctx.fillRect(10, 14, 3, 3);
    ctx.fillRect(13, 16, 3, 3);
    ctx.fillRect(16, 13, 3, 3);
    ctx.fillRect(19, 10, 3, 3);
  } else {
    ctx.fillRect(10, 14, 12, 2);
  }
  ctx.fillRect(10, 52, 12, 2);
  ctx.fillRect(10, 57, 12, 2);
}

function bug(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, wingUp: boolean) => {
    // wings
    ctx.fillStyle = 'rgba(180,255,250,0.55)';
    ctx.beginPath();
    ctx.ellipse(ox + 10, wingUp ? 9 : 14, 7, 4, wingUp ? -0.5 : 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(ox + 22, wingUp ? 9 : 14, 7, 4, wingUp ? 0.5 : -0.3, 0, Math.PI * 2);
    ctx.fill();
    // body
    ctx.fillStyle = '#ff4fa3';
    rr(ctx, ox + 8, 12, 16, 14, 6);
    ctx.fill();
    ctx.fillStyle = '#ff8cc6';
    ctx.fillRect(ox + 10, 13, 12, 3);
    // glitch stripes
    ctx.fillStyle = '#2de2e6';
    ctx.fillRect(ox + 8, 20, 6, 2);
    ctx.fillRect(ox + 17, 22, 7, 2);
    // eye
    ctx.fillStyle = '#ffffff';
    dot(ctx, ox + 16, 18, 3.5);
    ctx.fill();
    ctx.fillStyle = '#12051a';
    dot(ctx, ox + 16.6, 18.4, 1.7);
    ctx.fill();
    // legs
    ctx.strokeStyle = '#7a1f52';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ox + 11, 26);
    ctx.lineTo(ox + 9, 30);
    ctx.moveTo(ox + 21, 26);
    ctx.lineTo(ox + 23, 30);
    ctx.stroke();
  };
  frame(0, true);
  frame(32, false);
}

function hopper(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, crouch: boolean) => {
    const h = crouch ? 16 : 22;
    const top = 30 - h;
    ctx.fillStyle = '#ffb347';
    rr(ctx, ox + 5, top, 22, h, 5);
    ctx.fill();
    // envelope / packet flap
    ctx.strokeStyle = '#7a4a10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + 6, top + 2);
    ctx.lineTo(ox + 16, top + 9);
    ctx.lineTo(ox + 26, top + 2);
    ctx.stroke();
    // angry eyes
    ctx.fillStyle = '#1b0f05';
    ctx.fillRect(ox + 10, top + 11, 4, 3);
    ctx.fillRect(ox + 18, top + 11, 4, 3);
    ctx.fillRect(ox + 9, top + 9, 5, 1);
    ctx.fillRect(ox + 18, top + 9, 5, 1);
    // feet
    ctx.fillStyle = '#7a4a10';
    ctx.fillRect(ox + 7, 29, 6, 3);
    ctx.fillRect(ox + 19, 29, 6, 3);
  };
  frame(0, false);
  frame(32, true);
}

function oracle(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(126,242,208,0.18)';
  dot(ctx, 16, 14, 14);
  ctx.fill();
  ctx.fillStyle = '#1b2440';
  rr(ctx, 5, 4, 22, 18, 6);
  ctx.fill();
  ctx.strokeStyle = '#7ef2d0';
  ctx.lineWidth = 2;
  rr(ctx, 5, 4, 22, 18, 6);
  ctx.stroke();
  // eye
  ctx.fillStyle = '#7ef2d0';
  ctx.beginPath();
  ctx.ellipse(16, 13, 7, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1220';
  dot(ctx, 16, 13, 2.5);
  ctx.fill();
  // stand + hover thrusters
  ctx.fillStyle = '#2a3554';
  ctx.fillRect(12, 22, 8, 4);
  ctx.fillStyle = 'rgba(126,242,208,0.7)';
  ctx.fillRect(11, 27, 2, 3);
  ctx.fillRect(19, 27, 2, 3);
}

function orb(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  ctx.fillStyle = 'rgba(255,209,102,0.25)';
  dot(ctx, 12, 12, 11);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  dot(ctx, 12, 12, 7);
  ctx.fill();
  ctx.fillStyle = '#7a4a10';
  // lightning bolt
  ctx.beginPath();
  ctx.moveTo(13, 6);
  ctx.lineTo(8, 13);
  ctx.lineTo(12, 13);
  ctx.lineTo(10, 18);
  ctx.lineTo(16, 10);
  ctx.lineTo(12, 10);
  ctx.closePath();
  ctx.fill();
}

function uplink(ctx: Ctx): void {
  // Replaces the starter flag: a data uplink beacon (32x96, anchored bottom).
  ctx.clearRect(0, 0, 32, 96);
  ctx.fillStyle = '#1a2238';
  rr(ctx, 6, 76, 20, 20, 3);
  ctx.fill();
  ctx.fillStyle = '#2a3554';
  ctx.fillRect(13, 20, 6, 58);
  ctx.fillStyle = '#7ef2d0';
  ctx.fillRect(15, 20, 2, 58);
  // dish
  ctx.strokeStyle = '#7ef2d0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(16, 14, 11, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  dot(ctx, 16, 9, 4);
  ctx.fill();
  // signal arcs
  ctx.strokeStyle = 'rgba(126,242,208,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(16, 9, 8, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.fillStyle = '#7ef2d0';
  ctx.fillRect(10, 84, 12, 2);
  ctx.fillRect(10, 89, 12, 2);
}

/** Build the whole Decodify art pack. Safe to call more than once. */
export function createDecodifyTextures(scene: Phaser.Scene): void {
  canvas(scene, ART.circuit, 32, 32, (c) => circuitFill(c, '#141f3d', 'rgba(45,226,230,0.28)', 11));
  canvas(scene, ART.circuitTop, 32, 32, (c) =>
    circuitTop(c, '#141f3d', 'rgba(45,226,230,0.28)', '#2de2e6', 11),
  );
  canvas(scene, ART.core, 32, 32, (c) => circuitFill(c, '#2a0b26', 'rgba(255,79,163,0.3)', 5));
  canvas(scene, ART.coreTop, 32, 32, (c) =>
    circuitTop(c, '#2a0b26', 'rgba(255,79,163,0.3)', '#ff4fa3', 5),
  );
  canvas(scene, ART.circuitOneway, 32, 32, circuitOneway);
  canvas(scene, ART.bitOn, 32, 32, (c) => bitBlock(c, true));
  canvas(scene, ART.bitOff, 32, 32, (c) => bitBlock(c, false));
  canvas(scene, ART.firewall, 32, 32, firewall);
  canvas(scene, ART.key, 24, 24, cipherKey);
  canvas(scene, ART.shard, 22, 22, shard);
  canvas(scene, ART.nodeOff, 32, 64, (c) => saveNode(c, false));
  canvas(scene, ART.nodeOn, 32, 64, (c) => saveNode(c, true));
  canvas(scene, ART.bug, 64, 32, bug);
  strip(scene, ART.bug, 2, 32, 32);
  canvas(scene, ART.hopper, 64, 32, hopper);
  strip(scene, ART.hopper, 2, 32, 32);
  canvas(scene, ART.oracle, 32, 32, oracle);
  canvas(scene, ART.orb, 24, 24, orb);
  canvas(scene, ART.uplink, 32, 96, uplink);
  canvas(scene, ART.spark, 4, 4, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 4, 4);
  });

  if (!scene.anims.exists('bug-fly')) {
    scene.anims.create({
      key: 'bug-fly',
      frames: [
        { key: ART.bug, frame: 0 },
        { key: ART.bug, frame: 1 },
      ],
      frameRate: 14,
      repeat: -1,
    });
  }
}
