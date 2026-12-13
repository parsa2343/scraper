import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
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
import { Monitor } from "../types";

export function MonitorsScreen({ navigation }: { navigation: any }) {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await api.listMonitors();
      setMonitors(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleCheckNow = async (id: number) => {
    setCheckingId(id);
    try {
      const updated = await api.checkMonitorNow(id);
      setMonitors((prev) => prev.map((m) => (m.id === id ? updated : m)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCheckingId(null);
    }
  };

  const handleToggleActive = async (m: Monitor) => {
    try {
      const updated = await api.updateMonitor(m.id, { is_active: !m.is_active });
      setMonitors((prev) => prev.map((item) => (item.id === m.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => navigation.navigate("Settings")}>
            <Text style={styles.linkText}>Check Server Settings</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <FlatList
        data={monitors}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="pulse-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No monitors yet</Text>
            <Text style={styles.emptySub}>
              Add a website URL with XPaths or queue detection to get instant mobile alerts.
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => navigation.navigate("MonitorForm")}
            >
              <Text style={styles.primaryBtnText}>+ Add Monitor</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => navigation.navigate("MonitorDetail", { monitorId: item.id })}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle} numberOfLines={1}>
                {item.name}
              </Text>
              <StatusBadge
                status={item.is_active ? item.last_status : "paused"}
                queueState={item.is_active ? item.queue_state : undefined}
              />
            </View>

            <Text style={styles.url} numberOfLines={1}>
              {item.url}
            </Text>

            <View style={styles.metaRow}>
              <Text style={styles.metaText}>Every {item.interval_seconds}s</Text>
              <Text style={styles.metaText}>•</Text>
              <Text style={styles.metaText}>
                {item.fields.length} XPath{item.fields.length === 1 ? "" : "s"}
              </Text>
              {item.detect_queue ? (
                <>
                  <Text style={styles.metaText}>•</Text>
                  <Text style={styles.metaText}>Queue Watch</Text>
                </>
              ) : null}
              {item.last_latency_ms !== null ? (
                <>
                  <Text style={styles.metaText}>•</Text>
                  <Text style={styles.latencyText}>{item.last_latency_ms}ms</Text>
                </>
              ) : null}
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => handleToggleActive(item)}
              >
                <Ionicons
                  name={item.is_active ? "pause-outline" : "play-outline"}
                  size={16}
                  color={colors.text}
                />
                <Text style={styles.actionBtnText}>
                  {item.is_active ? "Pause" : "Resume"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.checkBtn]}
                onPress={() => handleCheckNow(item.id)}
                disabled={checkingId === item.id || !item.is_active}
              >
                {checkingId === item.id ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="flash-outline" size={16} color={colors.primary} />
                )}
                <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                  Check Now
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate("MonitorForm")}
      >
        <Ionicons name="add" size={28} color="#090d16" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg },
  listContent: { padding: 16, paddingBottom: 96, gap: 12 },
  errorBanner: {
    margin: 16,
    marginBottom: 0,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: { color: colors.danger, fontSize: 13 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: "700", marginTop: 6 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: "700", flex: 1 },
  url: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10, alignItems: "center" },
  metaText: { color: colors.textMuted, fontSize: 12 },
  latencyText: { color: colors.success, fontSize: 12, fontWeight: "600" },
  actionsRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: colors.surfaceAlt,
  },
  checkBtn: {
    borderWidth: 1,
    borderColor: "rgba(56, 189, 248, 0.4)",
  },
  actionBtnText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  empty: { alignItems: "center", paddingTop: 64, paddingHorizontal: 24 },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 12 },
  emptySub: { color: colors.textMuted, fontSize: 14, textAlign: "center", marginTop: 6 },
  primaryBtn: {
    marginTop: 18,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  primaryBtnText: { color: "#090d16", fontWeight: "700", fontSize: 14 },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
  },
});
