"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ClientToServerMessage,
  RoomSnapshot,
  RoomSummary,
  ServerToClientMessage,
} from "../../game-server/protocol";
import type { ClientGameView, ReplayBundle } from "@/game-engine";

export interface LocalPlayerIdentity {
  playerId: string;
  displayName: string;
  avatarUrl: string | null;
  isGuest: boolean;
  role?: string;
}

const GUEST_STORAGE_KEY = "tqs_game_guest_identity_v1";
const GUEST_OVERRIDE_KEY = "tqs_game_force_guest_v1";

function createGuestIdentity(): LocalPlayerIdentity {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return {
    playerId: `guest_${Date.now().toString(36)}_${rand}`,
    displayName: `Khách ${rand}`,
    avatarUrl: null,
    isGuest: true,
  };
}

export function getWebSocketUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_GAME_SERVER_URL ??
    process.env.NEXT_PUBLIC_GAME_WS_URL;
  if (configured) {
    return configured
      .trim()
      .replace(/^https:\/\//i, "wss://")
      .replace(/^http:\/\//i, "ws://")
      .replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.hostname;
    // Auto-support VS Code Dev Tunnels / GitHub Codespaces (e.g. abc-3000.asse.devtunnels.ms -> wss://abc-3001.asse.devtunnels.ms)
    if (/-3000(\.|$)/.test(host)) {
      return `${proto}//${host.replace(/-3000(\.|$)/, "-3001$1")}`;
    }
    return `${proto}//${host}:3001`;
  }
  return "ws://localhost:3001";
}

export function getGameServerHealthHttpUrl(): string {
  const wsUrl = getWebSocketUrl();
  return (
    wsUrl
      .replace(/^wss:\/\//i, "https://")
      .replace(/^ws:\/\//i, "http://")
      .replace(/\/+$/, "") + "/health"
  );
}

export function usePlayerIdentity() {
  const [identity, setIdentity] = useState<LocalPlayerIdentity | null>(null);
  const [archiveAccount, setArchiveAccount] =
    useState<LocalPlayerIdentity | null>(null);
  const [loading, setLoading] = useState(true);

  const loadIdentity = useCallback(async () => {
    try {
      // ALWAYS check real SanguoshaArchive session FIRST so logged-in users never drop back to Guest!
      const res = await fetch("/api/game/me", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          authenticated: boolean;
          user: {
            id: string;
            displayName: string;
            avatarUrl: string | null;
            role?: string;
          } | null;
        };
        if (data.authenticated && data.user) {
          const archiveId: LocalPlayerIdentity = {
            playerId: data.user.id,
            displayName: data.user.displayName,
            avatarUrl: data.user.avatarUrl,
            isGuest: false,
            role: data.user.role,
          };
          setArchiveAccount(archiveId);

          // Only use Guest if user EXPLICITLY clicked "Dùng chế độ Khách (test tab)" in this tab
          const forceGuest = sessionStorage.getItem(GUEST_OVERRIDE_KEY) === "1";
          if (!forceGuest) {
            sessionStorage.removeItem(GUEST_STORAGE_KEY);
            setIdentity(archiveId);
            setLoading(false);
            return;
          }
        } else {
          setArchiveAccount(null);
          sessionStorage.removeItem(GUEST_OVERRIDE_KEY);
        }
      }
    } catch {
      // fallback to guest if offline
    }

    // Fallback: reuse existing tab Guest ID or generate a fresh one
    try {
      const storedRaw = sessionStorage.getItem(GUEST_STORAGE_KEY);
      if (storedRaw) {
        const parsed = JSON.parse(storedRaw) as LocalPlayerIdentity;
        if (parsed.playerId) {
          setIdentity(parsed);
          setLoading(false);
          return;
        }
      }
    } catch {
      // ignore storage error
    }

    const guest = createGuestIdentity();
    try {
      sessionStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guest));
    } catch {
      // ignore
    }
    setIdentity(guest);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadIdentity();

    // Auto-refresh auth when returning from Archive /login or switching tabs
    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        void loadIdentity();
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [loadIdentity]);

  const updateGuestName = useCallback((name: string) => {
    setIdentity((prev) => {
      const base = prev ?? createGuestIdentity();
      const next: LocalPlayerIdentity = {
        ...base,
        displayName: name.trim() || base.displayName,
      };
      if (next.isGuest) {
        sessionStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const switchToFreshGuest = useCallback(() => {
    const guest = createGuestIdentity();
    sessionStorage.setItem(GUEST_OVERRIDE_KEY, "1");
    sessionStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(guest));
    setIdentity(guest);
  }, []);

  const useArchiveAccount = useCallback(() => {
    sessionStorage.removeItem(GUEST_OVERRIDE_KEY);
    sessionStorage.removeItem(GUEST_STORAGE_KEY);
    if (archiveAccount) {
      setIdentity(archiveAccount);
    } else {
      void loadIdentity();
    }
  }, [archiveAccount, loadIdentity]);

  return {
    identity,
    archiveAccount,
    loading,
    updateGuestName,
    switchToFreshGuest,
    useArchiveAccount,
  };
}

export function useGameSocket(onReplayExport?: (bundle: ReplayBundle) => void) {
  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<ClientToServerMessage[]>([]);
  const onReplayRef = useRef(onReplayExport);
  onReplayRef.current = onReplayExport;

  const [connected, setConnected] = useState(false);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [gameView, setGameView] = useState<ClientGameView | null>(null);
  const [yourSeatIndex, setYourSeatIndex] = useState<number>(-1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      const ws = new WebSocket(getWebSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setErrorMessage(null);
        while (queueRef.current.length > 0) {
          const msg = queueRef.current.shift()!;
          ws.send(JSON.stringify(msg));
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as ServerToClientMessage;
          if (msg.type === "room_list") {
            setRooms(msg.rooms);
          } else if (msg.type === "room_state") {
            // Normalize server deadline into local browser clock so PC/phone clock skew never shortens timers
            const adjustedDeadlineMs =
              msg.room.promptDeadlineMs !== null &&
              typeof msg.room.serverNowMs === "number"
                ? Date.now() +
                  Math.max(0, msg.room.promptDeadlineMs - msg.room.serverNowMs)
                : msg.room.promptDeadlineMs;
            setRoom((prev) => ({
              ...msg.room,
              promptDeadlineMs: adjustedDeadlineMs,
              generalCatalog:
                msg.room.generalCatalog && msg.room.generalCatalog.length > 0
                  ? msg.room.generalCatalog
                  : prev?.generalCatalog ?? [],
            }));
            setGameView(msg.gameView);
            setYourSeatIndex(msg.yourSeatIndex);
          } else if (msg.type === "replay_export") {
            onReplayRef.current?.(msg.bundle);
          } else if (msg.type === "error") {
            setErrorMessage(msg.message);
          }
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };

      ws.onerror = () => {
        setConnected(false);
      };
    }

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const send = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      queueRef.current.push(msg);
    }
  }, []);

  const clearError = useCallback(() => setErrorMessage(null), []);

  return {
    connected,
    rooms,
    room,
    gameView,
    yourSeatIndex,
    errorMessage,
    clearError,
    send,
  };
}
