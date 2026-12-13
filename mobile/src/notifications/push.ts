import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { api } from "../api/client";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export interface PushRegistrationResult {
  token: string | null;
  registeredWithBackend: boolean;
  error?: string;
}

export async function registerForPushNotifications(): Promise<PushRegistrationResult> {
  if (Platform.OS === "web") {
    return {
      token: null,
      registeredWithBackend: false,
      error: "OS push notifications require the iOS or Android app.",
    };
  }

  if (!Device.isDevice) {
    return {
      token: null,
      registeredWithBackend: false,
      error: "Push notifications require a physical iOS or Android device.",
    };
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Instant Scraper Alerts",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#38bdf8",
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") {
    return {
      token: null,
      registeredWithBackend: false,
      error: "Notification permission was denied.",
    };
  }

  try {
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const tokenResp = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenResp.data;

    try {
      await api.registerDevice({
        expo_push_token: token,
        device_name: Device.deviceName || Device.modelName || "Mobile Device",
        platform: Platform.OS,
      });
      return { token, registeredWithBackend: true };
    } catch (err) {
      return {
        token,
        registeredWithBackend: false,
        error: `Got token, but failed to register with server: ${
          err instanceof Error ? err.message : String(err)
        }`,
      };
    }
  } catch (err) {
    return {
      token: null,
      registeredWithBackend: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
