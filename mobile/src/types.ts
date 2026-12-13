export type DetectionMode = "value_changed" | "new_items";

export interface MonitorFieldInput {
  name: string;
  xpath: string;
  mode: DetectionMode;
}

export interface MonitorField extends MonitorFieldInput {
  id: number;
  last_value: string | null;
  seen_items: string[];
  updated_at: string;
}

export interface Monitor {
  id: number;
  name: string;
  url: string;
  interval_seconds: number;
  use_playwright: boolean;
  detect_queue: boolean;
  queue_state: string;
  queue_provider: string | null;
  custom_headers: Record<string, string> | null;
  is_active: boolean;
  last_checked_at: string | null;
  last_latency_ms: number | null;
  last_status: string;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  fields: MonitorField[];
}

export interface MonitorCreatePayload {
  name: string;
  url: string;
  interval_seconds: number;
  use_playwright: boolean;
  detect_queue: boolean;
  is_active: boolean;
  fields: MonitorFieldInput[];
}

export interface MonitorRun {
  id: number;
  monitor_id: number;
  checked_at: string;
  status: string;
  http_status: number | null;
  latency_ms: number | null;
  queue_detected: boolean;
  queue_provider: string | null;
  queue_details: string | null;
  changes: Array<{
    field_name: string;
    mode: DetectionMode;
    old_value?: string;
    new_value?: string;
    added_items?: string[];
  }>;
  error_message: string | null;
}

export interface AlertItem {
  id: number;
  monitor_id: number;
  monitor_name: string;
  alert_type: string;
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
  is_read: boolean;
  push_sent: boolean;
  push_error: string | null;
  created_at: string;
}

export interface PlaygroundResponse {
  url: string;
  final_url: string;
  http_status: number | null;
  latency_ms: number;
  queue: {
    detected: boolean;
    provider: string | null;
    confidence: string;
    reason: string | null;
  };
  fields: Array<{
    name: string;
    xpath: string;
    matches: string[];
    count: number;
    error: string | null;
  }>;
  error: string | null;
}
