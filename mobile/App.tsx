import React, { useEffect, useRef } from "react";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { DarkTheme, NavigationContainer, NavigationContainerRef } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";

import { registerForPushNotifications } from "./src/notifications/push";
import { AlertsScreen } from "./src/screens/AlertsScreen";
import { MonitorDetailScreen } from "./src/screens/MonitorDetailScreen";
import { MonitorFormScreen } from "./src/screens/MonitorFormScreen";
import { MonitorsScreen } from "./src/screens/MonitorsScreen";
import { PlaygroundScreen } from "./src/screens/PlaygroundScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { colors } from "./src/theme";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarIcon: ({ color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap = "pulse";
          if (route.name === "Monitors") iconName = "pulse";
          else if (route.name === "Playground") iconName = "code-slash";
          else if (route.name === "Alerts") iconName = "notifications";
          else if (route.name === "Settings") iconName = "settings";
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Monitors" component={MonitorsScreen} />
      <Tab.Screen name="Playground" component={PlaygroundScreen} />
      <Tab.Screen name="Alerts" component={AlertsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const navRef = useRef<NavigationContainerRef<any>>(null);

  useEffect(() => {
    registerForPushNotifications().catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const monitorId = response.notification.request.content.data?.monitorId;
      if (typeof monitorId === "number" && navRef.current?.isReady()) {
        navRef.current.navigate("MonitorDetail", { monitorId });
      }
    });

    return () => sub.remove();
  }, []);

  return (
    <NavigationContainer ref={navRef} theme={navTheme}>
      <StatusBar style="light" />
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
        }}
      >
        <Stack.Screen
          name="Home"
          component={MainTabs}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="MonitorForm"
          component={MonitorFormScreen}
          options={{ title: "Configure Monitor" }}
        />
        <Stack.Screen
          name="MonitorDetail"
          component={MonitorDetailScreen}
          options={{ title: "Monitor Details" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
