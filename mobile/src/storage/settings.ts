import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const SERVER_URL_KEY = "speedscraper_server_url";
const API_KEY_STORAGE_KEY = "speedscraper_api_key";

export interface AppSettings {
  serverUrl: string;
  apiKey: string;
}

export function getDefaultServerUrl(): string {
  if (Platform.OS === "android") {
    return "http://10.0.2.2:8000";
  }
  return "http://localhost:8000";
}

export async function loadSettings(): Promise<AppSettings> {
  const [serverUrl, apiKey] = await Promise.all([
    AsyncStorage.getItem(SERVER_URL_KEY),
    AsyncStorage.getItem(API_KEY_STORAGE_KEY),
  ]);
  return {
    serverUrl: (serverUrl || getDefaultServerUrl()).replace(/\/+$/, ""),
    apiKey: apiKey || "",
  };
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const normalized: AppSettings = {
    serverUrl: settings.serverUrl.trim().replace(/\/+$/, "") || getDefaultServerUrl(),
    apiKey: settings.apiKey.trim(),
  };
  await Promise.all([
    AsyncStorage.setItem(SERVER_URL_KEY, normalized.serverUrl),
    AsyncStorage.setItem(API_KEY_STORAGE_KEY, normalized.apiKey),
  ]);
  return normalized;
}
