"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { RotateCcw, LogOut, Trophy, Clock, ArrowRight, Shuffle, Sparkles, Users } from "lucide-react";
import { useAtomValue } from "jotai";
import { friendsAtom, userAtom } from "../../states/States";
import { TogetherRoom } from "../../states/togetherTypes";
import { PlayingCard } from "../cards/PlayingCard";
import { CardInstance } from "../../states/cardGameTypes";
import { getSocket } from "../../hooks/useSocket";
import { useRoundTimer } from "../../hooks/useRoundTimer";

interface MatchDrawBoardProps {
  room: TogetherRoom;
  currentUserId: string;
  onEmit: (event: string, data: any) => void;
  onLeaveRoom: () => void;
}

export const MatchDrawBoard: React.FC<MatchDrawBoardProps> = ({
  room,
  currentUserId,
  onEmit,
  onLeaveRoom,
}) => {
  const prefersReduced = useReducedMotion();
  const { timeLeft, isLowTime } = useRoundTimer(room);
  const friends = useAtomValue(friendsAtom);
  const currentUser = useAtomValue(userAtom);

  const md = ((room.state as any)?.matchDraw || {}) as {
    status?: "waiting" | "setup" | "playing" | "finished";
    firstPlayerSelection?: "host" | "guest" | "random";
    activeCard?: CardInstance | null;
    discardCount?: number;
    drawCount?: number;
    handCounts?: Record<string, number>;
    currentTurnUserId?: string | null;
    winnerUserId?: string | null;
    lastAction?: { type?: string; reshuffled?: boolean } | null;
  };

  const participants = room.participants || [];
  const partnerId = participants.find((id) => String(id) !== String(currentUserId)) || "";
  const status =
    md.status === "playing" || md.status === "finished"
      ? md.status
      : participants.length >= 2
      ? "setup"
      : "waiting";

  const [privateState, setPrivateState] = useState<{
    hand: CardInstance[];
    pendingDrawnCardId: string | null;
    legalActions: { canPlay: string[]; canDraw: boolean; canPass: boolean };
  } | null>(null);
  const [shuffling, setShuffling] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onPrivate = (payload: { roomId?: string; privateState?: any }) => {
      if (payload?.roomId === room.roomId && payload.privateState) {
        setPrivateState(payload.privateState);
      }
    };
    socket.on("together:matchDraw:privateState", onPrivate);
    if (status === "playing") {
      socket.emit("together:matchDraw:requestPrivate", { roomId: room.roomId });
    }
    return () => {
      socket.off("together:matchDraw:privateState", onPrivate);
    };
  }, [room.roomId, status]);

  useEffect(() => {
    if ((md.lastAction?.type === "deal" || md.lastAction?.reshuffled) && !prefersReduced) {
      setShuffling(true);
      const t = setTimeout(() => setShuffling(false), 600);
      return () => clearTimeout(t);
    }
  }, [md.lastAction?.type, md.lastAction?.reshuffled, md.discardCount, prefersReduced]);

  const myHand = privateState?.hand || [];
  const playableIds = new Set(privateState?.legalActions?.canPlay || []);
  const canDraw = Boolean(privateState?.legalActions?.canDraw);
  const canPass = Boolean(privateState?.legalActions?.canPass);
  const isMyTurn = status === "playing" && String(md.currentTurnUserId) === String(currentUserId);
  const opponentCount = (partnerId && md.handCounts?.[partnerId]) || 0;

  const getPlayerInfo = (uid: string) => {
    const isSelf = String(uid) === String(currentUserId);
    if (isSelf) {
      return {
        name: "You",
        avatar: currentUser?.profilePic || "",
        isSelf: true,
      };
    }
    const f = friends.find((fr) => String(fr.friendId) === String(uid));
    return {
      name: f?.name || f?.username || "Partner",
      avatar: f?.profilePic || "",
      isSelf: false,
    };
  };

  const hostId = String(room.hostId || currentUserId);
  const guestId = String(participants.find((id) => String(id) !== hostId) || "");
  const hostInfo = getPlayerInfo(hostId);
  const guestInfo = guestId ? getPlayerInfo(guestId) : { name: "Partner", avatar: "", isSelf: false };
  const firstSel = md.firstPlayerSelection || "host";
  const hostActive = firstSel === "host";
  const guestActive = firstSel === "guest";

  return (
    <div className="w-full flex flex-col items-center gap-3 max-w-2xl mx-auto p-2">
      {/* Header matching Connect4Board */}
      <div className="w-full bg-[var(--card)] border border-[var(--border)] rounded-2xl p-3 shadow-lg flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-2xl">🃏</span>
          <div className="min-w-0">
            <h2 className="text-xs font-black text-[var(--foreground)] uppercase tracking-wider truncate">
              Match & Draw
            </h2>
            <div className="flex items-center gap-2">
              <p className="text-[10px] text-[var(--foreground)] opacity-60 font-bold">
                {status === "playing" ? (isMyTurn ? "Your Turn!" : "Partner's Turn") : "Real-Time Card Duel"}
              </p>
              {status === "playing" && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black border ${
                    isLowTime
                      ? "bg-rose-500 text-white border-rose-400 animate-pulse"
                      : "bg-amber-400/10 text-amber-400 border-amber-400/30"
                  }`}
                >
                  <Clock size={10} />
                  {timeLeft}s
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onEmit("together:matchDraw:restart", { roomId: room.roomId })}
            className="p-1.5 rounded-xl bg-[var(--muted)] hover:bg-[var(--accent)] hover:text-white text-[var(--foreground)] transition cursor-pointer"
            title="Reset Game"
          >
            <RotateCcw size={14} />
          </button>
          <button
            onClick={onLeaveRoom}
            className="p-1.5 rounded-xl bg-[var(--muted)] hover:bg-rose-500 hover:text-white text-[var(--foreground)] transition cursor-pointer"
            title="Change Game"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>

      {/* ─── Player Cards (matches TicTacToeBoard) ─── */}
      <div className="w-full grid grid-cols-2 gap-2">
        {/* Host Card */}
        <motion.div
          animate={
            hostActive && status === "setup"
              ? { scale: [1, 1.01, 1], borderColor: ["rgba(6,182,212,0.4)", "rgba(6,182,212,1)", "rgba(6,182,212,0.4)"] }
              : { scale: 1 }
          }
          transition={{ duration: 2, repeat: Infinity }}
          className={`relative flex items-center gap-2 p-2 sm:p-2.5 rounded-xl border transition-all ${
            (hostActive && status === "setup") || (status === "playing" && String(md.currentTurnUserId) === hostId)
              ? "bg-cyan-500/10 border-cyan-400 shadow-md shadow-cyan-500/20"
              : "bg-[var(--card)] border-[var(--border)] opacity-75"
          }`}
        >
          <div className="relative flex-shrink-0">
            {hostInfo.avatar ? (
              <img
                src={hostInfo.avatar}
                alt={hostInfo.name}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-cyan-400/50"
              />
            ) : (
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-extrabold text-xs shadow">
                {hostInfo.name.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 bg-cyan-500 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center shadow">
              1
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-[var(--foreground)] truncate">
              {hostInfo.name} {hostInfo.isSelf && "(You)"}
            </p>
            <p className="text-[10px] text-cyan-400 font-semibold">
              {status === "setup" ? (hostActive ? "Plays 1st" : "Plays 2nd") : status === "playing" && String(md.currentTurnUserId) === hostId ? "Turn" : "Player 1"}
            </p>
          </div>
        </motion.div>

        {/* Guest Card */}
        <motion.div
          animate={
            guestActive && status === "setup"
              ? { scale: [1, 1.01, 1], borderColor: ["rgba(244,63,94,0.4)", "rgba(244,63,94,1)", "rgba(244,63,94,0.4)"] }
              : { scale: 1 }
          }
          transition={{ duration: 2, repeat: Infinity }}
          className={`relative flex items-center gap-2 p-2 sm:p-2.5 rounded-xl border transition-all ${
            (guestActive && status === "setup") || (status === "playing" && String(md.currentTurnUserId) === guestId)
              ? "bg-rose-500/10 border-rose-400 shadow-md shadow-rose-500/20"
              : "bg-[var(--card)] border-[var(--border)] opacity-75"
          }`}
        >
          <div className="relative flex-shrink-0">
            {guestInfo.avatar ? (
              <img
                src={guestInfo.avatar}
                alt={guestInfo.name}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-rose-400/50"
              />
            ) : (
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center text-white font-extrabold text-xs shadow">
                {guestInfo.name.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 bg-rose-500 text-white text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center shadow">
              2
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-[var(--foreground)] truncate">
              {guestInfo.name} {guestInfo.isSelf && "(You)"}
            </p>
            <p className="text-[10px] text-rose-400 font-semibold">
              {status === "setup" ? (guestActive ? "Plays 1st" : "Plays 2nd") : status === "playing" && String(md.currentTurnUserId) === guestId ? "Turn" : "Player 2"}
            </p>
          </div>
        </motion.div>
      </div>

      {/* Waiting Banner */}
      {status === "waiting" && (
        <div className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-semibold text-center shadow-sm">
          <Users size={14} className="animate-bounce" />
          Waiting for a friend to join the room...
        </div>
      )}

      {/* Setup Phase (Exact Tic-Tac-Toe Who Plays First? Layout) */}
      {status === "setup" && (
        <motion.div
          key="setup"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full flex flex-col items-center gap-2.5 p-3 rounded-2xl bg-[var(--card)] border border-[var(--accent)]/40 shadow-xl"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--foreground)]">
            <Sparkles size={14} className="text-[var(--accent)]" />
            <span>Who Plays First? Select & Start</span>
          </div>
          <p className="text-[11px] text-[var(--foreground)] opacity-60 text-center">
            Ask in live comments below or choose turn order before launching the game!
          </p>

          <div className="flex items-center gap-1.5 w-full">
            <button
              type="button"
              onClick={() =>
                onEmit("together:matchDraw:swapFirstTurn", {
                  roomId: room.roomId,
                  firstPlayerSelection: "host",
                })
              }
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                firstSel === "host"
                  ? "bg-cyan-500 text-white border-cyan-400 shadow-sm scale-[1.02]"
                  : "bg-[var(--muted)] text-[var(--foreground)] border-[var(--border)] opacity-70 hover:opacity-100"
              }`}
            >
              <span>{hostInfo.name} 1st</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onEmit("together:matchDraw:swapFirstTurn", {
                  roomId: room.roomId,
                  firstPlayerSelection: "guest",
                })
              }
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                firstSel === "guest"
                  ? "bg-rose-500 text-white border-rose-400 shadow-sm scale-[1.02]"
                  : "bg-[var(--muted)] text-[var(--foreground)] border-[var(--border)] opacity-70 hover:opacity-100"
              }`}
            >
              <span>{guestInfo.name} 1st</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onEmit("together:matchDraw:swapFirstTurn", {
                  roomId: room.roomId,
                  firstPlayerSelection: "random",
                })
              }
              className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                firstSel === "random"
                  ? "bg-amber-500 text-slate-950 border-amber-400 shadow-sm"
                  : "bg-[var(--muted)] border-[var(--border)] text-[var(--foreground)] opacity-80 hover:opacity-100 hover:border-[var(--accent)]"
              }`}
              title="Randomize turn order"
            >
              🎲 Random
            </button>
          </div>

          <button
            type="button"
            disabled={participants.length < 2}
            onClick={() => onEmit("together:matchDraw:startGame", { roomId: room.roomId })}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-extrabold shadow-lg shadow-emerald-500/20 disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1.5 transition"
          >
            🚀 Start Game Interface
          </button>
        </motion.div>
      )}

      {/* Playing Table */}
      {status === "playing" && (
        <div className="w-full rounded-3xl bg-gradient-to-b from-emerald-950/90 via-slate-900 to-slate-950 border border-emerald-500/30 p-4 space-y-4 shadow-2xl">
          <div className="flex justify-between items-center text-xs">
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-white font-bold">
              Opponent: {opponentCount} cards
            </span>
            <span
              className={`px-3 py-1 rounded-full font-black ${
                isMyTurn ? "bg-emerald-500 text-slate-950" : "bg-white/10 text-slate-300"
              }`}
            >
              {isMyTurn ? "YOUR TURN" : "PARTNER'S TURN"}
            </span>
          </div>

          <div className="relative flex items-center justify-center gap-8 sm:gap-12 py-3">
            <AnimatePresence>
              {shuffling && !prefersReduced && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1.05 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none"
                >
                  <span className="px-4 py-1.5 rounded-full bg-indigo-600/90 text-white text-xs font-black flex items-center gap-1.5">
                    <Shuffle size={14} /> {md.lastAction?.reshuffled ? "Reshuffling..." : "Dealing..."}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-col items-center gap-1">
              <PlayingCard
                faceDown
                playable={isMyTurn && canDraw}
                onClick={isMyTurn && canDraw ? () => onEmit("together:matchDraw:drawCard", { roomId: room.roomId }) : undefined}
              />
              <span className="text-[11px] font-mono text-emerald-200">Draw ({md.drawCount ?? 0})</span>
            </div>

            <div className="flex flex-col items-center gap-1">
              <AnimatePresence mode="popLayout">
                <motion.div
                  key={md.activeCard?.id || "top"}
                  initial={prefersReduced ? { opacity: 0 } : { y: -24, scale: 0.85, opacity: 0 }}
                  animate={{ y: 0, scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                >
                  <PlayingCard card={md.activeCard} />
                </motion.div>
              </AnimatePresence>
              <span className="text-[11px] font-mono text-slate-300">Discard ({md.discardCount ?? 0})</span>
            </div>
          </div>

          {isMyTurn && canPass && (
            <div className="flex justify-center">
              <button
                onClick={() => onEmit("together:matchDraw:passTurn", { roomId: room.roomId })}
                className="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer"
              >
                Keep Card & Pass <ArrowRight size={14} />
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[11px] text-slate-300 px-1">
              Your Private Hand ({myHand.length}) ·{" "}
              <span className="text-emerald-300">
                {playableIds.size > 0 && isMyTurn ? `${playableIds.size} playable` : "Tap Draw Pile if no match"}
              </span>
            </p>
            <div className="flex items-end justify-center gap-1.5 sm:gap-2 overflow-x-auto pb-2">
              <AnimatePresence>
                {myHand.map((card, idx) => {
                  const isPlayable = isMyTurn && playableIds.has(card.id);
                  return (
                    <motion.div
                      key={card.id}
                      layout
                      initial={prefersReduced ? { opacity: 0 } : { y: -32, rotateY: 180, opacity: 0 }}
                      animate={{ y: 0, rotateY: 0, opacity: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { y: -50, opacity: 0 }}
                      transition={{ delay: prefersReduced ? 0 : Math.min(idx * 0.04, 0.2), duration: 0.26 }}
                    >
                      <PlayingCard
                        card={card}
                        playable={isPlayable}
                        onClick={
                          isPlayable
                            ? () =>
                                onEmit("together:matchDraw:playCard", {
                                  roomId: room.roomId,
                                  cardInstanceId: card.id,
                                })
                            : undefined
                        }
                      />
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </div>
        </div>
      )}

      {/* Finished */}
      {status === "finished" && (
        <div className="w-full bg-[var(--card)] border border-emerald-500/40 rounded-2xl p-6 text-center space-y-4">
          <Trophy className="w-10 h-10 mx-auto text-amber-400" />
          <h3 className="text-lg font-black text-[var(--foreground)]">
            {md.winnerUserId
              ? String(md.winnerUserId) === String(currentUserId)
                ? "You Won! 🎉"
                : "Partner Won!"
              : "It's a Draw! 🤝"}
          </h3>
          <div className="flex justify-center gap-2">
            <button
              onClick={() => onEmit("together:matchDraw:restart", { roomId: room.roomId })}
              className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              Play Again
            </button>
            <button
              onClick={onLeaveRoom}
              className="px-5 py-2 rounded-xl bg-[var(--muted)] text-[var(--foreground)] text-xs font-bold cursor-pointer"
            >
              Other Games
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
