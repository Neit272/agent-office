import {
  DESK_SLOTS,
  findPath,
  LOUNGE_SPOTS,
  RESEARCH_SPOTS,
  tileToWorldCenter,
  worldToTile,
  type AnchorSpot,
  type DeskSlot,
  type TilePos,
} from './officeMap';
import type { AgentState, OfficeSnapshot } from './types';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface OfficeActor {
  state: AgentState;
  desk: DeskSlot;
  x: number;
  y: number;
  path: TilePos[];
  targetTile: TilePos;
  walking: boolean;
}

export class OfficeSimulation {
  actors = new Map<string, OfficeActor>();
  particles: Particle[] = [];
  time = 0;
  private spawnTimer = 0;

  syncSnapshot(snap: OfficeSnapshot): { newlyDone: string[]; newlyErrored: string[] } {
    const newlyDone: string[] = [];
    const newlyErrored: string[] = [];
    const seen = new Set<string>();

    const engDesks = DESK_SLOTS.filter((d) => d.zone === 'engineering');
    const ocDesks = DESK_SLOTS.filter((d) => d.zone === 'opencode');
    const usedDesks = new Set<string>();

    // Preserve existing desk assignments first
    for (const a of snap.agents) {
      const existing = this.actors.get(a.id);
      if (existing) usedDesks.add(existing.desk.id);
    }

    const pickDesk = (agent: AgentState): DeskSlot => {
      const existing = this.actors.get(agent.id);
      if (existing) return existing.desk;
      const pool = agent.source === 'opencode' ? [...ocDesks, ...engDesks] : [...engDesks, ...ocDesks];
      for (const d of pool) {
        if (!usedDesks.has(d.id)) {
          usedDesks.add(d.id);
          return d;
        }
      }
      return pool[0]!;
    };

    const usedIdle = new Set<string>();
    const pickSpot = (pool: AnchorSpot[], fallbackIdx: number): TilePos => {
      for (let offset = 0; offset < pool.length; offset++) {
        const s = pool[(fallbackIdx + offset) % pool.length]!;
        const k = `${s.tx},${s.ty}`;
        if (!usedIdle.has(k)) {
          usedIdle.add(k);
          return { tx: s.tx, ty: s.ty };
        }
      }
      const s = pool[fallbackIdx % pool.length]!;
      return { tx: s.tx, ty: s.ty };
    };

    snap.agents.forEach((agent, idx) => {
      seen.add(agent.id);
      const desk = pickDesk(agent);
      const goal = this._pickGoalTile(agent, desk, idx, pickSpot);
      const existing = this.actors.get(agent.id);

      if (!existing) {
        const startPos = tileToWorldCenter(goal.tx, goal.ty);
        this.actors.set(agent.id, {
          state: agent,
          desk,
          x: startPos.x,
          y: startPos.y,
          path: [],
          targetTile: goal,
          walking: false,
        });
        return;
      }

      const prevAct = existing.state.activity;
      existing.state = agent;
      if (prevAct !== 'done' && agent.activity === 'done') {
        newlyDone.push(agent.id);
        this._spawnBurst(existing.x, existing.y - 22, '#55d999', 6);
      } else if (prevAct !== 'error' && agent.activity === 'error') {
        newlyErrored.push(agent.id);
        this._spawnBurst(existing.x, existing.y - 22, '#f26a73', 6);
      }

      if (existing.targetTile.tx !== goal.tx || existing.targetTile.ty !== goal.ty) {
        const curTile = worldToTile(existing.x, existing.y);
        existing.path = findPath(curTile, goal);
        existing.targetTile = goal;
      }
    });

    for (const id of Array.from(this.actors.keys())) {
      if (!seen.has(id)) {
        this.actors.delete(id);
      }
    }

    return { newlyDone, newlyErrored };
  }

  private _pickGoalTile(
    agent: AgentState,
    desk: DeskSlot,
    idx: number,
    pickSpot: (pool: AnchorSpot[], fallbackIdx: number) => TilePos,
  ): TilePos {
    if (agent.activity === 'coffee') {
      return pickSpot(LOUNGE_SPOTS, idx);
    }
    if (agent.activity === 'idle') {
      return pickSpot(LOUNGE_SPOTS, idx + 2);
    }
    if (agent.activity === 'searching' && agent.source !== 'opencode') {
      return pickSpot(RESEARCH_SPOTS, idx);
    }
    return { tx: desk.seatTx, ty: desk.seatTy };
  }

  private _spawnBurst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * 18,
        vy: Math.sin(angle) * 14 - 8,
        life: 0,
        maxLife: 0.75,
        color,
        size: 2,
      });
    }
  }

  step(rawDt: number) {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.time += dt;
    this.spawnTimer += dt;

    // Move characters smoothly along BFS paths
    const speed = 42; // virtual px/sec
    for (const actor of this.actors.values()) {
      const nextTile = actor.path[0];
      if (!nextTile) {
        actor.walking = false;
        continue;
      }
      actor.walking = true;
      const target = tileToWorldCenter(nextTile.tx, nextTile.ty);
      const dx = target.x - actor.x;
      const dy = target.y - actor.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = speed * dt;
      if (dist <= stepDist) {
        actor.x = target.x;
        actor.y = target.y;
        actor.path.shift();
      } else {
        actor.x += (dx / dist) * stepDist;
        actor.y += (dy / dist) * stepDist;
      }
    }

    // Ambient espresso steam & floating studio dust motes
    if (this.spawnTimer > 0.24) {
      this.spawnTimer = 0;
      this.particles.push({
        x: 50 + (Math.random() - 0.5) * 4,
        y: 189,
        vx: (Math.random() - 0.5) * 4,
        vy: -10 - Math.random() * 5,
        life: 0,
        maxLife: 1.5,
        color: 'rgba(242, 232, 216, 0.55)',
        size: 1,
      });
      if (this.particles.length < 48 && Math.random() < 0.45) {
        this.particles.push({
          x: 24 + Math.random() * 432,
          y: 52 + Math.random() * 190,
          vx: 3 + Math.random() * 2,
          vy: -1 + Math.random() * 2,
          life: 0,
          maxLife: 3.4,
          color: 'rgba(255, 224, 160, 0.26)',
          size: 1,
        });
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
}
