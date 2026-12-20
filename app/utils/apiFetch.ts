import { refreshAccessToken } from "./auth";
import { getClientTelemetryHeaders } from "./clientTelemetry";

interface ApiFetchOptions extends RequestInit {
  retry?: boolean;
}

export async function apiFetch(
  url: string,
  options: ApiFetchOptions = {}
) {
  const token = typeof window !== "undefined" ? localStorage.getItem("chatAppToken") : null;

  const res = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getClientTelemetryHeaders(),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(options.headers || {}),
    },
  });

  if (res.ok) return res;

  let data: { code?: string; message?: string } | null = null;
  try {
    data = await res.clone().json();
  } catch {}

  if (data?.code === "ACCOUNT_SUSPENDED") {
    forceLogout(data.message || "Your account has been suspended by an administrator.");
    throw new Error(data.message || "Account suspended");
  }

  // token expired → refresh once
  if (data?.code === "TOKEN_EXPIRED" && !options.retry) {
    const newToken = await refreshAccessToken();

    if (!newToken) {
      forceLogout();
      throw new Error("Session expired");
    }

    return apiFetch(url, { ...options, retry: true });
  }

  return res;
}

function forceLogout(reason?: string) {
  if (typeof window === "undefined") return;
  localStorage.removeItem("chatAppToken");
  const query = reason ? `?suspended=1&reason=${encodeURIComponent(reason)}` : "";
  window.location.href = `/pages/login${query}`;
}
