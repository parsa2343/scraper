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
import { Ionicons } from "@expo/vector-icons";

import { api } from "../api/client";
import { colors } from "../theme";
import { DetectionMode, Monitor, MonitorFieldInput } from "../types";

const INTERVAL_PRESETS = [5, 10, 30, 60, 300];

export function MonitorFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const existing: Monitor | undefined = route.params?.monitor;
  const prefillUrl: string | undefined = route.params?.prefillUrl;
  const prefillFields: MonitorFieldInput[] | undefined = route.params?.prefillFields;
  const prefillPlaywright: boolean | undefined = route.params?.prefillPlaywright;
  const prefillQueue: boolean | undefined = route.params?.prefillQueue;

  const [name, setName] = useState(existing?.name || "");
  const [url, setUrl] = useState(existing?.url || prefillUrl || "");
  const [intervalSeconds, setIntervalSeconds] = useState(
    String(existing?.interval_seconds || 10)
  );
  const [usePlaywright, setUsePlaywright] = useState(
    existing?.use_playwright ?? prefillPlaywright ?? false
  );
  const [detectQueue, setDetectQueue] = useState(
    existing?.detect_queue ?? prefillQueue ?? true
  );
  const [fields, setFields] = useState<MonitorFieldInput[]>(
    existing?.fields.map((f) => ({ name: f.name, xpath: f.xpath, mode: f.mode })) ||
      prefillFields || [{ name: "Main Field", xpath: "", mode: "value_changed" }]
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addField = () => {
    setFields((prev) => [
      ...prev,
      { name: `Field ${prev.length + 1}`, xpath: "", mode: "value_changed" },
    ]);
  };

  const updateField = (idx: number, patch: Partial<MonitorFieldInput>) => {
    setFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  };

  const removeField = (idx: number) => {
    setFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    setError(null);
    if (!name.trim() || !url.trim()) {
      setError("Name and URL are required.");
      return;
    }
    const parsedInterval = Math.max(5, parseInt(intervalSeconds, 10) || 10);
    const validFields = fields.filter((f) => f.xpath.trim().length > 0);

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        url: url.trim(),
        interval_seconds: parsedInterval,
        use_playwright: usePlaywright,
        detect_queue: detectQueue,
        is_active: existing ? existing.is_active : true,
        fields: validFields,
      };
      if (existing) {
        await api.updateMonitor(existing.id, payload);
      } else {
        await api.createMonitor(payload);
      }
      navigation.goBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <Text style={styles.label}>Monitor Name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Pokemon Center TCG Drops"
        placeholderTextColor={colors.textMuted}
        value={name}
        onChangeText={setName}
      />

      <Text style={styles.label}>Target URL</Text>
      <TextInput
        style={styles.input}
        placeholder="https://www.pokemoncenter.ca/en-ca/..."
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        value={url}
        onChangeText={setUrl}
      />

      <Text style={styles.label}>Check Interval (seconds, min 5s)</Text>
      <View style={styles.presetRow}>
        {INTERVAL_PRESETS.map((sec) => {
          const active = intervalSeconds === String(sec);
          return (
            <TouchableOpacity
              key={sec}
              style={[styles.presetBtn, active && styles.presetBtnActive]}
              onPress={() => setIntervalSeconds(String(sec))}
            >
              <Text style={[styles.presetText, active && styles.presetTextActive]}>
                {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <TextInput
        style={styles.input}
        keyboardType="numeric"
        value={intervalSeconds}
        onChangeText={setIntervalSeconds}
      />

      <View style={styles.switchRow}>
        <View style={styles.switchTextWrap}>
          <Text style={styles.switchTitle}>Queue & Waiting Room Detection</Text>
          <Text style={styles.switchSub}>
            Alerts immediately on Queue-it, Cloudflare Waiting Room, or Pokemon Center queues
          </Text>
        </View>
        <Switch
          value={detectQueue}
          onValueChange={setDetectQueue}
          trackColor={{ false: colors.border, true: colors.primaryDark }}
          thumbColor={detectQueue ? colors.primary : colors.textMuted}
        />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchTextWrap}>
          <Text style={styles.switchTitle}>Use Playwright (JS Rendering)</Text>
          <Text style={styles.switchSub}>
            Enable for client-rendered SPAs (slower than direct HTTP/2)
          </Text>
        </View>
        <Switch
          value={usePlaywright}
          onValueChange={setUsePlaywright}
          trackColor={{ false: colors.border, true: colors.primaryDark }}
          thumbColor={usePlaywright ? colors.primary : colors.textMuted}
        />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>XPath Fields</Text>
        <TouchableOpacity onPress={addField} style={styles.addFieldBtn}>
          <Ionicons name="add" size={16} color={colors.primary} />
          <Text style={styles.addFieldText}>Add Field</Text>
        </TouchableOpacity>
      </View>

      {fields.map((field, idx) => (
        <View key={idx} style={styles.fieldCard}>
          <View style={styles.fieldTop}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Field name (e.g. Price)"
              placeholderTextColor={colors.textMuted}
              value={field.name}
              onChangeText={(val) => updateField(idx, { name: val })}
            />
            <TouchableOpacity onPress={() => removeField(idx)} style={styles.removeBtn}>
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </TouchableOpacity>
          </View>

          <TextInput
            style={[styles.input, { marginTop: 8, fontFamily: "monospace" }]}
            placeholder="//div[@class='product-title']/text()"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            value={field.xpath}
            onChangeText={(val) => updateField(idx, { xpath: val })}
          />

          <View style={styles.modeRow}>
            {(["value_changed", "new_items"] as DetectionMode[]).map((mode) => {
              const active = field.mode === mode;
              return (
                <TouchableOpacity
                  key={mode}
                  style={[styles.modeBtn, active && styles.modeBtnActive]}
                  onPress={() => updateField(idx, { mode })}
                >
                  <Text style={[styles.modeText, active && styles.modeTextActive]}>
                    {mode === "value_changed" ? "Value Changed" : "New Items Added"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}

      <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
        {saving ? (
          <ActivityIndicator color="#090d16" />
        ) : (
          <Text style={styles.saveBtnText}>
            {existing ? "Save Changes" : "Start Monitoring"}
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 48 },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderWidth: 1,
    borderColor: colors.danger,
    marginBottom: 14,
  },
  errorText: { color: colors.danger, fontSize: 13 },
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
  presetRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  presetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetBtnActive: { backgroundColor: "rgba(56, 189, 248, 0.2)", borderColor: colors.primary },
  presetText: { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
  presetTextActive: { color: colors.primary },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 10,
    gap: 12,
  },
  switchTextWrap: { flex: 1 },
  switchTitle: { color: colors.text, fontSize: 14, fontWeight: "600" },
  switchSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
    marginBottom: 10,
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  addFieldBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  addFieldText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  fieldCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  fieldTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  removeBtn: { padding: 8 },
  modeRow: { flexDirection: "row", gap: 8 },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
  },
  modeBtnActive: {
    backgroundColor: "rgba(56, 189, 248, 0.2)",
    borderWidth: 1,
    borderColor: colors.primary,
  },
  modeText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  modeTextActive: { color: colors.primary },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 14,
  },
  saveBtnText: { color: "#090d16", fontSize: 15, fontWeight: "800" },
});
