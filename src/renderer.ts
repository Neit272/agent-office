import { DESK_SLOTS, TILE_SIZE, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from './officeMap';
import type { OfficeActor, OfficeSimulation } from './simulation';
import {
  drawBookshelvesAndServers,
  drawCharacter,
  drawCoffeeBar,
  drawCoffeeTable,
  drawDesk,
  drawLampGlows,
  drawPlant,
  drawSofa,
  drawStudioBackground,
  drawSwivelChair,
} from './sprites';

interface Drawable {
  sortY: number;
  draw: () => void;
}

export class OfficeRenderer {
  private ctx: CanvasRenderingContext2D;

  constructor(private canvas: HTMLCanvasElement) {
    this.canvas.width = VIRTUAL_WIDTH;
    this.canvas.height = VIRTUAL_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
  }

  render(sim: OfficeSimulation, opts: { selectedId: string | null; hoveredId: string | null }) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    const now = new Date();

    // Layer 1-3: Studio floor, walls, windows, rug, light beams
    drawStudioBackground(ctx, sim.time, now);

    // Back-wall fixtures
    drawBookshelvesAndServers(ctx, sim.time);

    // Swivel chairs behind desks/actors
    for (const desk of DESK_SLOTS) {
      drawSwivelChair(ctx, desk);
    }

    // Build desk -> actor occupancy map for activity-reactive screens
    const deskActors = new Map<string, OfficeActor>();
    for (const actor of sim.actors.values()) {
      deskActors.set(actor.desk.id, actor);
    }

    // Layer 4: Y-sorted furniture & characters
    const drawables: Drawable[] = [];
    for (const desk of DESK_SLOTS) {
      const owner = deskActors.get(desk.id) ?? null;
      const atDesk = owner && !owner.walking && Math.abs(owner.y - (desk.seatTy * TILE_SIZE + 14)) < 14;
      const screenAct = atDesk ? owner.state.activity : owner ? owner.state.activity : null;
      drawables.push({
        sortY: desk.ty * TILE_SIZE + 15,
        draw: () =>
          drawDesk(
            ctx,
            desk,
            screenAct,
            sim.time,
            Boolean(owner && owner.state.id === opts.selectedId),
          ),
      });
    }

    drawables.push({ sortY: 12 * TILE_SIZE + 15, draw: () => drawCoffeeBar(ctx, sim.time) });
    drawables.push({ sortY: 12 * TILE_SIZE + 16, draw: () => drawSofa(ctx) });
    drawables.push({ sortY: 14 * TILE_SIZE + 13, draw: () => drawCoffeeTable(ctx) });
    drawables.push({ sortY: 3 * TILE_SIZE + 14, draw: () => drawPlant(ctx, 1, 3, sim.time, true) });
    drawables.push({ sortY: 3 * TILE_SIZE + 14, draw: () => drawPlant(ctx, 17, 3, sim.time, false) });
    drawables.push({ sortY: 11 * TILE_SIZE + 14, draw: () => drawPlant(ctx, 1, 11, sim.time, true) });
    drawables.push({ sortY: 14 * TILE_SIZE + 14, draw: () => drawPlant(ctx, 14, 14, sim.time, true) });
    drawables.push({ sortY: 14 * TILE_SIZE + 14, draw: () => drawPlant(ctx, 28, 14, sim.time, false) });

    for (const actor of sim.actors.values()) {
      drawables.push({
        sortY: actor.y,
        draw: () =>
          drawCharacter(
            ctx,
            actor.state.id,
            actor.state.source,
            actor.x,
            actor.y,
            actor.state.activity,
            actor.walking,
            sim.time,
            actor.state.id === opts.selectedId,
            actor.state.id === opts.hoveredId,
          ),
      });
    }

    drawables.sort((a, b) => a.sortY - b.sortY);
    for (const d of drawables) {
      d.draw();
    }

    // Layer 5: Ambient particles
    for (const p of sim.particles) {
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }

    // Layer 6: Warm radial lamp glows + subtle vignette
    drawLampGlows(ctx, sim.time);
    const vig = ctx.createRadialGradient(
      VIRTUAL_WIDTH / 2,
      VIRTUAL_HEIGHT / 2,
      VIRTUAL_HEIGHT * 0.45,
      VIRTUAL_WIDTH / 2,
      VIRTUAL_HEIGHT / 2,
      VIRTUAL_WIDTH * 0.65,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8,5,6,0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
  }

  canvasPointToVirtual(clientX: number, clientY: number): { vx: number; vy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const vx = ((clientX - rect.left) / Math.max(1, rect.width)) * VIRTUAL_WIDTH;
    const vy = ((clientY - rect.top) / Math.max(1, rect.height)) * VIRTUAL_HEIGHT;
    return { vx, vy };
  }

  pickAgentAt(sim: OfficeSimulation, vx: number, vy: number): string | null {
    // Prefer direct character hit box
    const actors = Array.from(sim.actors.values()).sort((a, b) => b.y - a.y);
    for (const actor of actors) {
      if (vx >= actor.x - 10 && vx <= actor.x + 10 && vy >= actor.y - 28 && vy <= actor.y + 4) {
        return actor.state.id;
      }
    }
    // Fallback: desk hit box
    for (const actor of actors) {
      const dx = actor.desk.tx * TILE_SIZE;
      const dy = actor.desk.ty * TILE_SIZE;
      if (vx >= dx - 2 && vx <= dx + 34 && vy >= dy - 8 && vy <= dy + 18) {
        return actor.state.id;
      }
    }
    return null;
  }
}
