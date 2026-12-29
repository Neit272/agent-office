import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_EVENTS_FILE = path.join(os.homedir(), '.cache', 'agent-office', 'events.ndjson');

/**
 * Incremental byte-offset tailer for ~/.cache/agent-office/events.ndjson.
 * Uses fs.watch when available plus a lightweight fallback poll.
 */
export class EventTailer {
  constructor(options = {}) {
    this.eventsFile = options.eventsFile || DEFAULT_EVENTS_FILE;
    this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
    this.pollMs = options.pollMs ?? 500;
    this.offset = 0;
    this.remainder = '';
    this.watcher = null;
    this.timer = null;
  }

  start({ readExisting = true } = {}) {
    if (!readExisting) {
      try {
        this.offset = fs.statSync(this.eventsFile).size;
      } catch {
        this.offset = 0;
      }
    } else {
      this.drain();
    }

    const dir = path.dirname(this.eventsFile);
    try {
      fs.mkdirSync(dir, { recursive: true });
      this.watcher = fs.watch(dir, { persistent: false }, (_ev, filename) => {
        if (!filename || filename === path.basename(this.eventsFile)) {
          this.drain();
        }
      });
      this.watcher.on('error', () => {
        // Fallback polling continues working
      });
    } catch {
      // Fallback polling only
    }

    this.timer = setInterval(() => this.drain(), this.pollMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  stop() {
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch {
        // ignore
      }
      this.watcher = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  drain() {
    let st;
    try {
      st = fs.statSync(this.eventsFile);
    } catch {
      return 0;
    }

    if (st.size < this.offset) {
      this.offset = 0;
      this.remainder = '';
    }
    if (st.size === this.offset) return 0;

    let fd;
    let chunk = '';
    try {
      fd = fs.openSync(this.eventsFile, 'r');
      const len = st.size - this.offset;
      const buf = Buffer.allocUnsafe(len);
      const bytesRead = fs.readSync(fd, buf, 0, len, this.offset);
      this.offset += bytesRead;
      chunk = this.remainder + buf.subarray(0, bytesRead).toString('utf8');
    } catch {
      return 0;
    } finally {
      if (fd !== undefined) {
        try {
          fs.closeSync(fd);
        } catch {
          // ignore
        }
      }
    }

    const parts = chunk.split('\n');
    this.remainder = parts.pop() ?? '';

    let count = 0;
    for (const rawLine of parts) {
      const line = rawLine.trim();
      if (!line) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      if (parsed && typeof parsed === 'object') {
        this.onEvent(parsed);
        count++;
      }
    }
    return count;
  }
}
