const INSTALL_ID_KEY = "chugli_web_installation_id";

export function getWebInstallationId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    let id = localStorage.getItem(INSTALL_ID_KEY);
    if (!id) {
      id = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(INSTALL_ID_KEY, id);
    }
    return id;
  } catch {
    return "web_ephemeral";
  }
}

export function getClientTelemetryHeaders(): Record<string, string> {
  return {
    "x-client-platform": "web",
    "x-app-version": process.env.NEXT_PUBLIC_APP_VERSION || "1.0.0",
    "x-installation-id": getWebInstallationId(),
  };
}
