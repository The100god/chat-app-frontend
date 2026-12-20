"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Sparkles,
  Users,
  Clock,
  RotateCcw,
  LogOut,
  Trophy,
  AlertCircle,
  WifiOff,
  CheckCircle2,
  Coins,
  Shuffle,
  ArrowRight,
} from "lucide-react";
import { useAtomValue } from "jotai";
import { friendsAtom, userIdAtom } from "../../states/States";
import { useSystemConfig } from "../../context/ConfigContext";
import { getApiUrl } from "../../utils/apiUrl";
import { apiFetch } from "../../utils/apiFetch";
import { getSocket } from "../../hooks/useSocket";
import { PlayingCard } from "./PlayingCard";
import {
  CardGameLobbyItem,
  CardMatchView,
  CardMatchPublicState,
  CardMatchPrivateState,
} from "../../states/cardGameTypes";

function makeActionId() {
  return `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export const CardGameHub: React.FC = () => {
  const userId = useAtomValue(userIdAtom);
  const friends = useAtomValue(friendsAtom);
  const { isFeatureEnabled } = useSystemConfig();
  const pointLocksEnabled = isFeatureEnabled("feature_game_point_locks");
  const prefersReduced = useReducedMotion();

  const [partnerId, setPartnerId] = useState<string>("");
  const [games, setGames] = useState<CardGameLobbyItem[]>([]);
  const [loadingLobby, setLoadingLobby] = useState(true);
  const [match, setMatch] = useState<CardMatchView | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<{
    matchId: string;
    gameTitle: string;
    hostUsername: string;
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingCardId, setPendingCardId] = useState<string | null>(null);
  const [rejectedCardId, setRejectedCardId] = useState<string | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [reshuffleBurst, setReshuffleBurst] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [isOffline, setIsOffline] = useState(false);
  const lastVersionRef = useRef<number>(0);

  const showError = useCallback((msg: string) => {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg((curr) => (curr === msg ? null : curr)), 4000);
  }, []);

  // Pick first friend automatically if none selected
  useEffect(() => {
    if (!partnerId && Array.isArray(friends) && friends.length > 0) {
      setPartnerId(String(friends[0].friendId));
    }
  }, [friends, partnerId]);

  const loadLobby = useCallback(async () => {
    setLoadingLobby(true);
    try {
      const qs = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : "";
      const res = await apiFetch(`${getApiUrl()}/api/together/card-games${qs}`);
      if (res.ok) {
        const data = await res.json();
        setGames(data.games || []);
      }
    } catch {
      showError("Could not load card games lobby.");
    } finally {
      setLoadingLobby(false);
    }
  }, [partnerId, showError]);

  useEffect(() => {
    loadLobby();
  }, [loadLobby]);

  // Turn countdown timer
  useEffect(() => {
    if (match?.status !== "playing" || !match.turnDeadlineAt) return;
    const tick = () => {
      const diff = Math.max(0, Math.ceil((new Date(match.turnDeadlineAt!).getTime() - Date.now()) / 1000));
      setTimeLeft(diff);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [match?.status, match?.turnDeadlineAt]);

  // Real-time Socket.io listeners
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onConnect = () => {
      setIsOffline(false);
      if (match?.matchId) {
        socket.emit("card:state:request", { matchId: match.matchId });
      }
    };
    const onDisconnect = () => setIsOffline(true);

    const onInvite = (payload: any) => {
      setIncomingInvite({
        matchId: payload.matchId,
        gameTitle: payload.gameTitle || "Match & Draw",
        hostUsername: payload.hostUsername || "Friend",
      });
    };

    const onMatchUpdated = (payload: Partial<CardMatchView>) => {
      setMatch((prev) => ({
        ...(prev || ({} as CardMatchView)),
        ...payload,
      }));
      if (payload.stateVersion) lastVersionRef.current = payload.stateVersion;
    };

    const onPublicState = (payload: {
      matchId: string;
      status: CardMatchView["status"];
      phase: string;
      stateVersion: number;
      configVersion: number;
      turnDeadlineAt?: string | null;
      publicState: CardMatchPublicState;
    }) => {
      if (payload.publicState?.lastAction?.type === "deal" && !prefersReduced) {
        setShuffling(true);
        setTimeout(() => setShuffling(false), 680);
      }
      if (payload.publicState?.lastAction?.reshuffled && !prefersReduced) {
        setReshuffleBurst(true);
        setTimeout(() => setReshuffleBurst(false), 600);
      }
      lastVersionRef.current = payload.stateVersion;
      setPendingCardId(null);
      setMatch((prev) => ({
        ...(prev || ({} as CardMatchView)),
        matchId: payload.matchId,
        status: payload.status,
        phase: payload.phase,
        stateVersion: payload.stateVersion,
        configVersion: payload.configVersion,
        turnDeadlineAt: payload.turnDeadlineAt,
        publicState: payload.publicState,
        winnerUserId: payload.publicState?.winnerUserId ?? prev?.winnerUserId,
        result: payload.publicState?.result ?? prev?.result,
      }));
    };

    const onPrivateState = (payload: {
      matchId: string;
      stateVersion: number;
      privateState: CardMatchPrivateState;
    }) => {
      setPendingCardId(null);
      setMatch((prev) => {
        if (!prev) return prev;
        return { ...prev, privateState: payload.privateState };
      });
    };

    const onRejected = (payload: { actionId?: string; message?: string; code?: string }) => {
      if (pendingCardId) {
        setRejectedCardId(pendingCardId);
        setTimeout(() => setRejectedCardId(null), 350);
      }
      setPendingCardId(null);
      showError(payload.message || "Move rejected by server.");
      if (payload.code === "STALE_STATE" && match?.matchId) {
        socket.emit("card:state:request", { matchId: match.matchId });
      }
    };

    const onFinished = (payload: any) => {
      setMatch((prev) =>
        prev
          ? {
              ...prev,
              status: "finished",
              winnerUserId: payload.winnerUserId,
              result: payload.result,
              rewardSummary: payload.rewardSummary || prev.rewardSummary,
            }
          : prev
      );
      loadLobby();
    };

    const onRewardAwarded = (payload: any) => {
      setMatch((prev) =>
        prev && prev.matchId === payload.matchId
          ? { ...prev, rewardSummary: payload.rewardSummary }
          : prev
      );
      loadLobby();
    };

    const onExpired = (payload: any) => {
      showError(payload?.reason || "This match has ended or expired.");
      setMatch((prev) => (prev ? { ...prev, status: payload?.status || "expired" } : prev));
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("card:match:created", onInvite);
    socket.on("card:match:updated", onMatchUpdated);
    socket.on("card:state:public", onPublicState);
    socket.on("card:state:private", onPrivateState);
    socket.on("card:turn:rejected", onRejected);
    socket.on("card:match:finished", onFinished);
    socket.on("card:reward:awarded", onRewardAwarded);
    socket.on("card:match:expired", onExpired);
    socket.on("card:config_updated", loadLobby);
    socket.on("points:updated", loadLobby);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("card:match:created", onInvite);
      socket.off("card:match:updated", onMatchUpdated);
      socket.off("card:state:public", onPublicState);
      socket.off("card:state:private", onPrivateState);
      socket.off("card:turn:rejected", onRejected);
      socket.off("card:match:finished", onFinished);
      socket.off("card:reward:awarded", onRewardAwarded);
      socket.off("card:match:expired", onExpired);
      socket.off("card:config_updated", loadLobby);
      socket.off("points:updated", loadLobby);
    };
  }, [match?.matchId, pendingCardId, prefersReduced, loadLobby, showError]);

  const handleCreateMatch = (gameKey: string) => {
    const socket = getSocket();
    if (!socket || !partnerId) {
      showError("Select a friend first to start a card match.");
      return;
    }
    socket.emit("card:match:create", {
      gameKey,
      partnerId,
      firstPlayerSelection: "host",
      actionId: makeActionId(),
    });
  };

  const handleAcceptInvite = () => {
    const socket = getSocket();
    if (!socket || !incomingInvite) return;
    socket.emit("card:match:accept", { matchId: incomingInvite.matchId, actionId: makeActionId() });
    setIncomingInvite(null);
  };

  const handleSwapFirstTurn = (selection: "host" | "guest" | "random") => {
    const socket = getSocket();
    if (!socket || !match) return;
    socket.emit("card:match:swapFirstTurn", {
      matchId: match.matchId,
      firstPlayerSelection: selection,
      actionId: makeActionId(),
    });
  };

  const handleStartMatch = () => {
    const socket = getSocket();
    if (!socket || !match) return;
    socket.emit("card:match:ready", { matchId: match.matchId, actionId: makeActionId() });
  };

  const handlePlayCard = (cardId: string) => {
    const socket = getSocket();
    if (!socket || !match) return;
    setPendingCardId(cardId);
    socket.emit("card:turn:play", {
      matchId: match.matchId,
      actionId: makeActionId(),
      expectedStateVersion: lastVersionRef.current || match.stateVersion,
      cardInstanceId: cardId,
    });
  };

  const handleDrawCard = () => {
    const socket = getSocket();
    if (!socket || !match) return;
    socket.emit("card:turn:draw", {
      matchId: match.matchId,
      actionId: makeActionId(),
      expectedStateVersion: lastVersionRef.current || match.stateVersion,
    });
  };

  const handlePassTurn = () => {
    const socket = getSocket();
    if (!socket || !match) return;
    socket.emit("card:turn:pass", {
      matchId: match.matchId,
      actionId: makeActionId(),
      expectedStateVersion: lastVersionRef.current || match.stateVersion,
    });
  };

  const handleRematch = async () => {
    if (!match) return;
    try {
      const res = await apiFetch(`${getApiUrl()}/api/together/card-matches/${match.matchId}/rematch`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) return showError(data.message || "Could not start rematch.");
      setMatch(data.match);
    } catch {
      showError("Could not start rematch.");
    }
  };

  const handleLeave = () => {
    const socket = getSocket();
    if (socket && match) {
      socket.emit("card:match:leave", { matchId: match.matchId });
    }
    setMatch(null);
    loadLobby();
  };

  const myHand = match?.privateState?.hand || [];
  const playableIds = new Set(match?.privateState?.legalActions?.canPlay || []);
  const canDraw = Boolean(match?.privateState?.legalActions?.canDraw);
  const canPass = Boolean(match?.privateState?.legalActions?.canPass);
  const isMyTurn = match?.status === "playing" && String(match?.publicState?.currentTurnUserId) === String(userId);
  const opponentId = match?.participantUserIds?.find((id) => String(id) !== String(userId));
  const opponentCardCount = (opponentId && match?.publicState?.handCounts?.[opponentId]) || 0;
  const myReward = (userId && match?.rewardSummary?.byUser?.[String(userId)]) || null;

  return (
    <div className="w-full max-w-4xl mx-auto p-2 sm:p-4 space-y-4">
      {/* Error / Offline Banners */}
      <AnimatePresence>
        {isOffline && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-medium"
          >
            <WifiOff size={14} /> Reconnecting to server... Your cards will resync automatically.
          </motion.div>
        )}
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-medium"
          >
            <AlertCircle size={14} /> {errorMsg}
          </motion.div>
        )}
        {incomingInvite && !match && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-indigo-500/15 border border-indigo-400/40"
          >
            <div className="text-xs sm:text-sm text-[var(--foreground)]">
              <strong className="text-indigo-300">{incomingInvite.hostUsername}</strong> invited you to play{" "}
              <strong>{incomingInvite.gameTitle}</strong>!
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAcceptInvite}
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
              >
                Accept & Join
              </button>
              <button
                onClick={() => setIncomingInvite(null)}
                className="px-3 py-1.5 rounded-xl bg-[var(--muted)] text-xs font-semibold"
              >
                Dismiss
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LOBBY VIEW */}
      {!match && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)]">
            <div>
              <h2 className="text-base font-black text-[var(--foreground)] flex items-center gap-2">
                <span>🃏</span> Card Games Lobby
              </h2>
              <p className="text-xs text-[var(--foreground)]/60">
                Private 2-player real-time matches with encrypted server hands & pair-only rewards.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <Users size={14} className="text-[var(--accent)]" />
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[var(--muted)] border border-[var(--border)] text-[var(--foreground)] outline-none"
              >
                {friends.length === 0 && <option value="">No friends yet</option>}
                {friends.map((f) => (
                  <option key={f.friendId} value={f.friendId}>
                    {f.name || f.username}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingLobby ? (
            <div className="p-8 text-center text-xs text-[var(--foreground)]/60">Loading card games...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {games.map((g) => (
                <div
                  key={g.key}
                  className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] flex flex-col justify-between gap-4 shadow-md"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{g.icon}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        v{g.configVersion}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-[var(--foreground)]">{g.title}</h3>
                    <p className="text-xs text-[var(--foreground)]/70">{g.description}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[var(--muted)]">{g.rules.startingHandSize} cards</span>
                      <span className="px-2 py-0.5 rounded bg-[var(--muted)]">{g.rules.turnTimeoutSec}s turn</span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">
                        Pair Lvl {g.pairProgress.level} · {g.pairProgress.combinedEligiblePoints} pts
                      </span>
                    </div>
                  </div>
                  <button
                    disabled={!g.enabled || (pointLocksEnabled && !g.pairProgress.unlocked) || !partnerId}
                    onClick={() => handleCreateMatch(g.key)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <Sparkles size={14} />
                    {!g.enabled
                      ? "Disabled by Admin"
                      : pointLocksEnabled && !g.pairProgress.unlocked
                      ? "Locked for this Pair"
                      : "Invite Partner & Play"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WAITING / SETUP VIEW (Matches Connect4Board "Who Plays First?" flow) */}
      {match && (match.status === "waiting" || match.status === "setup") && (
        <div className="p-5 sm:p-6 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-xl space-y-5 max-w-xl mx-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black text-[var(--foreground)]">
              🃏 Match & Draw — {match.status === "waiting" ? "Waiting for Partner" : "Setup"}
            </h2>
            <button onClick={handleLeave} className="p-1.5 rounded-lg bg-[var(--muted)] text-[var(--foreground)]" title="Leave">
              <LogOut size={14} />
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--foreground)]/80">Who Plays First?</p>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "host", label: "Host First" },
                { id: "guest", label: "Partner First" },
                { id: "random", label: "Random 🎲" },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => handleSwapFirstTurn(opt.id)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    match.firstPlayerSelection === opt.id
                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
                      : "bg-[var(--muted)] border-[var(--border)] text-[var(--foreground)]/70"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[var(--foreground)]/70">
            <span className="px-2 py-1 rounded bg-[var(--muted)]">Hand: {match.rulesSnapshot?.startingHandSize ?? 5} cards</span>
            <span className="px-2 py-1 rounded bg-[var(--muted)]">Turn: {match.rulesSnapshot?.turnTimeoutSec ?? 30}s</span>
            <span className="px-2 py-1 rounded bg-[var(--muted)]">Config: v{match.configVersion}</span>
          </div>

          <button
            onClick={handleStartMatch}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-sm font-black shadow-lg cursor-pointer flex items-center justify-center gap-2"
          >
            <CheckCircle2 size={16} />
            {match.status === "waiting" ? "Start Match (Deal Cards)" : "Start Match"}
          </button>
        </div>
      )}

      {/* ACTIVE PLAYING TABLE */}
      {match && match.status === "playing" && (
        <div className="rounded-3xl bg-gradient-to-b from-emerald-950/90 via-slate-900 to-slate-950 border border-emerald-500/30 p-3 sm:p-5 shadow-2xl space-y-5">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white px-2.5 py-1 rounded-full bg-white/10">
                Opponent: {opponentCardCount} cards
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-mono font-bold ${
                  timeLeft <= 7 ? "bg-rose-500 text-white animate-pulse" : "bg-amber-400/20 text-amber-300"
                }`}
              >
                <Clock size={12} /> {timeLeft}s
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-black transition-all ${
                  isMyTurn
                    ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/40"
                    : "bg-white/10 text-slate-300"
                }`}
              >
                {isMyTurn ? "YOUR TURN" : "PARTNER'S TURN"}
              </span>
              <button onClick={handleLeave} className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-rose-500/40" title="Leave Match">
                <LogOut size={14} />
              </button>
            </div>
          </div>

          {/* Center Felt: Draw Pile + Discard Pile */}
          <div className="relative flex items-center justify-center gap-6 sm:gap-12 py-4">
            {/* Shuffle / Reshuffle Animation Overlay */}
            <AnimatePresence>
              {(shuffling || reshuffleBurst) && !prefersReduced && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8, rotate: -10 }}
                  animate={{ opacity: 1, scale: 1.08, rotate: [0, 8, -8, 0] }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.55 }}
                  className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none"
                >
                  <div className="px-4 py-2 rounded-full bg-indigo-600/90 text-white text-xs font-black flex items-center gap-2 shadow-xl">
                    <Shuffle size={14} /> {shuffling ? "Shuffling & Dealing..." : "Reshuffling Deck!"}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Draw Pile */}
            <div className="flex flex-col items-center gap-1.5">
              <PlayingCard
                faceDown
                playable={isMyTurn && canDraw}
                onClick={isMyTurn && canDraw ? handleDrawCard : undefined}
              />
              <span className="text-[11px] font-mono text-emerald-200">
                Draw ({match.publicState?.drawCount ?? 0})
              </span>
            </div>

            {/* Active Discard Card */}
            <div className="flex flex-col items-center gap-1.5">
              <AnimatePresence mode="popLayout">
                <motion.div
                  key={match.publicState?.activeCard?.id || "empty"}
                  initial={prefersReduced ? { opacity: 0 } : { y: -28, scale: 0.85, rotate: -8, opacity: 0 }}
                  animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }}
                  exit={prefersReduced ? { opacity: 0 } : { scale: 0.9, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                >
                  <PlayingCard card={match.publicState?.activeCard} />
                </motion.div>
              </AnimatePresence>
              <span className="text-[11px] font-mono text-slate-300">
                Discard ({match.publicState?.discardCount ?? 0})
              </span>
            </div>
          </div>

          {/* Pending Drawn Card Pass Action */}
          {isMyTurn && canPass && (
            <div className="flex justify-center">
              <button
                onClick={handlePassTurn}
                className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
              >
                Keep Card & Pass Turn <ArrowRight size={14} />
              </button>
            </div>
          )}

          {/* Private Player Hand */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-[11px] text-slate-300 px-1">
              <span>Your Private Hand ({myHand.length})</span>
              <span className="text-emerald-300 font-mono">
                {playableIds.size > 0 && isMyTurn ? `${playableIds.size} playable` : "Tap Draw Pile if no match"}
              </span>
            </div>
            <div className="flex items-end justify-center gap-1.5 sm:gap-2 overflow-x-auto pb-2 px-1">
              <AnimatePresence>
                {myHand.map((card, idx) => {
                  const isPlayable = isMyTurn && playableIds.has(card.id);
                  return (
                    <motion.div
                      key={card.id}
                      layout
                      initial={prefersReduced ? { opacity: 0 } : { y: -40, rotateY: 180, opacity: 0 }}
                      animate={{ y: 0, rotateY: 0, opacity: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { y: -60, scale: 0.8, opacity: 0 }}
                      transition={{ delay: prefersReduced ? 0 : Math.min(idx * 0.04, 0.2), duration: 0.28 }}
                    >
                      <PlayingCard
                        card={card}
                        playable={isPlayable}
                        pending={pendingCardId === card.id}
                        rejected={rejectedCardId === card.id}
                        onClick={isPlayable ? () => handlePlayCard(card.id) : undefined}
                      />
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        </div>
      )}

      {/* FINISHED / RESULT + REWARD SUMMARY VIEW */}
      {match && match.status === "finished" && (
        <motion.div
          initial={prefersReduced ? { opacity: 0 } : { scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="p-6 rounded-3xl bg-[var(--card)] border border-emerald-500/30 shadow-2xl max-w-lg mx-auto text-center space-y-5"
        >
          <Trophy className="w-12 h-12 mx-auto text-amber-400" />
          <div>
            <h2 className="text-xl font-black text-[var(--foreground)]">
              {match.winnerUserId
                ? String(match.winnerUserId) === String(userId)
                  ? "You Won! 🎉"
                  : "Partner Won!"
                : "It's a Draw! 🤝"}
            </h2>
            <p className="text-xs text-[var(--foreground)]/60 mt-1">
              Config v{match.configVersion} · Match completed cleanly
            </p>
          </div>

          {match.rewardSummary && (
            <div className="p-4 rounded-2xl bg-[var(--muted)] text-left text-xs space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-amber-400">
                <Coins size={14} /> Reward Breakdown
              </div>
              {myReward ? (
                <>
                  {myReward.entries.map((e, i) => (
                    <div key={i} className="flex justify-between">
                      <span className="capitalize text-[var(--foreground)]/80">{e.type.replace("_", " ")}</span>
                      <span className="font-mono font-bold text-emerald-400">+{e.points} pts</span>
                    </div>
                  ))}
                  {myReward.capApplied && (
                    <p className="text-[10px] text-amber-300">Daily/match cap applied.</p>
                  )}
                  <div className="border-t border-[var(--border)] pt-2 flex justify-between font-bold">
                    <span>Pair Total (Lvl {match.rewardSummary.pairLevel})</span>
                    <span className="font-mono text-amber-400">{match.rewardSummary.pairTotalPoints} pts</span>
                  </div>
                </>
              ) : (
                <p className="text-[var(--foreground)]/60">
                  {match.rewardSummary.ineligibleReason || "Rewards updated."}
                </p>
              )}
            </div>
          )}

          <div className="flex gap-2 justify-center">
            <button
              onClick={handleRematch}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              <RotateCcw size={14} /> Rematch
            </button>
            <button
              onClick={handleLeave}
              className="px-5 py-2.5 rounded-xl bg-[var(--muted)] text-[var(--foreground)] text-xs font-bold cursor-pointer"
            >
              Back to Lobby
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};
