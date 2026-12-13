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
import { colors } from "../theme";
import { AlertItem } from "../types";

export function AlertsScreen({ navigation }: { navigation: any }) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.listAlerts();
      setAlerts(data);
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

  const markAllRead = async () => {
    await api.markAllAlertsRead();
    setAlerts((prev) => prev.map((a) => ({ ...a, is_read: true })));
  };

  const openAlert = async (item: AlertItem) => {
    if (!item.is_read) {
      await api.markAlertRead(item.id);
      setAlerts((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, is_read: true } : a))
      );
    }
    navigation.navigate("MonitorDetail", { monitorId: item.monitor_id });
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
      {alerts.some((a) => !a.is_read) ? (
        <TouchableOpacity style={styles.markAllBtn} onPress={markAllRead}>
          <Text style={styles.markAllText}>Mark All Read</Text>
        </TouchableOpacity>
      ) : null}

      <FlatList
        data={alerts}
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
            <Ionicons name="notifications-off-outline" size={44} color={colors.textMuted} />
            <Text style={styles.emptyText}>No alerts yet</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.card, !item.is_read && styles.unreadCard]}
            onPress={() => openAlert(item)}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{item.title}</Text>
              {!item.is_read ? <View style={styles.dot} /> : null}
            </View>
            <Text style={styles.body}>{item.body}</Text>
            <View style={styles.metaRow}>
              <Text style={styles.meta}>
                {new Date(item.created_at).toLocaleString()}
              </Text>
              <Text style={styles.meta}>
                {item.push_sent ? "Push Sent" : "In-App"}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg },
  markAllBtn: { alignSelf: "flex-end", paddingHorizontal: 16, paddingTop: 12 },
  markAllText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  listContent: { padding: 16, gap: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 13,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unreadCard: {
    borderColor: colors.primary,
    backgroundColor: "rgba(56, 189, 248, 0.08)",
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { color: colors.text, fontSize: 15, fontWeight: "700", flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  body: { color: colors.text, fontSize: 13, marginTop: 4 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  meta: { color: colors.textMuted, fontSize: 11 },
  empty: { alignItems: "center", paddingTop: 64 },
  emptyText: { color: colors.textMuted, fontSize: 15, marginTop: 10 },
});
