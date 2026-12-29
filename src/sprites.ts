import {
  DESK_SLOTS,
  MAP_COLS,
  MAP_ROWS,
  TILE_SIZE,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
  type DeskSlot,
} from './officeMap';
import { getCharacterLook, PALETTE } from './palette';
import type { AgentActivity } from './types';

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawStudioBackground(ctx: CanvasRenderingContext2D, time: number, now: Date) {
  const hour = now.getHours();
  const isNight = hour >= 19 || hour < 6;
  const isDusk = hour >= 17 && hour < 19;

  // Floor planks across walkable area
  for (let row = 3; row < MAP_ROWS; row++) {
    for (let col = 0; col < MAP_COLS; col++) {
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;
      const inOpenCode = col >= 19 && col <= 28 && row >= 11 && row <= 15;
      const inServer = col >= 25 && col <= 28 && row >= 3 && row <= 6;

      if (inOpenCode || inServer) {
        px(ctx, x, y, TILE_SIZE, TILE_SIZE, (row + col) % 2 === 0 ? PALETTE.floorTileA : PALETTE.floorTileB);
        px(ctx, x, y + TILE_SIZE - 1, TILE_SIZE, 1, '#22262b');
        px(ctx, x + TILE_SIZE - 1, y, 1, TILE_SIZE, '#22262b');
      } else {
        const shade = (row + col) % 3 === 0 ? PALETTE.floorA : (row + col) % 3 === 1 ? PALETTE.floorB : PALETTE.floorC;
        px(ctx, x, y, TILE_SIZE, TILE_SIZE, shade);
        // Horizontal plank seams
        px(ctx, x, y + 7, TILE_SIZE, 1, PALETTE.floorSeam);
        px(ctx, x, y + 15, TILE_SIZE, 1, PALETTE.floorSeam);
        // Staggered vertical joints + subtle wood grain
        const jointX = row % 2 === 0 ? 5 : 11;
        px(ctx, x + jointX, y, 1, 7, PALETTE.floorSeam);
        px(ctx, x + ((jointX + 8) % 16), y + 8, 1, 7, PALETTE.floorSeam);
        if ((row * 7 + col * 3) % 5 === 0) {
          px(ctx, x + 2, y + 3, 4, 1, '#584132');
        }
      }
    }
  }

  // Subtle floor zone borders
  px(ctx, 19 * TILE_SIZE, 11 * TILE_SIZE, 10 * TILE_SIZE, 1, PALETTE.floorAmberLine);
  px(ctx, 19 * TILE_SIZE, 11 * TILE_SIZE, 1, 5 * TILE_SIZE, 'rgba(197, 143, 65, 0.35)');
  px(ctx, 25 * TILE_SIZE, 3 * TILE_SIZE, 1, 4 * TILE_SIZE, 'rgba(74, 133, 132, 0.4)');
  px(ctx, 25 * TILE_SIZE, 7 * TILE_SIZE, 4 * TILE_SIZE, 1, 'rgba(74, 133, 132, 0.4)');

  // Top zone labels etched subtly into floor trim
  ctx.font = 'bold 5px monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(242, 232, 216, 0.34)';
  ctx.fillText('ENGINEERING', 24, 49);
  ctx.fillText('RESEARCH', 322, 49);
  ctx.fillText('LOUNGE', 24, 179);
  ctx.fillStyle = 'rgba(242, 166, 76, 0.62)';
  ctx.fillText('OPENCODE BAY', 308, 179);

  // Cozy woven rug in Coffee Lounge (cols 8..13, rows 12..15)
  const rx = 8 * TILE_SIZE;
  const ry = 12 * TILE_SIZE + 8;
  const rw = 6 * TILE_SIZE;
  const rh = 3 * TILE_SIZE + 4;
  px(ctx, rx, ry, rw, rh, PALETTE.rugBorder);
  px(ctx, rx + 2, ry + 2, rw - 4, rh - 4, PALETTE.rugMid);
  px(ctx, rx + 5, ry + 5, rw - 10, rh - 10, PALETTE.rugInner);
  // Rug gold diamond accents
  for (let gx = rx + 12; gx < rx + rw - 12; gx += 16) {
    px(ctx, gx, ry + Math.floor(rh / 2) - 2, 4, 1, PALETTE.rugGold);
    px(ctx, gx - 1, ry + Math.floor(rh / 2) - 1, 6, 3, PALETTE.rugGold);
    px(ctx, gx, ry + Math.floor(rh / 2) + 2, 4, 1, PALETTE.rugGold);
    px(ctx, gx + 1, ry + Math.floor(rh / 2), 2, 1, PALETTE.rugInner);
  }
  // Rug fringe
  for (let fx = rx + 2; fx < rx + rw - 2; fx += 3) {
    px(ctx, fx, ry - 2, 1, 2, PALETTE.cream);
    px(ctx, fx, ry + rh, 1, 2, PALETTE.cream);
  }

  // Top studio plaster wall (rows 0..2)
  px(ctx, 0, 0, VIRTUAL_WIDTH, 8, PALETTE.wallTop);
  px(ctx, 0, 8, VIRTUAL_WIDTH, 34, PALETTE.wallPlaster);
  for (let wx = 0; wx < VIRTUAL_WIDTH; wx += 32) {
    px(ctx, wx, 8, 16, 34, PALETTE.wallPlasterAlt);
  }
  // Wood dado rail & baseboard
  px(ctx, 0, 38, VIRTUAL_WIDTH, 3, PALETTE.wallTrim);
  px(ctx, 0, 41, VIRTUAL_WIDTH, 7, PALETTE.baseboard);
  px(ctx, 0, 47, VIRTUAL_WIDTH, 1, '#1a1413');

  // Outer perimeter side/bottom walls
  px(ctx, 0, 0, TILE_SIZE, VIRTUAL_HEIGHT, PALETTE.wallTop);
  px(ctx, VIRTUAL_WIDTH - TILE_SIZE, 0, TILE_SIZE, VIRTUAL_HEIGHT, PALETTE.wallTop);
  px(ctx, 0, VIRTUAL_HEIGHT - 14, VIRTUAL_WIDTH, 14, PALETTE.wallTop);
  px(ctx, TILE_SIZE, 48, 2, VIRTUAL_HEIGHT - 62, PALETTE.wallTrim);
  px(ctx, VIRTUAL_WIDTH - TILE_SIZE - 2, 48, 2, VIRTUAL_HEIGHT - 62, PALETTE.wallTrim);
  px(ctx, TILE_SIZE, VIRTUAL_HEIGHT - 16, VIRTUAL_WIDTH - TILE_SIZE * 2, 2, PALETTE.wallTrim);

  // Two wide studio windows showing time-of-day sky
  drawStudioWindow(ctx, 46, 10, 62, 24, time, isNight, isDusk);
  drawStudioWindow(ctx, 184, 10, 62, 24, time, isNight, isDusk);

  // Framed pixel poster between windows
  px(ctx, 134, 13, 24, 19, PALETTE.woodDark);
  px(ctx, 136, 15, 20, 15, '#2b3945');
  px(ctx, 138, 24, 16, 6, '#38764c');
  px(ctx, 141, 18, 6, 6, PALETTE.amberGlow);
  px(ctx, 148, 21, 5, 3, PALETTE.cream);

  // Hanging wall clock showing real local time
  drawWallClock(ctx, 274, 21, now);

  // Whiteboard on upper right wall above research alcove
  px(ctx, 304, 10, 56, 26, PALETTE.metalDark);
  px(ctx, 306, 12, 52, 22, '#e6e0d4');
  // Mini pixel flowchart on whiteboard
  px(ctx, 310, 16, 10, 6, '#4f86b8');
  px(ctx, 320, 19, 6, 1, '#58606b');
  px(ctx, 326, 15, 11, 7, '#4fa376');
  px(ctx, 337, 19, 5, 1, '#58606b');
  px(ctx, 342, 16, 11, 6, '#d4883a');
  px(ctx, 311, 27, 4, 4, '#f2d36b'); // sticky note
  px(ctx, 318, 27, 4, 4, '#f29e96');
  px(ctx, 326, 28, 22, 1, '#7c8491');
  px(ctx, 326, 30, 15, 1, '#7c8491');

  // Soft window light beams falling on floor
  const beamColor = isNight
    ? 'rgba(130, 165, 220, 0.06)'
    : isDusk
      ? 'rgba(245, 170, 110, 0.11)'
      : 'rgba(255, 244, 210, 0.10)';
  ctx.fillStyle = beamColor;
  ctx.beginPath();
  ctx.moveTo(46, 48);
  ctx.lineTo(108, 48);
  ctx.lineTo(126, 120);
  ctx.lineTo(54, 120);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(184, 48);
  ctx.lineTo(246, 48);
  ctx.lineTo(264, 120);
  ctx.lineTo(192, 120);
  ctx.closePath();
  ctx.fill();

  // Glass partition separating Lounge and OpenCode Bay (col 18)
  const gx = 18 * TILE_SIZE;
  px(ctx, gx + 5, 11 * TILE_SIZE, 6, 16, PALETTE.metalDark);
  px(ctx, gx + 6, 11 * TILE_SIZE + 1, 4, 14, PALETTE.glassEdge);
  px(ctx, gx + 5, 14 * TILE_SIZE, 6, 32, PALETTE.metalDark);
  px(ctx, gx + 6, 14 * TILE_SIZE + 1, 4, 30, PALETTE.glassFill);
  px(ctx, gx + 7, 14 * TILE_SIZE + 4, 1, 22, 'rgba(210, 245, 255, 0.28)');
  px(ctx, gx + 6, 12 * TILE_SIZE, 4, 32, 'rgba(110, 180, 200, 0.06)'); // doorway arch indicator
}

function drawStudioWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
  isNight: boolean,
  isDusk: boolean,
) {
  px(ctx, x - 2, y - 2, w + 4, h + 4, PALETTE.woodDark);
  px(ctx, x, y, w, h, isNight ? '#151c33' : isDusk ? '#4a3556' : '#5e96c7');
  if (isNight) {
    px(ctx, x, y + h - 8, w, 8, '#222d4d');
    // Distant skyline silhouette
    px(ctx, x + 2, y + h - 6, 8, 6, '#0d1221');
    px(ctx, x + 12, y + h - 10, 9, 10, '#0d1221');
    px(ctx, x + 24, y + h - 5, 12, 5, '#0d1221');
    px(ctx, x + 40, y + h - 11, 10, 11, '#0d1221');
    px(ctx, x + 52, y + h - 7, 8, 7, '#0d1221');
    // Tiny skyline warm windows
    px(ctx, x + 14, y + h - 8, 1, 1, PALETTE.amberCore);
    px(ctx, x + 17, y + h - 6, 1, 1, PALETTE.amberGlow);
    px(ctx, x + 43, y + h - 8, 1, 1, PALETTE.amberCore);
    px(ctx, x + 46, y + h - 5, 1, 1, PALETTE.amberGlow);
    // Crescent moon
    px(ctx, x + w - 13, y + 3, 5, 5, PALETTE.amberCore);
    px(ctx, x + w - 11, y + 3, 4, 4, '#151c33');
    // Twinkling stars
    const blink = Math.floor(time * 2) % 2 === 0;
    px(ctx, x + 8, y + 4, 1, 1, blink ? '#ffffff' : '#8094c9');
    px(ctx, x + 21, y + 6, 1, 1, blink ? '#8094c9' : '#ffffff');
    px(ctx, x + 34, y + 3, 1, 1, '#dbe6ff');
    px(ctx, x + 42, y + 7, 1, 1, blink ? '#ffffff' : '#8094c9');
  } else {
    px(ctx, x, y + h - 8, w, 8, isDusk ? '#cf7d59' : '#96c2e3');
    const drift = Math.floor(time * 3) % (w + 18);
    const cx = x + ((drift - 10) % (w + 10));
    px(ctx, cx, y + 5, 12, 3, 'rgba(255,255,255,0.75)');
    px(ctx, cx + 2, y + 3, 8, 2, 'rgba(255,255,255,0.75)');
  }
  // Mullions & sill
  px(ctx, x + Math.floor(w / 2), y, 2, h, PALETTE.woodDark);
  px(ctx, x, y + Math.floor(h / 2), w, 2, PALETTE.woodDark);
  px(ctx, x - 3, y + h + 1, w + 6, 3, PALETTE.woodMid);
}

function drawWallClock(ctx: CanvasRenderingContext2D, cx: number, cy: number, now: Date) {
  px(ctx, cx - 8, cy - 8, 16, 16, PALETTE.woodDark);
  px(ctx, cx - 6, cy - 6, 12, 12, PALETTE.cream);
  px(ctx, cx, cy - 6, 1, 2, '#4a3d35');
  px(ctx, cx, cy + 4, 1, 2, '#4a3d35');
  px(ctx, cx - 6, cy, 2, 1, '#4a3d35');
  px(ctx, cx + 4, cy, 2, 1, '#4a3d35');
  const hAngle = (((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const mAngle = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
  for (let i = 1; i <= 3; i++) {
    px(ctx, cx + Math.cos(hAngle) * i, cy + Math.sin(hAngle) * i, 1, 1, '#2a2220');
  }
  for (let i = 1; i <= 5; i++) {
    px(ctx, cx + Math.cos(mAngle) * i, cy + Math.sin(mAngle) * i, 1, 1, PALETTE.rose);
  }
  px(ctx, cx, cy, 1, 1, '#1a1413');
}

export function drawBookshelvesAndServers(ctx: CanvasRenderingContext2D, time: number) {
  // Bookshelves (cols 20..24, rows 3..4)
  const bx = 20 * TILE_SIZE;
  const by = 3 * TILE_SIZE - 4;
  const bw = 5 * TILE_SIZE;
  const bh = 2 * TILE_SIZE + 4;
  px(ctx, bx, by, bw, bh, PALETTE.woodDark);
  px(ctx, bx + 2, by + 2, bw - 4, bh - 4, '#241813');
  const bookColors = ['#b54a42', '#4a8584', '#d4a35d', '#6e5f99', '#4f8f5e', '#c97a4b', '#5278a3'];
  for (let shelf = 0; shelf < 3; shelf++) {
    const sy = by + 11 + shelf * 10;
    px(ctx, bx + 2, sy, bw - 4, 2, PALETTE.woodMid);
    let cursor = bx + 4;
    let seed = shelf * 17 + 3;
    while (cursor < bx + bw - 6) {
      const w = seed % 3 === 0 ? 3 : 2;
      const h = 6 + (seed % 3);
      const col = bookColors[seed % bookColors.length]!;
      px(ctx, cursor, sy - h, w, h, col);
      px(ctx, cursor, sy - h + 2, w, 1, 'rgba(255,255,255,0.22)');
      cursor += w + (seed % 4 === 0 ? 2 : 1);
      seed += 5;
    }
  }

  // Dual server racks (cols 26..28, rows 3..4)
  for (let i = 0; i < 2; i++) {
    const sx = (26 + i * 1.45) * TILE_SIZE;
    const sy = 3 * TILE_SIZE - 8;
    px(ctx, sx, sy, 20, 40, PALETTE.metalDark);
    px(ctx, sx + 2, sy + 2, 16, 36, '#151920');
    for (let u = 0; u < 6; u++) {
      const uy = sy + 4 + u * 5;
      px(ctx, sx + 3, uy, 14, 4, '#232833');
      // Vents
      px(ctx, sx + 4, uy + 1, 7, 2, '#11151b');
      // Blinking status LEDs
      const tick = Math.floor(time * 4 + u * 1.7 + i * 3) % 5;
      px(ctx, sx + 13, uy + 1, 2, 2, tick === 0 ? PALETTE.amberGlow : PALETTE.emerald);
      px(ctx, sx + 16, uy + 1, 1, 2, tick === 2 ? PALETTE.cyan : '#234f3b');
    }
  }
}

export function drawCoffeeBar(ctx: CanvasRenderingContext2D, _time: number) {
  const x = 2 * TILE_SIZE;
  const y = 12 * TILE_SIZE;
  const w = 5 * TILE_SIZE;
  const h = TILE_SIZE;
  // Counter shadow
  px(ctx, x + 2, y + h, w, 3, 'rgba(0,0,0,0.32)');
  px(ctx, x, y, w, h, PALETTE.woodDark);
  px(ctx, x, y, w, 7, PALETTE.woodLight);
  px(ctx, x, y + 6, w, 2, PALETTE.woodEdge);
  px(ctx, x + 2, y + 9, w - 4, 5, PALETTE.woodMid);

  // Espresso machine
  px(ctx, x + 10, y - 9, 18, 12, PALETTE.metalMid);
  px(ctx, x + 12, y - 7, 14, 5, PALETTE.metalDark);
  px(ctx, x + 14, y - 5, 4, 1, PALETTE.rose); // power indicator
  px(ctx, x + 20, y - 5, 4, 1, PALETTE.emerald);
  px(ctx, x + 16, y - 1, 6, 4, '#d9d0c2'); // espresso cup

  // Stacked ceramic mugs
  px(ctx, x + 42, y - 3, 5, 5, PALETTE.cream);
  px(ctx, x + 49, y - 3, 5, 5, PALETTE.amberGlow);
  px(ctx, x + 56, y - 3, 5, 5, PALETTE.cyan);

  // Jar of coffee beans
  px(ctx, x + 66, y - 5, 7, 7, '#6e4933');
  px(ctx, x + 66, y - 6, 7, 2, PALETTE.woodLight);
}

export function drawSofa(ctx: CanvasRenderingContext2D) {
  const x = 9 * TILE_SIZE;
  const y = 12 * TILE_SIZE;
  const w = 4 * TILE_SIZE;
  px(ctx, x + 2, y + 17, w - 2, 3, 'rgba(0,0,0,0.35)');
  px(ctx, x, y - 2, w, 10, PALETTE.sofaDark); // backrest
  px(ctx, x + 2, y, w - 4, 6, PALETTE.sofaMid);
  px(ctx, x, y + 6, w, 11, PALETTE.sofaMid); // seat
  px(ctx, x + 4, y + 6, 26, 8, PALETTE.sofaLight);
  px(ctx, x + 34, y + 6, 26, 8, PALETTE.sofaLight);
  // Armrests
  px(ctx, x, y + 2, 5, 15, PALETTE.sofaDark);
  px(ctx, x + w - 5, y + 2, 5, 15, PALETTE.sofaDark);
  // Throw pillow
  px(ctx, x + 7, y + 1, 9, 6, PALETTE.rugGold);
  px(ctx, x + 8, y + 2, 7, 4, '#e3ba78');
}

export function drawCoffeeTable(ctx: CanvasRenderingContext2D) {
  const x = 10 * TILE_SIZE;
  const y = 14 * TILE_SIZE + 2;
  px(ctx, x + 2, y + 12, 28, 3, 'rgba(0,0,0,0.32)');
  px(ctx, x, y, 32, 11, PALETTE.woodDark);
  px(ctx, x + 1, y + 1, 30, 8, PALETTE.woodLight);
  // Tiny open magazine + mug
  px(ctx, x + 5, y + 3, 9, 4, PALETTE.cream);
  px(ctx, x + 21, y + 3, 4, 4, PALETTE.amberGlow);
}

export function drawPlant(ctx: CanvasRenderingContext2D, tx: number, ty: number, time: number, large = false) {
  const cx = tx * TILE_SIZE + 8;
  const baseY = ty * TILE_SIZE + 14;
  px(ctx, cx - 5, baseY - 1, 10, 3, 'rgba(0,0,0,0.3)');
  px(ctx, cx - 4, baseY - 6, 8, 6, PALETTE.potDark);
  px(ctx, cx - 5, baseY - 7, 10, 2, PALETTE.potLight);
  const sway = Math.sin(time * 1.4 + tx) > 0.35 ? 1 : 0;
  const h = large ? 13 : 9;
  px(ctx, cx - 1, baseY - 7 - h + 4, 2, h - 3, PALETTE.leafDark);
  px(ctx, cx - 5 + sway, baseY - 7 - h + 2, 5, 4, PALETTE.leafMid);
  px(ctx, cx + 1 + sway, baseY - 7 - h + 3, 5, 4, PALETTE.leafMid);
  px(ctx, cx - 3 + sway, baseY - 7 - h, 6, 4, PALETTE.leafLight);
  if (large) {
    px(ctx, cx - 7 + sway, baseY - 13, 4, 3, PALETTE.leafDark);
    px(ctx, cx + 4 + sway, baseY - 12, 4, 3, PALETTE.leafLight);
  }
}

export function drawDesk(
  ctx: CanvasRenderingContext2D,
  desk: DeskSlot,
  activity: AgentActivity | null,
  time: number,
  isSelected: boolean,
) {
  const x = desk.tx * TILE_SIZE;
  const y = desk.ty * TILE_SIZE;
  const w = 32;

  // Floor shadow
  px(ctx, x + 2, y + 16, w, 3, 'rgba(0,0,0,0.36)');

  // Desk top & legs
  const wood = desk.zone === 'opencode' ? '#3d332f' : PALETTE.woodMid;
  const top = desk.zone === 'opencode' ? '#584940' : PALETTE.woodLight;
  const edge = desk.zone === 'opencode' ? PALETTE.floorAmberLine : PALETTE.woodEdge;
  px(ctx, x, y + 3, w, 13, PALETTE.woodDark);
  px(ctx, x + 1, y + 3, w - 2, 9, top);
  px(ctx, x, y + 11, w, 2, edge);
  px(ctx, x + 1, y + 13, 4, 4, wood);
  px(ctx, x + w - 5, y + 13, 4, 4, wood);

  if (isSelected) {
    // Subtle warm glow strip along front desk edge only (no noisy wireframe box)
    px(ctx, x, y + 11, w, 2, PALETTE.amberCore);
  }

  // Dual monitors sitting on desk
  drawMonitor(ctx, x + 3, y - 6, 12, 9, activity, time, 0);
  drawMonitor(ctx, x + 17, y - 6, 11, 9, activity, time, 1);

  // Keyboard & mouse
  px(ctx, x + 8, y + 6, 12, 4, PALETTE.metalDark);
  px(ctx, x + 9, y + 7, 10, 2, '#4a5260');
  px(ctx, x + 22, y + 7, 3, 3, PALETTE.metalLight);

  // Brass desk lamp
  if (desk.hasLamp) {
    px(ctx, x + 27, y + 1, 3, 3, PALETTE.woodDark);
    px(ctx, x + 28, y - 6, 1, 7, PALETTE.rugGold);
    px(ctx, x + 25, y - 8, 6, 3, PALETTE.amberGlow);
    px(ctx, x + 26, y - 5, 4, 1, PALETTE.amberCore);
  } else {
    // Small ceramic mug on desks without lamps
    px(ctx, x + 27, y + 2, 3, 3, PALETTE.cream);
    px(ctx, x + 27, y + 2, 3, 1, '#5a3a27');
  }
}

function drawMonitor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  activity: AgentActivity | null,
  time: number,
  idx: number,
) {
  px(ctx, x + Math.floor(w / 2) - 1, y + h, 3, 2, PALETTE.metalDark);
  px(ctx, x, y, w, h, PALETTE.metalDark);
  const screenBg =
    activity === 'error'
      ? Math.floor(time * 8) % 2 === 0
        ? '#5c1a22'
        : '#361016'
      : activity && activity !== 'idle' && activity !== 'coffee'
        ? '#142029'
        : '#181c22';
  px(ctx, x + 1, y + 1, w - 2, h - 2, screenBg);

  if (!activity || activity === 'idle' || activity === 'coffee') {
    // Dim screensaver pixel
    const sx = x + 2 + (Math.floor(time * 2 + idx * 3) % (w - 4));
    px(ctx, sx, y + 3, 2, 1, '#3d4c5c');
    return;
  }

  const scroll = Math.floor(time * 5 + idx * 2) % 3;
  if (activity === 'coding') {
    px(ctx, x + 2, y + 2, 4, 1, PALETTE.emerald);
    px(ctx, x + 2, y + 4, 6 - scroll, 1, PALETTE.cyan);
    px(ctx, x + 3, y + 6, 4 + scroll, 1, PALETTE.amberGlow);
  } else if (activity === 'terminal') {
    px(ctx, x + 2, y + 2 + (scroll % 2), 6, 1, PALETTE.emerald);
    px(ctx, x + 2, y + 5, 4, 1, PALETTE.cyan);
    if (Math.floor(time * 4) % 2 === 0) px(ctx, x + 7, y + 5, 2, 1, PALETTE.emerald);
  } else if (activity === 'reading') {
    px(ctx, x + 2, y + 2, w - 4, 1, PALETTE.amberGlow);
    px(ctx, x + 2, y + 4, w - 5, 1, PALETTE.cream);
    px(ctx, x + 2, y + 6, w - 6, 1, '#b8a994');
  } else if (activity === 'searching') {
    px(ctx, x + 2, y + 2, w - 4, 1, PALETTE.cyan);
    px(ctx, x + 2 + scroll, y + 4, 4, 2, '#7ae0f5');
  } else if (activity === 'thinking' || activity === 'subagent') {
    const pulse = Math.floor(time * 4) % 3;
    for (let i = 0; i < 3; i++) {
      px(ctx, x + 2 + i * 3, y + 4, 2, 2, i === pulse ? PALETTE.violet : '#4a3d6b');
    }
  } else if (activity === 'error') {
    px(ctx, x + 3, y + 2, w - 6, 1, PALETTE.rose);
    px(ctx, x + 4, y + 4, w - 8, 2, PALETTE.rose);
  } else if (activity === 'done') {
    px(ctx, x + 3, y + 4, 2, 2, PALETTE.emerald);
    px(ctx, x + 5, y + 3, 3, 1, PALETTE.emerald);
  }
}

export function drawSwivelChair(ctx: CanvasRenderingContext2D, desk: DeskSlot) {
  const cx = desk.seatTx * TILE_SIZE + 8;
  const cy = desk.seatTy * TILE_SIZE + 6;
  px(ctx, cx - 4, cy, 8, 6, PALETTE.metalDark);
  px(ctx, cx - 3, cy + 1, 6, 4, '#363d4a');
  px(ctx, cx - 1, cy + 6, 2, 3, PALETTE.metalMid);
}

export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  id: string,
  source: string,
  x: number,
  y: number,
  activity: AgentActivity,
  walking: boolean,
  time: number,
  isSelected: boolean,
  isHovered: boolean,
) {
  const look = getCharacterLook(id, source);
  const shakeX = activity === 'error' && Math.floor(time * 16) % 2 === 0 ? 1 : 0;
  const bob = walking
    ? Math.abs(Math.sin(time * 12)) > 0.5
      ? -1
      : 0
    : activity === 'coding' || activity === 'terminal'
      ? Math.floor(time * 6) % 2 === 0
        ? 0
        : 1
      : Math.sin(time * 2.5 + x) > 0.8
        ? -1
        : 0;

  const drawX = Math.round(x) + shakeX;
  const drawY = Math.round(y) + bob;

  // Floor contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fillRect(drawX - 5, Math.round(y) - 2, 10, 3);

  // Selection / hover corner brackets on floor
  if (isSelected || isHovered) {
    const col = isSelected ? PALETTE.amberCore : 'rgba(255, 217, 142, 0.7)';
    const rx = drawX - 7;
    const ry = Math.round(y) - 4;
    const rw = 14;
    const rh = 7;
    px(ctx, rx, ry, 3, 1, col);
    px(ctx, rx, ry, 1, 2, col);
    px(ctx, rx + rw - 3, ry, 3, 1, col);
    px(ctx, rx + rw - 1, ry, 1, 2, col);
    px(ctx, rx, ry + rh - 1, 3, 1, col);
    px(ctx, rx, ry + rh - 2, 1, 2, col);
    px(ctx, rx + rw - 3, ry + rh - 1, 3, 1, col);
    px(ctx, rx + rw - 1, ry + rh - 2, 1, 2, col);
  }

  // Legs (4-frame walk stride)
  const stride = walking ? (Math.floor(time * 10) % 2 === 0 ? 1 : -1) : 0;
  px(ctx, drawX - 3, drawY - 6 + stride, 2, 5, look.pants);
  px(ctx, drawX + 1, drawY - 6 - stride, 2, 5, look.pants);

  // Torso / hoodie
  px(ctx, drawX - 4, drawY - 12, 8, 7, look.shirt);
  px(ctx, drawX - 4, drawY - 12, 2, 7, look.shirtShadow);
  px(ctx, drawX + 3, drawY - 12, 1, 7, look.shirtShadow);

  // Arms animated for typing or holding coffee mug
  const armOffset = !walking && (activity === 'coding' || activity === 'terminal') ? (Math.floor(time * 10) % 2) : 0;
  px(ctx, drawX - 5, drawY - 11 + armOffset, 2, 4, look.shirtShadow);
  px(ctx, drawX + 4, drawY - 11 + (1 - armOffset), 2, 4, look.shirt);
  if (activity === 'coffee' && !walking) {
    px(ctx, drawX + 5, drawY - 10, 3, 3, PALETTE.cream);
    px(ctx, drawX + 5, drawY - 10, 3, 1, '#5a3a27');
  }

  // Head
  px(ctx, drawX - 4, drawY - 19, 8, 7, look.skin);
  px(ctx, drawX - 4, drawY - 19, 1, 7, look.skinShadow);
  // Eyes
  const blinking = Math.floor(time * 0.7 + x) % 9 === 0 && (time % 1) < 0.14;
  if (!blinking) {
    px(ctx, drawX - 2, drawY - 15, 1, 2, '#1f1816');
    px(ctx, drawX + 2, drawY - 15, 1, 2, '#1f1816');
  }

  // Hair styles
  px(ctx, drawX - 4, drawY - 21, 8, 3, look.hair);
  if (look.hairStyle === 1) {
    px(ctx, drawX - 3, drawY - 22, 2, 1, look.hair);
    px(ctx, drawX + 1, drawY - 22, 2, 1, look.hair);
  } else if (look.hairStyle === 2) {
    px(ctx, drawX - 5, drawY - 19, 1, 5, look.hair);
    px(ctx, drawX + 4, drawY - 19, 1, 5, look.hair);
  } else if (look.hairStyle === 3) {
    px(ctx, drawX - 2, drawY - 23, 4, 2, look.hair); // bun
  } else if (look.hairStyle === 4) {
    px(ctx, drawX - 5, drawY - 18, 2, 3, look.hair);
    px(ctx, drawX + 3, drawY - 18, 2, 3, look.hair);
  }

  // Accessories
  if (look.accessory === 'headphones') {
    px(ctx, drawX - 5, drawY - 18, 1, 4, PALETTE.amberGlow);
    px(ctx, drawX + 4, drawY - 18, 1, 4, PALETTE.amberGlow);
    px(ctx, drawX - 4, drawY - 21, 8, 1, PALETTE.amberGlow);
  } else if (look.accessory === 'glasses') {
    px(ctx, drawX - 3, drawY - 16, 3, 2, 'rgba(130, 210, 235, 0.35)');
    px(ctx, drawX + 1, drawY - 16, 3, 2, 'rgba(130, 210, 235, 0.35)');
    px(ctx, drawX, drawY - 15, 1, 1, PALETTE.metalLight);
  } else if (look.accessory === 'beanie') {
    px(ctx, drawX - 4, drawY - 22, 8, 3, PALETTE.rugBorder);
    px(ctx, drawX - 5, drawY - 20, 10, 1, PALETTE.rugMid);
  }

  // Mini state bubble above head for high-signal activities
  if (activity === 'error') {
    const by = drawY - 30;
    px(ctx, drawX - 4, by, 8, 7, PALETTE.rose);
    px(ctx, drawX - 1, by + 1, 2, 3, '#fff');
    px(ctx, drawX - 1, by + 5, 2, 1, '#fff');
  } else if (activity === 'thinking' || activity === 'subagent') {
    const by = drawY - 29;
    px(ctx, drawX - 6, by, 12, 6, 'rgba(26, 22, 32, 0.9)');
    const phase = Math.floor(time * 4) % 3;
    for (let i = 0; i < 3; i++) {
      px(ctx, drawX - 4 + i * 3, by + 2, 2, 2, i === phase ? PALETTE.violet : '#665c80');
    }
  } else if (activity === 'done') {
    const pulse = Math.sin(time * 5) > 0;
    px(ctx, drawX - 2, drawY - 27, 4, 4, pulse ? PALETTE.emerald : '#3f9970');
    px(ctx, drawX - 1, drawY - 26, 2, 2, '#10291e');
  }
}

export function drawLampGlows(ctx: CanvasRenderingContext2D, time: number) {
  const flicker = 0.94 + Math.sin(time * 5.2) * 0.04;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const desk of DESK_SLOTS) {
    if (!desk.hasLamp) continue;
    const lx = desk.tx * TILE_SIZE + 28;
    const ly = desk.ty * TILE_SIZE - 4;
    const grad = ctx.createRadialGradient(lx, ly, 2, lx, ly, 42);
    grad.addColorStop(0, `rgba(255, 204, 120, ${0.14 * flicker})`);
    grad.addColorStop(1, 'rgba(255, 160, 70, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(lx - 42, ly - 42, 84, 84);
  }
  // Espresso warm pool
  const gx = 3 * TILE_SIZE;
  const gy = 12 * TILE_SIZE;
  const g2 = ctx.createRadialGradient(gx, gy, 2, gx, gy, 44);
  g2.addColorStop(0, `rgba(255, 195, 120, ${0.1 * flicker})`);
  g2.addColorStop(1, 'rgba(255, 160, 70, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(gx - 44, gy - 44, 88, 88);
  ctx.restore();
}
