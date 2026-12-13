import { loadSettings } from "../storage/settings";
import {
  AlertItem,
  Monitor,
  MonitorCreatePayload,
  MonitorRun,
  PlaygroundResponse,
} from "../types";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const { serverUrl, apiKey } = await loadSettings();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };
  if (apiKey) {
    headers["X-API-Key"] = apiKey;
  }

  const res = await fetch(`${serverUrl}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text || res.statusText}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => request<{ status: string }>("/health"),

  listMonitors: () => request<Monitor[]>("/monitors"),
  getMonitor: (id: number) => request<Monitor>(`/monitors/${id}`),
  createMonitor: (payload: MonitorCreatePayload) =>
    request<Monitor>("/monitors", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateMonitor: (id: number, payload: Partial<MonitorCreatePayload>) =>
    request<Monitor>(`/monitors/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteMonitor: (id: number) =>
    request<void>(`/monitors/${id}`, { method: "DELETE" }),
  checkMonitorNow: (id: number) =>
    request<Monitor>(`/monitors/${id}/check`, { method: "POST" }),
  getMonitorRuns: (id: number) => request<MonitorRun[]>(`/monitors/${id}/runs`),

  testPlayground: (payload: {
    url: string;
    use_playwright: boolean;
    detect_queue: boolean;
    fields: Array<{ name: string; xpath: string }>;
  }) =>
    request<PlaygroundResponse>("/playground/test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listAlerts: () => request<AlertItem[]>("/alerts"),
  markAlertRead: (id: number) =>
    request<AlertItem>(`/alerts/${id}/read`, { method: "POST" }),
  markAllAlertsRead: () =>
    request<{ status: string }>("/alerts/read-all", { method: "POST" }),

  registerDevice: (payload: {
    expo_push_token: string;
    device_name?: string;
    platform?: string;
  }) =>
    request<{ id: number; expo_push_token: string }>("/devices/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  sendTestPush: () =>
    request<{ sent: boolean; device_count: number; error: string | null }>(
      "/devices/test-push",
      { method: "POST" }
    ),
};
