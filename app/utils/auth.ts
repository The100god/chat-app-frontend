import { getApiUrl } from "./apiUrl";
import { getClientTelemetryHeaders } from "./clientTelemetry";

export async function refreshAccessToken(): Promise<string | null> {
  try {
    const res = await fetch(`${getApiUrl()}/api/auth/refresh-token`, {
      method: "POST",
      credentials: "include",
      headers: {
        ...getClientTelemetryHeaders(),
      },
    });

    if (!res.ok) return null;

    const data = await res.json();

    if (data.token) {
      localStorage.setItem("chatAppToken", data.token);
      return data.token;
    }

    return null;
  } catch (err) {
    console.error("Refresh token failed", err);
    return null;
  }
}
