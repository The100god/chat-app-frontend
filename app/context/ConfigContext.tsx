"use client";

import React, { createContext, useContext, useEffect, useState, useMemo } from "react";
import { getSocket } from "../hooks/useSocket";
import { getApiUrl } from "../utils/apiUrl";
import { getClientTelemetryHeaders } from "../utils/clientTelemetry";

export interface FeatureFlag {
  name: string;
  enabled: boolean;
  platform?: "all" | "web" | "mobile";
  description?: string;
  message?: string;
}

export interface ThemeTokenSet {
  id: string;
  name: string;
  background: string;
  foreground: string;
  primary: string;
  secondary: string;
  accent: string;
  muted: string;
  card: string;
  border: string;
  bubbleSent: string;
  bubbleSentText: string;
  bubbleReceived: string;
  bubbleReceivedText: string;
}

export interface ThemesConfig {
  activeDefault: string;
  themes: {
    light: ThemeTokenSet;
    dark: ThemeTokenSet;
    aurora: ThemeTokenSet;
    [key: string]: ThemeTokenSet;
  };
}

export interface AnimatedBgConfig {
  enabled: boolean;
  defaultEmojis: string[];
  maxCustomTextLength: number;
  prohibitedWords: string[];
  allowCustomColor: boolean;
  particleDensity: number;
  floatingSpeed: number;
  themeOpacity: {
    light: number;
    dark: number;
    aurora: number;
  };
}

export interface TogetherGameItem {
  id: string;
  title: string;
  category: string;
  enabled: boolean;
  minPlayers: number;
  maxPlayers: number;
  order: number;
}

export interface CoupleActivityItem {
  id: string;
  title: string;
  enabled: boolean;
  category: string;
  totalQuestions: number;
}

export interface PublicSystemConfig {
  features: Record<string, FeatureFlag>;
  themes: ThemesConfig;
  animated_bg: AnimatedBgConfig;
  together_games: Record<string, TogetherGameItem>;
  couple_activities: Record<string, CoupleActivityItem>;
  mobile_app: Record<string, any>;
}

interface ConfigContextValue {
  config: PublicSystemConfig | null;
  loading: boolean;
  isFeatureEnabled: (key: string) => boolean;
  isGameEnabled: (gameId: string) => boolean;
  isActivityEnabled: (activityId: string) => boolean;
  maintenance: { enabled: boolean; message: string };
  refreshConfig: () => Promise<void>;
}

const ConfigContext = createContext<ConfigContextValue | null>(null);

// Apply dynamic theme tokens to DOM style sheet
function applyDynamicThemes(themesConfig?: ThemesConfig) {
  if (typeof document === "undefined" || !themesConfig?.themes) return;

  const styleId = "chugli-admin-dynamic-theme";
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  let css = "";
  const { light, dark, aurora } = themesConfig.themes;

  if (light) {
    css += `
      :root, [data-theme="light"] {
        --background: ${light.background};
        --foreground: ${light.foreground};
        --primary: ${light.primary};
        --secondary: ${light.secondary};
        --accent: ${light.accent};
        --accent-hover: color-mix(in srgb, ${light.accent} 85%, black);
        --muted: ${light.muted};
        --card: ${light.card};
        --border: ${light.border};
        --bubble-sent: ${light.bubbleSent};
        --bubble-sent-text: ${light.bubbleSentText};
        --bubble-received: ${light.bubbleReceived};
        --bubble-received-text: ${light.bubbleReceivedText};
      }
    `;
  }

  if (dark) {
    css += `
      [data-theme="dark"] {
        --background: ${dark.background};
        --foreground: ${dark.foreground};
        --primary: ${dark.primary};
        --secondary: ${dark.secondary};
        --accent: ${dark.accent};
        --accent-hover: color-mix(in srgb, ${dark.accent} 85%, white);
        --muted: ${dark.muted};
        --card: ${dark.card};
        --border: ${dark.border};
        --bubble-sent: ${dark.bubbleSent};
        --bubble-sent-text: ${dark.bubbleSentText};
        --bubble-received: ${dark.bubbleReceived};
        --bubble-received-text: ${dark.bubbleReceivedText};
      }
    `;
  }

  if (aurora) {
    css += `
      [data-theme="aurora"] {
        --background: ${aurora.background};
        --foreground: ${aurora.foreground};
        --primary: ${aurora.primary};
        --secondary: ${aurora.secondary};
        --accent: ${aurora.accent};
        --accent-hover: color-mix(in srgb, ${aurora.accent} 85%, black);
        --muted: ${aurora.muted};
        --card: ${aurora.card};
        --border: ${aurora.border};
        --bubble-sent: ${aurora.bubbleSent};
        --bubble-sent-text: ${aurora.bubbleSentText};
        --bubble-received: ${aurora.bubbleReceived};
        --bubble-received-text: ${aurora.bubbleReceivedText};
      }
    `;
  }

  styleEl.textContent = css;
}

export const ConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<PublicSystemConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchPublicConfig = async () => {
    try {
      const backendUrl = getApiUrl();
      const res = await fetch(`${backendUrl}/api/config/public`, {
        cache: "no-store",
        headers: getClientTelemetryHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.config) {
          setConfig(data.config);
          applyDynamicThemes(data.config.themes);
          if (
            typeof window !== "undefined" &&
            !localStorage.getItem("chatTheme") &&
            data.config.themes?.activeDefault
          ) {
            document.documentElement.setAttribute("data-theme", data.config.themes.activeDefault);
          }
        }
      }
    } catch (err) {
      console.warn("Public config fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPublicConfig();

    let attachedSocket: ReturnType<typeof getSocket> = null;

    const onAdminConfigUpdated = (payload: { category: string; data: any }) => {
      setConfig((prev) => {
        const base = (prev || {}) as PublicSystemConfig;
        const updated = { ...base, [payload.category]: payload.data };
        if (payload.category === "themes") {
          applyDynamicThemes(payload.data);
        }
        return updated;
      });
    };
    const onFeaturesUpdated = (featuresData: any) => {
      setConfig((prev) => ({ ...(prev || {}), features: featuresData } as PublicSystemConfig));
    };
    const onThemeUpdated = (themeData: any) => {
      setConfig((prev) => ({ ...(prev || {}), themes: themeData } as PublicSystemConfig));
      applyDynamicThemes(themeData);
    };
    const onAnimatedBgUpdated = (bgData: any) => {
      setConfig((prev) => ({ ...(prev || {}), animated_bg: bgData } as PublicSystemConfig));
    };
    const onTogetherGamesUpdated = (gamesData: any) => {
      setConfig((prev) => ({ ...(prev || {}), together_games: gamesData } as PublicSystemConfig));
    };
    const onCoupleActivitiesUpdated = (activitiesData: any) => {
      setConfig((prev) => ({ ...(prev || {}), couple_activities: activitiesData } as PublicSystemConfig));
    };

    const detach = (sock: ReturnType<typeof getSocket>) => {
      if (!sock) return;
      sock.off("admin:config_updated", onAdminConfigUpdated);
      sock.off("features:updated", onFeaturesUpdated);
      sock.off("theme:updated", onThemeUpdated);
      sock.off("animated_bg:updated", onAnimatedBgUpdated);
      sock.off("together_games:updated", onTogetherGamesUpdated);
      sock.off("couple_activities:updated", onCoupleActivitiesUpdated);
    };

    const checkSocketInterval = setInterval(() => {
      const socket = getSocket();
      if (socket && socket !== attachedSocket) {
        detach(attachedSocket);
        attachedSocket = socket;
        socket.on("admin:config_updated", onAdminConfigUpdated);
        socket.on("features:updated", onFeaturesUpdated);
        socket.on("theme:updated", onThemeUpdated);
        socket.on("animated_bg:updated", onAnimatedBgUpdated);
        socket.on("together_games:updated", onTogetherGamesUpdated);
        socket.on("couple_activities:updated", onCoupleActivitiesUpdated);
      }
    }, 1500);

    return () => {
      clearInterval(checkSocketInterval);
      detach(attachedSocket);
    };
  }, []);

  const isFeatureEnabled = (key: string): boolean => {
    if (!config?.features) return true; // Default fallback to enabled
    const feat = config.features[key];
    if (!feat) return true;
    if (feat.platform && feat.platform === "mobile") return false; // Web only
    return feat.enabled !== false;
  };

  const isGameEnabled = (gameId: string): boolean => {
    if (!config?.together_games) return true;
    const game = config.together_games[gameId];
    if (!game) return true;
    return game.enabled !== false;
  };

  const isActivityEnabled = (activityId: string): boolean => {
    if (!config?.couple_activities) return true;
    const act = config.couple_activities[activityId];
    if (!act) return true;
    return act.enabled !== false;
  };

  const maintenance = useMemo(() => {
    const isMaintenance = config?.features?.maintenance_mode?.enabled === true;
    const message =
      config?.features?.maintenance_mode?.message ||
      "Chugli is currently undergoing scheduled system maintenance. We'll be back shortly!";
    return { enabled: isMaintenance, message };
  }, [config]);

  const value: ConfigContextValue = {
    config,
    loading,
    isFeatureEnabled,
    isGameEnabled,
    isActivityEnabled,
    maintenance,
    refreshConfig: fetchPublicConfig,
  };

  return (
    <ConfigContext.Provider value={value}>
      {/* Full-screen blocking Maintenance overlay if Admin activated Maintenance Mode */}
      {maintenance.enabled ? (
        <div className="fixed inset-0 z-[99999] bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full rounded-2xl border border-amber-500/30 bg-slate-900/90 p-8 shadow-2xl space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/20 flex items-center justify-center text-2xl">
              🛠️
            </div>
            <h1 className="text-xl font-bold">Under Maintenance</h1>
            <p className="text-sm text-slate-300">{maintenance.message}</p>
            <button
              type="button"
              onClick={() => fetchPublicConfig()}
              className="mt-2 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors"
            >
              Retry Connection
            </button>
          </div>
        </div>
      ) : (
        children
      )}
    </ConfigContext.Provider>
  );
};

export const useSystemConfig = () => {
  const ctx = useContext(ConfigContext);
  if (!ctx) {
    return {
      config: null,
      loading: false,
      isFeatureEnabled: () => true,
      isGameEnabled: () => true,
      isActivityEnabled: () => true,
      maintenance: { enabled: false, message: "" },
      refreshConfig: async () => {},
    };
  }
  return ctx;
};
