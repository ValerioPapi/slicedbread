// Project state in the editor: applies changes locally right away, sends them in
// order to the service and takes in the ones made elsewhere (MCP agent).

import { useSyncExternalStore } from 'react';
import { t } from '../shared/i18n.ts';
import { errorText } from '../shared/messages.ts';
import type { Project } from '../shared/model.ts';
import { Op, OpError, applyOps } from '../shared/ops.ts';
import { routeOps } from '../shared/resolve.ts';
import { ApiError, api } from './api.ts';

interface HistoryEntry {
  undo: Op[];
  redo: Op[];
  /** Service revision after the last time this entry was applied. */
  rev: number;
  key?: string;
  at: number;
}

interface Batch {
  ops: Op[];
  base: () => number | undefined;
  entry?: HistoryEntry;
  key?: string;
}

export interface Snapshot {
  project: Project;
  canUndo: boolean;
  canRedo: boolean;
  saving: boolean;
  online: boolean;
}

type ToastKind = 'info' | 'error' | 'success';
export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

let toastSeq = 0;
let toasts: Toast[] = [];
const toastListeners = new Set<() => void>();
export function toast(text: string, kind: ToastKind = 'info'): void {
  const item = { id: ++toastSeq, kind, text };
  toasts = [...toasts, item];
  toastListeners.forEach((l) => l());
  setTimeout(() => {
    toasts = toasts.filter((x) => x !== item);
    toastListeners.forEach((l) => l());
  }, kind === 'error' ? 7000 : 3800);
}
export function useToasts(): Toast[] {
  return useSyncExternalStore((l) => (toastListeners.add(l), () => toastListeners.delete(l)), () => toasts);
}

export class ProjectStore {
  private server: Project;
  private display: Project;
  private pending: Batch[] = [];
  private sending = false;
  /** State received from the service while a request was in flight. */
  private incoming: Project | null = null;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private listeners = new Set<() => void>();
  private snapshot: Snapshot;
  private source: EventSource | null = null;
  private online = true;
  /**
   * Language shown in the editor: positions and sizes come from the view of that
   * language and must be translated (see routeOps). With `local` they stay only there.
   */
  private layout = { locale: '', local: false };

  constructor(project: Project) {
    this.server = project;
    this.display = project;
    this.snapshot = this.makeSnapshot();
  }

  get id(): string {
    return this.server.id;
  }

  connect(): void {
    this.source = new EventSource(`/api/projects/${this.server.id}/events`);
    this.source.onmessage = (e) => {
      const data = JSON.parse(e.data) as { project: Project };
      this.setOnline(true);
      this.adopt(data.project);
    };
    this.source.onerror = () => this.setOnline(false);
  }

  disconnect(): void {
    this.source?.close();
    this.source = null;
  }

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  setLayoutContext(locale: string, local: boolean): void {
    this.layout = { locale, local };
  }

  private makeSnapshot(): Snapshot {
    return {
      project: this.display,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      saving: this.pending.length > 0,
      online: this.online,
    };
  }

  private emit(): void {
    this.snapshot = this.makeSnapshot();
    this.listeners.forEach((l) => l());
  }

  private setOnline(v: boolean): void {
    if (this.online === v) return;
    this.online = v;
    this.emit();
  }

  /** Takes in a state received from the service. */
  adopt(project: Project): void {
    if (project.revision <= this.server.revision) return;
    // During a request the incoming state may already contain those operations:
    // applying them again would fail (an element added twice) and the undo step
    // would be lost. Wait for the response.
    if (this.sending) {
      if (!this.incoming || project.revision > this.incoming.revision) this.incoming = project;
      return;
    }
    this.server = project;
    this.rebase();
  }

  private takeIncoming(): void {
    if (this.incoming && this.incoming.revision > this.server.revision) this.server = this.incoming;
    this.incoming = null;
  }

  private rebase(): void {
    let current = this.server;
    const kept: Batch[] = [];
    for (const batch of this.pending) {
      try {
        current = applyOps(current, batch.ops).project;
        kept.push(batch);
      } catch {
        // superseded by a change that came from the service
        if (batch.entry) this.forget(batch.entry);
      }
    }
    this.pending = kept;
    this.display = current;
    this.emit();
  }

  private forget(entry: HistoryEntry): void {
    this.undoStack = this.undoStack.filter((e) => e !== entry);
    this.redoStack = this.redoStack.filter((e) => e !== entry);
  }

  /**
   * Applies operations. `key` merges consecutive changes of the same kind (typing,
   * moves with the arrow keys) into a single undo step.
   */
  /** @param options.raw the operations are already on the shared layout: no translation from the language view. */
  commit(ops: Op[], options: { undoable?: boolean; key?: string; raw?: boolean } = {}): boolean {
    if (ops.length === 0) return true;
    let result;
    try {
      if (!options.raw && this.layout.locale) ops = routeOps(this.display, this.layout.locale, this.layout.local, ops);
      if (ops.length === 0) return true;
      result = applyOps(this.display, ops);
    } catch (e) {
      // The operation messages are in Italian: the ones with a translation are shown in the interface language.
      toast(e instanceof OpError ? errorText(e.message) : t('Operation failed'), 'error');
      return false;
    }
    this.display = result.project;
    let entry: HistoryEntry | undefined;
    if (options.undoable !== false) {
      const last = this.undoStack[this.undoStack.length - 1];
      const now = Date.now();
      if (options.key && last?.key === options.key && now - last.at < 1500) {
        last.redo = [...last.redo, ...ops];
        last.at = now;
        entry = last;
      } else {
        entry = { undo: result.inverse, redo: ops, rev: 0, key: options.key, at: now };
        this.undoStack.push(entry);
        if (this.undoStack.length > 200) this.undoStack.shift();
      }
      this.redoStack = [];
    }
    const base = this.server.revision;
    this.enqueue({ ops, base: () => base, entry, key: options.key });
    return true;
  }

  private enqueue(batch: Batch): void {
    const tail = this.pending[this.pending.length - 1];
    const tailInFlight = this.sending && this.pending.length === 1;
    if (batch.key && tail && tail.key === batch.key && tail.entry === batch.entry && !tailInFlight) tail.ops = [...tail.ops, ...batch.ops];
    else this.pending.push(batch);
    this.emit();
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      while (this.pending.length > 0) {
        const batch = this.pending[0];
        try {
          const res = await api.ops(this.server.id, batch.ops, batch.base());
          this.pending = this.pending.filter((b) => b !== batch);
          if (batch.entry) batch.entry.rev = res.project.revision;
          if (res.project.revision > this.server.revision) this.server = res.project;
          this.takeIncoming();
          this.rebase();
        } catch (e) {
          const err = e as ApiError;
          for (const b of this.pending) if (b.entry) this.forget(b.entry);
          this.pending = [];
          if (err.status === 409 && err.body.project) {
            this.server = err.body.project as Project;
            toast(t('Change not applied: the same element was changed in the meantime from another interface. The state is up to date.'), 'error');
          } else {
            toast(err.message || t('Couldn’t save'), 'error');
            try {
              this.server = await api.getProject(this.server.id);
            } catch {
              this.setOnline(false);
            }
          }
          this.takeIncoming();
          this.rebase();
        }
      }
    } finally {
      this.sending = false;
      this.emit();
    }
  }

  undo(): void {
    const entry = this.undoStack.pop();
    if (!entry) return;
    try {
      this.display = applyOps(this.display, entry.undo).project;
    } catch {
      toast(t('Can’t undo anymore: the project has changed.'), 'error');
      this.emit();
      return;
    }
    this.redoStack.push(entry);
    this.enqueue({ ops: entry.undo, base: () => entry.rev || undefined, entry });
  }

  redo(): void {
    const entry = this.redoStack.pop();
    if (!entry) return;
    try {
      this.display = applyOps(this.display, entry.redo).project;
    } catch {
      toast(t('Can’t redo anymore: the project has changed.'), 'error');
      this.emit();
      return;
    }
    this.undoStack.push(entry);
    this.enqueue({ ops: entry.redo, base: () => entry.rev || undefined, entry });
  }
}

export function useProject(store: ProjectStore): Snapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
