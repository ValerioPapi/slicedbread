import type { Issue } from '../shared/checks.ts';
import { t } from '../shared/i18n.ts';
import { errorText } from '../shared/messages.ts';
import type { Project } from '../shared/model.ts';
import type { Op } from '../shared/ops.ts';

export const CLIENT_ID = `editor-${Math.random().toString(36).slice(2, 10)}`;

export class ApiError extends Error {
  constructor(public status: number, message: string, public body: Record<string, unknown> = {}) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown, raw?: Blob | ArrayBuffer): Promise<T> {
  const headers: Record<string, string> = { 'x-studio-client': CLIENT_ID };
  let payload: BodyInit | undefined;
  if (raw) {
    payload = raw;
    headers['content-type'] = 'application/octet-stream';
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    headers['content-type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, t('Local service unreachable. Is it still running?'));
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  // The service errors arrive in Italian: the known ones have a translation (shared/locales/errors.ts and shell.ts).
  if (!res.ok) throw new ApiError(res.status, data.error !== undefined ? errorText(String(data.error)) : t('Error {status}', { status: String(res.status) }), data);
  return data as T;
}

export interface ProjectSummary {
  id: string;
  name: string;
  locales: string[];
  frames: number;
  updatedAt: string;
  format: string;
  sourceLocale: string;
  /** Template saved by the user: it does not appear among the projects. */
  template?: boolean;
  /** Width over height of the whole composition: the thumbnail has these proportions. */
  aspect: number;
  /** Solid background color, shown until the thumbnail arrives. */
  tint: string;
  /** Key of the current thumbnail: it changes when the project changes. */
  thumb: string;
}

export interface CheckReport {
  ok: boolean;
  revision: number;
  errors: number;
  warnings: number;
  issues: Issue[];
}

export interface ExportResult extends CheckReport {
  exported: boolean;
  draft: boolean;
  folder?: string;
  zip?: string;
  files: { locale: string; format: string; file: string; width: number; height: number }[];
  message: string;
}

export interface SimDevice {
  udid: string;
  name: string;
  runtime: string;
}

const enc = encodeURIComponent;

export const api = {
  listProjects: () => request<ProjectSummary[]>('GET', '/api/projects'),
  createProject: (body: { name: string; format: string; sourceLocale: string; locales: string[]; template: string; lang: string }) => request<Project>('POST', '/api/projects', body),
  saveAsTemplate: (id: string, name: string) => request<{ id: string; name: string }>('POST', `/api/projects/${id}/template`, { name }),
  deleteProject: (id: string) => request<{ ok: true }>('DELETE', `/api/projects/${id}`),
  getProject: (id: string) => request<Project>('GET', `/api/projects/${id}`),
  ops: (id: string, ops: Op[], baseRevision?: number) => request<{ project: Project; inverse: Op[] }>('POST', `/api/projects/${id}/ops`, { ops, baseRevision }),
  setCapture: (id: string, locale: string, scene: string, file: Blob, source?: string) =>
    request<{ project: Project }>('PUT', `/api/projects/${id}/captures/${enc(locale)}/${enc(scene)}?addScene=1${source ? `&source=${enc(source)}` : ''}`, undefined, file),
  removeCapture: (id: string, locale: string, scene: string) => request<{ project: Project }>('DELETE', `/api/projects/${id}/captures/${enc(locale)}/${enc(scene)}`),
  importFolder: (id: string, folder: string, addLocales: boolean) =>
    request<{ imported: { locale: string; scene: string; file: string }[]; skipped: { file: string; reason: string }[] }>('POST', `/api/projects/${id}/captures/import-folder`, { folder, addLocales }),
  simulators: () => request<SimDevice[]>('GET', '/api/simulators'),
  captureSimulator: (id: string, locale: string, scene: string, udid?: string) =>
    request<{ project: Project; device: SimDevice }>('POST', `/api/projects/${id}/captures/simulator`, { locale, scene, udid }),
  uploadAsset: (id: string, file: File) => request<{ file: string }>('POST', `/api/projects/${id}/assets?name=${enc(file.name)}`, undefined, file),
  /** Cuts out with Vision an image already in the project: new transparent PNG cropped to the subject. */
  liftAsset: (id: string, file: string) => request<{ file: string; width: number; height: number }>('POST', `/api/projects/${id}/assets/lift`, { file }),
  uploadFont: (id: string, file: File) => request<{ project: Project }>('POST', `/api/projects/${id}/fonts?name=${enc(file.name)}`, undefined, file),
  check: (id: string) => request<CheckReport>('POST', `/api/projects/${id}/check`, {}),
  exportProject: (id: string, draft: boolean) => request<ExportResult>('POST', `/api/projects/${id}/export`, { draft }),
  reveal: (id: string, path: string) => request<{ ok: true }>('POST', `/api/projects/${id}/reveal`, { path }),
};
