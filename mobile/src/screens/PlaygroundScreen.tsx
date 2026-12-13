import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { api } from "../api/client";
import { colors } from "../theme";
import { PlaygroundResponse } from "../types";

export function PlaygroundScreen({ navigation }: { navigation: any }) {
  const [url, setUrl] = useState("https://www.pokemoncenter.ca/en-ca/");
  const [xpath, setXpath] = useState("//h1/text() | //h2/text()");
  const [usePlaywright, setUsePlaywright] = useState(false);
  const [detectQueue, setDetectQueue] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PlaygroundResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runTest = async () => {
    setError(null);
    setLoading(true);
    try {
      const resp = await api.testPlayground({
        url: url.trim(),
        use_playwright: usePlaywright,
        detect_queue: detectQueue,
        fields: xpath.trim() ? [{ name: "Extracted Data", xpath: xpath.trim() }] : [],
      });
      setResult(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Target URL</Text>
      <TextInput
        style={styles.input}
        placeholder="https://example.com"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        value={url}
        onChangeText={setUrl}
      />

      <Text style={styles.label}>XPath Expression</Text>
      <TextInput
        style={[styles.input, { fontFamily: "monospace" }]}
        placeholder="//div[@class='product-title']/text()"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        value={xpath}
        onChangeText={setXpath}
      />

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Detect Queue / Waiting Room</Text>
        <Switch
          value={detectQueue}
          onValueChange={setDetectQueue}
          trackColor={{ false: colors.border, true: colors.primaryDark }}
          thumbColor={detectQueue ? colors.primary : colors.textMuted}
        />
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Use Playwright (JS Rendering)</Text>
        <Switch
          value={usePlaywright}
          onValueChange={setUsePlaywright}
          trackColor={{ false: colors.border, true: colors.primaryDark }}
          thumbColor={usePlaywright ? colors.primary : colors.textMuted}
        />
      </View>

      <TouchableOpacity style={styles.runBtn} onPress={runTest} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#090d16" />
        ) : (
          <Text style={styles.runBtnText}>Fetch & Extract Now</Text>
        )}
      </TouchableOpacity>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {result ? (
        <View style={styles.resultBox}>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>HTTP {result.http_status ?? "ERR"}</Text>
            <Text style={styles.metaText}>{result.latency_ms}ms</Text>
            <Text style={styles.metaText}>
              Queue: {result.queue.detected ? result.queue.provider : "None"}
            </Text>
          </View>

          {result.queue.detected ? (
            <View style={styles.queueAlert}>
              <Text style={styles.queueTitle}>Queue Detected ({result.queue.provider})</Text>
              <Text style={styles.queueReason}>{result.queue.reason}</Text>
            </View>
          ) : null}

          {result.error ? (
            <Text style={styles.errorText}>{result.error}</Text>
          ) : null}

          {result.fields.map((f, idx) => (
            <View key={idx} style={styles.fieldResult}>
              <Text style={styles.fieldHeader}>
                {f.name} ({f.count} match{f.count === 1 ? "" : "es"})
              </Text>
              {f.error ? <Text style={styles.errorText}>{f.error}</Text> : null}
              {f.matches.map((m, mIdx) => (
                <Text key={mIdx} style={styles.matchItem}>
                  • {m}
                </Text>
              ))}
            </View>
          ))}

          <TouchableOpacity
            style={styles.saveMonitorBtn}
            onPress={() =>
              navigation.navigate("MonitorForm", {
                prefillUrl: url.trim(),
                prefillPlaywright: usePlaywright,
                prefillQueue: detectQueue,
                prefillFields: xpath.trim()
                  ? [{ name: "Extracted Field", xpath: xpath.trim(), mode: "value_changed" }]
                  : [],
              })
            }
          >
            <Text style={styles.saveMonitorText}>Save as Scheduled Monitor</Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
    marginBottom: 8,
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 8,
  },
  switchLabel: { color: colors.text, fontSize: 14, fontWeight: "600" },
  runBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 14,
  },
  runBtnText: { color: "#090d16", fontSize: 15, fontWeight: "800" },
  errorBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
  },
  errorText: { color: colors.danger, fontSize: 13 },
  resultBox: {
    marginTop: 16,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 10 },
  metaText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  queueAlert: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: "rgba(168, 85, 247, 0.18)",
    marginBottom: 10,
  },
  queueTitle: { color: colors.purple, fontWeight: "700", fontSize: 13 },
  queueReason: { color: colors.text, fontSize: 12, marginTop: 3 },
  fieldResult: { marginTop: 8 },
  fieldHeader: { color: colors.primary, fontSize: 13, fontWeight: "700", marginBottom: 4 },
  matchItem: { color: colors.text, fontSize: 13, marginBottom: 3 },
  saveMonitorBtn: {
    marginTop: 14,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  saveMonitorText: { color: colors.primary, fontWeight: "700", fontSize: 14 },
});
