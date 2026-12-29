import { RetroAudio } from './audio';
import { OfficeHud } from './hud';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from './officeMap';
import { ACTIVITY_COLORS } from './palette';
import { OfficeRenderer } from './renderer';
import { OfficeSimulation } from './simulation';
import './styles.css';
import type { OfficeSnapshot } from './types';

const ZOOM_LEVELS = ['fit', 2, 3] as const;
type ZoomSetting = (typeof ZOOM_LEVELS)[number];

const canvas = document.getElementById('office-canvas') as HTMLCanvasElement;
const labelLayer = document.getElementById('label-layer') as HTMLElement;
const badgeNodes = new Map<string, { root: HTMLElement; dot: HTMLElement; text: HTMLElement }>();
const frameEl = document.getElementById('canvas-frame') as HTMLElement;
const workspaceEl = document.getElementById('workspace') as HTMLElement;
const btnMode = document.getElementById('btn-mode') as HTMLButtonElement;
const btnZoom = document.getElementById('btn-zoom') as HTMLButtonElement;
const btnLabels = document.getElementById('btn-labels') as HTMLButtonElement;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
const btnPanel = document.getElementById('btn-panel') as HTMLButtonElement;

const sim = new OfficeSimulation();
const renderer = new OfficeRenderer(canvas);
const audio = new RetroAudio();

let snapshot: OfficeSnapshot | null = null;
let selectedId: string | null = null;
let hoveredId: string | null = null;
let showLabels = true;
let panelOpen = true;
let zoomIdx = 0;
let es: EventSource | null = null;
let reconnectTimer: number | null = null;

const hud = new OfficeHud((id) => {
  selectedId = id;
  if (snapshot) hud.render(snapshot, selectedId);
});

function applyZoom() {
  const mode: ZoomSetting = ZOOM_LEVELS[zoomIdx] ?? 'fit';
  btnZoom.textContent = mode === 'fit' ? 'Fit' : `${mode}x`;
  if (mode === 'fit') {
    const parent = frameEl.parentElement;
    if (!parent) return;
    const availW = Math.max(VIRTUAL_WIDTH, parent.clientWidth - 40);
    const availH = Math.max(VIRTUAL_HEIGHT, parent.clientHeight - 64);
    const scale = Math.max(1, Math.min(availW / VIRTUAL_WIDTH, availH / VIRTUAL_HEIGHT));
    const displayW = Math.floor(VIRTUAL_WIDTH * scale);
    const displayH = Math.floor(VIRTUAL_HEIGHT * scale);
    canvas.style.width = `${displayW}px`;
    canvas.style.height = `${displayH}px`;
  } else {
    canvas.style.width = `${VIRTUAL_WIDTH * mode}px`;
    canvas.style.height = `${VIRTUAL_HEIGHT * mode}px`;
  }
}

function applySnapshot(next: OfficeSnapshot) {
  snapshot = next;
  const events = sim.syncSnapshot(next);
  if (events.newlyErrored.length > 0) audio.playError();
  else if (events.newlyDone.length > 0) audio.playDone();
  if (selectedId && !next.agents.some((a) => a.id === selectedId)) {
    selectedId = next.agents[0]?.id ?? null;
  }
  if (!selectedId && next.agents.length > 0) {
    selectedId = next.agents[0]!.id;
  }
  hud.render(next, selectedId);
}

async function fetchInitial() {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (res.ok) {
      applySnapshot((await res.json()) as OfficeSnapshot);
    }
  } catch {
    hud.setConnection('offline');
  }
}

function connectStream() {
  if (es) es.close();
  es = new EventSource('/api/events');
  es.onmessage = (ev) => {
    try {
      applySnapshot(JSON.parse(ev.data) as OfficeSnapshot);
    } catch {
      // ignore malformed frame
    }
  };
  es.onerror = () => {
    hud.setConnection('offline');
    if (es) {
      es.close();
      es = null;
    }
    if (reconnectTimer === null) {
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connectStream();
      }, 2500);
    }
  };
}

async function toggleMode() {
  const nextMode = snapshot?.mode === 'demo' ? 'live' : 'demo';
  try {
    const res = await fetch('/api/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: nextMode }),
    });
    if (res.ok) {
      applySnapshot((await res.json()) as OfficeSnapshot);
    }
  } catch {
    hud.setConnection('offline');
  }
}

btnMode.addEventListener('click', () => {
  void toggleMode();
});

btnZoom.addEventListener('click', () => {
  zoomIdx = (zoomIdx + 1) % ZOOM_LEVELS.length;
  applyZoom();
});

btnLabels.addEventListener('click', () => {
  showLabels = !showLabels;
  btnLabels.setAttribute('aria-pressed', String(showLabels));
});

btnSound.addEventListener('click', () => {
  const on = audio.toggle();
  btnSound.textContent = on ? 'Audio On' : 'Muted';
  btnSound.setAttribute('aria-pressed', String(on));
});

btnPanel.addEventListener('click', () => {
  panelOpen = !panelOpen;
  workspaceEl.classList.toggle('panel-closed', !panelOpen);
  btnPanel.setAttribute('aria-expanded', String(panelOpen));
  window.requestAnimationFrame(applyZoom);
});

canvas.addEventListener('pointermove', (ev) => {
  const { vx, vy } = renderer.canvasPointToVirtual(ev.clientX, ev.clientY);
  hoveredId = renderer.pickAgentAt(sim, vx, vy);
  canvas.style.cursor = hoveredId ? 'pointer' : 'default';
});

canvas.addEventListener('pointerleave', () => {
  hoveredId = null;
});

canvas.addEventListener('click', (ev) => {
  const { vx, vy } = renderer.canvasPointToVirtual(ev.clientX, ev.clientY);
  const picked = renderer.pickAgentAt(sim, vx, vy);
  if (picked) {
    selectedId = picked;
    if (snapshot) hud.render(snapshot, selectedId);
  }
});

window.addEventListener('keydown', (ev) => {
  const tag = (ev.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (ev.key === 'd' || ev.key === 'D') {
    void toggleMode();
  } else if (ev.key === 'm' || ev.key === 'M') {
    btnSound.click();
  } else if (ev.key === 'Escape') {
    selectedId = null;
    if (snapshot) hud.render(snapshot, null);
  } else if (ev.key >= '1' && ev.key <= '6' && snapshot) {
    const agent = snapshot.agents[Number(ev.key) - 1];
    if (agent) {
      selectedId = agent.id;
      hud.render(snapshot, selectedId);
    }
  }
});

window.addEventListener('resize', applyZoom);

function syncOverlayLabels() {
  if (!showLabels) {
    labelLayer.hidden = true;
    return;
  }
  labelLayer.hidden = false;
  const activeIds = new Set<string>();
  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  const sorted = Array.from(sim.actors.values()).sort((a, b) => {
    if (a.state.id === selectedId) return -1;
    if (b.state.id === selectedId) return 1;
    return a.y - b.y;
  });

  for (const actor of sorted) {
    const id = actor.state.id;
    activeIds.add(id);
    let node = badgeNodes.get(id);
    if (!node) {
      const root = document.createElement('div');
      root.className = 'agent-badge';
      const dot = document.createElement('span');
      dot.className = 'badge-dot';
      const text = document.createElement('span');
      root.append(dot, text);
      labelLayer.appendChild(root);
      node = { root, dot, text };
      badgeNodes.set(id, node);
    }

    const label = actor.state.name.length > 16 ? actor.state.name.slice(0, 15) + '.' : actor.state.name;
    if (node.text.textContent !== label) node.text.textContent = label;
    node.dot.style.background = ACTIVITY_COLORS[actor.state.activity];
    node.root.classList.toggle('selected', id === selectedId);

    // Anchor crisp label BELOW the character feet so dual CRT monitors remain unobstructed
    const estW = Math.min(70, label.length * 3.6 + 12);
    const leftPct = Math.max(8, Math.min(92, (actor.x / VIRTUAL_WIDTH) * 100));
    let vy = Math.min(VIRTUAL_HEIGHT - 16, actor.y + 3);
    for (let t = 0; t < 3; t++) {
      const clash = placed.some(
        (p) => Math.abs(actor.x - p.x) < (estW + p.w) * 0.45 && Math.abs(vy - p.y) < 12,
      );
      if (!clash) break;
      vy = Math.min(VIRTUAL_HEIGHT - 16, vy + 11);
    }
    placed.push({ x: actor.x, y: vy, w: estW, h: 11 });
    node.root.style.left = `${leftPct.toFixed(2)}%`;
    node.root.style.top = `${((vy / VIRTUAL_HEIGHT) * 100).toFixed(2)}%`;
  }

  for (const [id, node] of Array.from(badgeNodes.entries())) {
    if (!activeIds.has(id)) {
      node.root.remove();
      badgeNodes.delete(id);
    }
  }
}

// 60 FPS studio loop
let lastFrame = performance.now();
function loop(now: number) {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  sim.step(dt);
  renderer.render(sim, { selectedId, hoveredId });
  syncOverlayLabels();
  window.requestAnimationFrame(loop);
}

applyZoom();
void fetchInitial();
connectStream();
window.requestAnimationFrame(loop);
