import { default as io, Socket } from "socket.io-client";
import { DefaultEventsMap } from "@socket.io/component-emitter";
import { getApiUrl } from "../utils/apiUrl";
import { getClientTelemetryHeaders } from "../utils/clientTelemetry";

let socket: Socket<DefaultEventsMap, DefaultEventsMap> | null = null;
let currentUserId: string | null = null;

export const connectSocket = (
  userId: string | null
): Socket<DefaultEventsMap, DefaultEventsMap> | null => {
  if (userId) {
    currentUserId = userId;
  }

  if (!socket && userId) {
    socket = io(getApiUrl(), {
      auth: { userId },
      query: { userId },
      extraHeaders: getClientTelemetryHeaders(),
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on("auth:force_logout", (payload: { reason?: string; message?: string }) => {
      if (typeof window !== "undefined") {
        localStorage.removeItem("chatAppToken");
        const msg = payload?.message || "Your session was terminated by an administrator.";
        window.location.href = `/pages/login?suspended=1&reason=${encodeURIComponent(msg)}`;
      }
    });

    socket.on("connect", () => {
      if (currentUserId && socket) {
        socket.emit("join", currentUserId);
      }
    });

    socket.emit("join", userId);
  } else if (userId && socket) {
    socket.emit("join", userId);
  }

  return socket;
};

export const getSocket = (): Socket<
  DefaultEventsMap,
  DefaultEventsMap
> | null => {
  return socket;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
    currentUserId = null;
  }
};
