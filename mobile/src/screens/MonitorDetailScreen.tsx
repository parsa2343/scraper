import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { api } from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { colors } from "../theme";
import { Monitor, MonitorRun } from "../types";

export function MonitorDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const monitorId: number = route.params.monitorId;
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [runs, setRuns] = useState<MonitorRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, r] = await Promise.all([
        api.getMonitor(monitorId),
        api.getMonitorRuns(monitorId),
      ]);
      setMonitor(m);
      setRuns(r);
    } finally {
      setLoading(false);
    }
  }, [monitorId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleCheckNow = async () => {
    setChecking(true);
    try {
      await api.checkMonitorNow(monitorId);
      await load();
    } finally {
      setChecking(false);
    }
  };

  const handleDelete = () => {
    Alert.alert("Delete Monitor", "Remove this monitor and all its history?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await api.deleteMonitor(monitorId);
          navigation.goBack();
        },
      },
    ]);
  };

  if (loading || !monitor) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>{monitor.name}</Text>
          <StatusBadge
            status={monitor.is_active ? monitor.last_status : "paused"}
            queueState={monitor.is_active ? monitor.queue_state : undefined}
          />
        </View>
        <Text style={styles.url}>{monitor.url}</Text>
        <Text style={styles.meta}>
          Every {monitor.interval_seconds}s • {monitor.use_playwright ? "Playwright" : "HTTP/2 Fast"}
          {monitor.last_latency_ms !== null ? ` • ${monitor.last_latency_ms}ms` : ""}
        </Text>

        {monitor.queue_state === "queued" ? (
          <View style={styles.queueBanner}>
            <Ionicons name="hourglass-outline" size={18} color={colors.purple} />
            <Text style={styles.queueText}>
              Queue Active ({monitor.queue_provider || "waiting room"})
            </Text>
          </View>
        ) : null}

        {monitor.last_error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{monitor.last_error}</Text>
          </View>
        ) : null}

        <View style={styles.btnRow}>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleCheckNow}
            disabled={checking || !monitor.is_active}
          >
            {checking ? (
              <ActivityIndicator size="small" color="#090d16" />
            ) : (
              <Text style={styles.primaryBtnText}>Check Now</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate("MonitorForm", { monitor })}
          >
            <Text style={styles.secondaryBtnText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.dangerBtn} onPress={handleDelete}>
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Tracked XPath Fields</Text>
      {monitor.fields.map((f) => (
        <View key={f.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.fieldName}>{f.name}</Text>
            <Text style={styles.modeTag}>
              {f.mode === "new_items" ? "New Items" : "Value Changed"}
            </Text>
          </View>
          <Text style={styles.xpath}>{f.xpath}</Text>
          <Text style={styles.snapshot}>
            Latest: {f.last_value || "(waiting for first check)"}
          </Text>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Recent Runs & Diffs</Text>
      {runs.map((run) => (
        <View key={run.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <StatusBadge status={run.status} queueState={run.queue_detected ? "queued" : undefined} />
            <Text style={styles.meta}>
              {new Date(run.checked_at).toLocaleTimeString()} • {run.latency_ms ?? "-"}ms
            </Text>
          </View>
          {run.queue_details ? (
            <Text style={styles.queueDetail}>{run.queue_details}</Text>
          ) : null}
          {run.changes.map((c, idx) => (
            <Text key={idx} style={styles.changeText}>
              {c.mode === "new_items"
                ? `${c.field_name}: +${c.added_items?.length || 0} new (${(c.added_items || []).slice(0, 3).join(", ")})`
                : `${c.field_name}: "${c.old_value}" → "${c.new_value}"`}
            </Text>
          ))}
          {run.error_message ? (
            <Text style={styles.errorText}>{run.error_message}</Text>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40 },
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  title: { color: colors.text, fontSize: 18, fontWeight: "700", flex: 1 },
  url: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  queueBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "rgba(168, 85, 247, 0.15)",
  },
  queueText: { color: colors.purple, fontWeight: "700", fontSize: 13 },
  errorBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
  },
  errorText: { color: colors.danger, fontSize: 12, marginTop: 4 },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  primaryBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  primaryBtnText: { color: "#090d16", fontWeight: "700" },
  secondaryBtn: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: "center",
  },
  secondaryBtnText: { color: colors.text, fontWeight: "600" },
  dangerBtn: {
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: "700", marginTop: 20, marginBottom: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  fieldName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  modeTag: { color: colors.primary, fontSize: 11, fontWeight: "700" },
  xpath: { color: colors.textMuted, fontSize: 12, fontFamily: "monospace", marginTop: 4 },
  snapshot: { color: colors.text, fontSize: 13, marginTop: 6 },
  queueDetail: { color: colors.purple, fontSize: 12, marginTop: 6 },
  changeText: { color: colors.primary, fontSize: 13, marginTop: 6 },
});
