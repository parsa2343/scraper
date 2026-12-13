import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

interface Props {
  status: string;
  queueState?: string;
}

export function StatusBadge({ status, queueState }: Props) {
  const effective = queueState === "queued" ? "queued" : status;

  let bg = colors.surfaceAlt;
  let fg = colors.textMuted;
  let label = effective.toUpperCase();

  if (effective === "queued") {
    bg = "rgba(168, 85, 247, 0.2)";
    fg = colors.purple;
    label = "QUEUE ACTIVE";
  } else if (effective === "changed") {
    bg = "rgba(56, 189, 248, 0.2)";
    fg = colors.primary;
    label = "UPDATED";
  } else if (effective === "ok" || effective === "not_modified") {
    bg = "rgba(34, 197, 94, 0.18)";
    fg = colors.success;
    label = effective === "not_modified" ? "304 FAST" : "OK";
  } else if (effective === "error") {
    bg = "rgba(239, 68, 68, 0.2)";
    fg = colors.danger;
    label = "ERROR";
  } else if (effective === "paused") {
    bg = "rgba(245, 158, 11, 0.2)";
    fg = colors.warning;
    label = "PAUSED";
  }

  return (
    <View style={[styles.badge, { backgroundColor: bg, borderColor: fg }]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  text: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
});
