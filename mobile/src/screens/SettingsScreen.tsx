import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { api } from "../api/client";
import { registerForPushNotifications } from "../notifications/push";
import { loadSettings, saveSettings } from "../storage/settings";
import { colors } from "../theme";

export function SettingsScreen() {
  const [serverUrl, setServerUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<string>("Not checked");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadSettings().then((s) => {
      setServerUrl(s.serverUrl);
      setApiKey(s.apiKey);
    });
  }, []);

  const handleSaveAndTest = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await saveSettings({ serverUrl, apiKey });
      const health = await api.health();
      setStatusMsg(`Connected to backend (${health.status})`);
      const pushRes = await registerForPushNotifications();
      setPushToken(pushRes.token);
      setPushStatus(
        pushRes.registeredWithBackend
          ? "Registered with backend"
          : pushRes.error || "Not registered"
      );
    } catch (err) {
      setStatusMsg(
        `Connection failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTestPush = async () => {
    setBusy(true);
    try {
      const res = await api.sendTestPush();
      setStatusMsg(
        res.sent
          ? `Test push sent to ${res.device_count} device(s).`
          : `Push not sent: ${res.error || "No devices registered"}`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Backend Server URL</Text>
      <TextInput
        style={styles.input}
        placeholder="http://192.168.1.50:8000"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        value={serverUrl}
        onChangeText={setServerUrl}
      />

      <Text style={styles.label}>API Key (Optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="Leave blank if not configured"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        value={apiKey}
        onChangeText={setApiKey}
      />

      <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveAndTest} disabled={busy}>
        {busy ? (
          <ActivityIndicator color="#090d16" />
        ) : (
          <Text style={styles.primaryBtnText}>Save & Test Connection</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.secondaryBtn} onPress={handleTestPush} disabled={busy}>
        <Text style={styles.secondaryBtnText}>Send Test Push Notification</Text>
      </TouchableOpacity>

      {statusMsg ? (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>{statusMsg}</Text>
        </View>
      ) : null}

      <View style={styles.infoBox}>
        <Text style={styles.infoTitle}>Mobile Push Status</Text>
        <Text style={styles.infoText}>{pushStatus}</Text>
        {pushToken ? <Text style={styles.tokenText}>{pushToken}</Text> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: "600", marginBottom: 6, marginTop: 10 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 16,
  },
  primaryBtnText: { color: "#090d16", fontSize: 15, fontWeight: "800" },
  secondaryBtn: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryBtnText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  infoBox: {
    marginTop: 16,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoTitle: { color: colors.text, fontSize: 14, fontWeight: "700", marginBottom: 4 },
  infoText: { color: colors.textMuted, fontSize: 13 },
  tokenText: { color: colors.primary, fontSize: 11, fontFamily: "monospace", marginTop: 6 },
});
