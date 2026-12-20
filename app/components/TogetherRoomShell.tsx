"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTogetherRoom } from "../hooks/useTogetherRoom";
import { useAtom, useAtomValue } from "jotai";
import { userIdAtom, friendsAtom, unreadCountAtom, activeWorkspaceAtom } from "../states/States";
import { useRouter } from "next/navigation";
import { TogetherGameId } from "../states/togetherTypes";
import {
  LogOut,
  X,
  Copy,
  Check,
  Users,
  Crown,
  Gamepad2,
  Film,
  Music,
  Brain,
  Heart,
  ArrowRightLeft,
  MessageSquare,
  Clock,
} from "lucide-react";
import { useRoundTimer } from "../hooks/useRoundTimer";

import TicTacToeBoard from "./TicTacToeBoard";
import { RockPaperScissorsBoard } from "./games/RockPaperScissorsBoard";
import { Connect4Board } from "./games/Connect4Board";
import { MemoryMatchBoard } from "./games/MemoryMatchBoard";
import { DrawingBoard } from "./games/DrawingBoard";
import { QuizBoard } from "./games/QuizBoard";
import { CatchMyPartnerBoard } from "./games/CatchMyPartnerBoard";
import { MatchDrawBoard } from "./games/MatchDrawBoard";
import { GAME_RULES } from "./games/gameRules";
import { BookOpen, Pause } from "lucide-react";
import { ActivityBoard } from "./activities/ActivityBoard";
import { WatchBoard } from "./watch/WatchBoard";
import { ListenBoard } from "./music/ListenBoard";
import { GameSelector } from "./games/GameSelector";
import { TogetherChatBox, TogetherComment } from "./TogetherChatBox";
import { useGamification } from "../hooks/useGamification";
import { GameResultModal } from "./games/GameResultModal";

import { getGameDefinition } from "./games/registry";

const typeConfig: Record<
  string,
  { label: string; icon: React.ReactNode; color: string; emoji: string }
> = {
  game: { label: "Game Room", icon: <Gamepad2 size={20} />, color: "#8b5cf6", emoji: "🎮" },
  watch: { label: "Watch Together", icon: <Film size={20} />, color: "#ef4444", emoji: "🎬" },
  music: { label: "Listen Together", icon: <Music size={20} />, color: "#06b6d4", emoji: "🎵" },
  quiz: { label: "Couple Quiz", icon: <Brain size={20} />, color: "#f59e0b", emoji: "🧠" },
  activity: { label: "Activity", icon: <Heart size={20} />, color: "#ec4899", emoji: "❤️" },
};

export const TogetherRoomShell: React.FC = () => {
  const { room, isHost, leaveRoom, closeRoom, switchGame, emit } = useTogetherRoom();
  const [userId] = useAtom(userIdAtom);
  const [friends] = useAtom(friendsAtom);
  const totalUnread = useAtomValue(unreadCountAtom);
  const [, setActiveWorkspace] = useAtom(activeWorkspaceAtom);
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [showConfirm, setShowConfirm] = useState<"leave" | "close" | null>(null);
  const [isChangingGame, setIsChangingGame] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const switchingGameBy = (room?.state as any)?.switchingGameBy as string | null | undefined;
  const isPartnerSwitching = Boolean(
    (room?.state as any)?.isSwitchingGame &&
      switchingGameBy &&
      userId &&
      String(switchingGameBy) !== String(userId)
  );
  const updateChangingGame = (next: boolean) => {
    setIsChangingGame(next);
    if (room) {
      emit("together:switchingGame", { roomId: room.roomId, isSwitching: next });
    }
  };
  useEffect(() => {
    if (!room?.state || !(room.state as any).isSwitchingGame) {
      setIsChangingGame(false);
    }
  }, [room?.gameId]);
  const activeRule = room?.gameId ? GAME_RULES[room.gameId] : null;
  const isRoomPaused = Boolean((room?.state as any)?.isPaused);
  const pausedBy = (room?.state as any)?.pausedBy as string | null | undefined;
  const isPausedByMe = Boolean(pausedBy && userId && String(pausedBy) === String(userId));
  const activeSubState =
    room?.gameId === "tictactoe" ? (room?.state as any)?.ticTacToe :
    room?.gameId === "connect4" ? (room?.state as any)?.connect4 :
    room?.gameId === "memory" ? (room?.state as any)?.memoryMatch :
    room?.gameId === "rps" ? (room?.state as any)?.rps :
    room?.gameId === "catchpartner" ? (room?.state as any)?.catchPartner :
    room?.gameId === "quiz" ? (room?.state as any)?.quiz :
    room?.gameId === "match_draw" ? (room?.state as any)?.matchDraw :
    null;
  const isGameStarted = Boolean(activeSubState && activeSubState.status && activeSubState.status !== "waiting" && activeSubState.status !== "setup");

  const openRules = () => {
    setShowRulesModal(true);
    if (isGameStarted && room) {
      emit("together:pause", { roomId: room.roomId, reason: "Viewing Rules" });
    }
  };
  const closeRules = () => {
    setShowRulesModal(false);
    if (isRoomPaused && isPausedByMe && room) {
      emit("together:resume", { roomId: room.roomId });
    }
  };
  const topShellRef = useRef<HTMLDivElement | null>(null);

  const partnerId = room?.participants?.find((id) => id !== userId);
  const { gamificationState, lastResult, showResultModal, dismissResultModal } = useGamification(partnerId);
  const { timeLeft, isLowTime, isRoundOff } = useRoundTimer(room);

  // When room, game, activity, movie, or song starts/changes, automatically scroll to the top board
  useEffect(() => {
    if (topShellRef.current) {
      topShellRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const parentContainer = topShellRef.current?.closest(".overflow-y-auto");
    if (parentContainer) {
      parentContainer.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [room?.roomId, room?.type, room?.gameId, room?.activityId]);

  if (!room) return null;

  const activeGameId = room.gameId || (room.state as any)?.gameId || (room.state as any)?.subType;
  const gameDef = activeGameId ? getGameDefinition(activeGameId) : undefined;
  const config = typeConfig[room.type] || typeConfig.game;

  const handleCopyRoomId = async () => {
    try {
      await navigator.clipboard.writeText(room.roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      console.error("Failed to copy room ID");
    }
  };

  const handleLeave = () => {
    leaveRoom();
    setShowConfirm(null);
  };

  const handleClose = () => {
    closeRoom();
    setShowConfirm(null);
  };

  const getParticipantName = (pid: string) => {
    if (pid === userId) return "You";
    const friend = friends.find((f) => f.friendId === pid);
    return friend?.username || "User";
  };

  const getRoomComments = (): TogetherComment[] => {
    const c =
      room.type === "game"
        ? (room.state.ticTacToe?.comments ||
          room.state.rps?.comments ||
          room.state.connect4?.comments ||
          room.state.memoryMatch?.comments ||
          room.state.drawing?.comments ||
          room.state.quiz?.comments ||
          room.state.catchPartner?.comments ||
          room.state.comments)
        : room.type === "activity"
          ? (room.state.activity?.comments || room.state.comments)
          : room.state.comments;

    return Array.isArray(c) ? (c as TogetherComment[]) : [];
  };

  const handleRoomSendComment = (text: string) => {
    if (room.type === "game" && room.gameId) {
      emit("together:game:comment", {
        roomId: room.roomId,
        gameId: room.gameId,
        text,
        username: userId === room.hostId ? "Host" : "Partner",
      });
    } else if (room.type === "activity") {
      emit("together:activity:comment", {
        roomId: room.roomId,
        text,
        username: userId === room.hostId ? "Host" : "Partner",
      });
    } else {
      const existing = getRoomComments();
      const newComment = {
        id: `c-${Date.now()}`,
        username: userId === room.hostId ? "Host" : "Partner",
        text,
        timestamp: Date.now(),
      };
      emit("together:update", {
        roomId: room.roomId,
        patch: { comments: [...existing, newComment] },
      });
    }
  };

  return (
    <motion.div
      ref={topShellRef}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex flex-col items-center w-full max-w-2xl sm:max-w-3xl mx-auto gap-3 p-2 sm:p-4"
    >
      {/* Compact Room Header */}
      <div
        className="w-full rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 text-white flex items-center justify-between gap-1.5 sm:gap-2 shadow-lg flex-wrap sm:flex-nowrap"
        style={{ backgroundColor: config.color }}
      >
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          {gameDef ? (
            <img src={gameDef.iconPath} alt={gameDef.title} className="w-6 h-6 sm:w-7 sm:h-7 object-contain flex-shrink-0" />
          ) : (
            <span className="text-lg sm:text-xl flex-shrink-0">{config.emoji}</span>
          )}
          <h2 className="text-xs sm:text-base font-bold truncate flex-shrink min-w-0">
            {gameDef ? gameDef.title : config.label}
          </h2>

          {room.type === "game" && gameDef && (
            <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
              <span className="px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black bg-black/25 text-amber-300 border border-amber-300/30 whitespace-nowrap hidden xs:inline">
                Lvl {Number((room.state as any)?.currentLevel || 1)}
              </span>
              <span
                className={`flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-mono font-black border transition-all whitespace-nowrap shadow-xs ${
                  isLowTime
                    ? "bg-rose-500 text-white border-rose-300 animate-pulse shadow-md shadow-rose-500/50"
                    : "bg-black/35 text-amber-300 border-amber-400/40"
                }`}
                title={isRoundOff ? "Round Ended" : "Round Timer"}
              >
                <Clock size={11} className={isLowTime ? "text-white" : "text-amber-300"} />
                <span>{room.participants.length < 2 ? "Waiting..." : isRoundOff ? "Round Over" : `${timeLeft}s`}</span>
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {totalUnread > 0 && (
            <button
              onClick={() => {
                setActiveWorkspace("chat");
                router.push("/?workspace=chat");
              }}
              className="flex items-center gap-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg px-2.5 py-1 text-xs font-bold transition-all shadow-sm animate-pulse cursor-pointer"
              title={`${totalUnread} unread message${totalUnread > 1 ? "s" : ""} in Chat`}
            >
              <MessageSquare size={13} />
              <span>{totalUnread > 99 ? "99+" : totalUnread}</span>
            </button>
          )}

          {/* Rules Icon Button (always available for active game; pauses game & timer while open) */}
          {room.type === "game" && activeRule && (
            <button
              onClick={openRules}
              className="flex items-center gap-1 bg-white/20 hover:bg-white/30 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer"
              title="How to Play & Win (pauses timer)"
            >
              <BookOpen size={13} />
              <span className="hidden sm:inline">Rules</span>
            </button>
          )}

          {/* Switch Game Button */}
          {room.type === "game" && (
            <button
              onClick={() => updateChangingGame(!isChangingGame)}
              className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer"
              title={isChangingGame ? "Resume Current Game" : "Switch Game"}
            >
              <ArrowRightLeft size={13} />
              <span className="hidden sm:inline">{isChangingGame ? "Resume Game" : "Switch Game"}</span>
            </button>
          )}

          <button
            onClick={handleCopyRoomId}
            className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 rounded-lg px-2.5 py-1 text-xs transition-colors cursor-pointer"
            title={`Click to copy Room ID (${room.roomId})`}
          >
            <span className="font-mono font-medium hidden sm:inline">{room.roomId}</span>
            {copied ? <Check size={12} /> : <Copy size={12} className="opacity-70" />}
          </button>

          <div className="flex items-center gap-1 bg-white/20 rounded-full px-2.5 py-1 text-xs font-medium">
            <Users size={12} />
            <span>{room.participants.length}</span>
          </div>
        </div>
      </div>

      {/* Waiting for Partner Invitation Overlay */}
      {room.participants.length < 2 ? (
        <div className="w-full bg-[var(--card)] rounded-2xl border border-[var(--accent)]/40 p-8 sm:p-12 shadow-2xl backdrop-blur-md flex flex-col items-center justify-center text-center gap-4 my-4">
          <div className="relative flex items-center justify-center">
            <div className="w-16 h-16 rounded-full bg-[var(--accent)]/15 flex items-center justify-center text-[var(--accent)] animate-pulse">
              <Users size={32} />
            </div>
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-[var(--accent)]"></span>
            </span>
          </div>

          <div className="max-w-md space-y-1.5">
            <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] tracking-tight">
              Waiting for Partner
            </h3>
            <p className="text-xs sm:text-sm text-[var(--foreground)] opacity-80 leading-relaxed font-medium bg-[var(--muted)]/60 px-4 py-2.5 rounded-xl border border-[var(--border)]">
              Waiting for the partner to accept or decline the invitation.
            </p>
          </div>

          <button
            onClick={handleClose}
            className="mt-2 flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 text-xs font-semibold transition-all cursor-pointer shadow-2xs"
          >
            <X size={14} />
            Cancel Room & Invitation
          </button>
        </div>
      ) : (
        <>
          {/* Game Content Block */}
          {room.type === "game" && (
            <div className="w-full bg-[var(--card)] rounded-2xl border border-[var(--accent)]/30 p-3 sm:p-4 shadow-xl backdrop-blur-md">
              {/* Paused banner synced for both players */}
              {isRoomPaused && !showRulesModal && (
                <div className="mb-3 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold">
                  {isPausedByMe ? (
                    <>
                      <span className="flex items-center gap-1.5">
                        <Pause size={14} /> Game Paused — Timer stopped while viewing rules
                      </span>
                      <button
                        onClick={() => emit("together:resume", { roomId: room.roomId })}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        Resume
                      </button>
                    </>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Pause size={14} /> Partner{" "}
                      <span className="font-bold text-amber-200">
                        {pausedBy ? getParticipantName(pausedBy) : "Partner"}
                      </span>{" "}
                      is reading rules...
                    </span>
                  )}
                </div>
              )}

              {/* Pre-game Simple How to Play & Win card (shown before game starts for all games) */}
              {activeRule && !isGameStarted && !isChangingGame && (
                <div className="mb-3 p-3.5 rounded-xl bg-[var(--muted)]/60 border border-[var(--border)] text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-black text-[var(--foreground)]">
                    <BookOpen size={14} className="text-[var(--accent)]" />
                    <span>How to Play {activeRule.title}</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px] text-[var(--foreground)]/80">
                    {activeRule.howToPlay.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-emerald-400 font-semibold pt-0.5">
                    🏆 How to Win: <span className="font-normal text-[var(--foreground)]/85">{activeRule.howToWin}</span>
                  </p>
                </div>
              )}

              {/* Rules Modal (pauses game & timer while open) */}
              {showRulesModal && activeRule && (
                <div className="fixed inset-0 z-[999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-[var(--card)] border border-[var(--accent)]/40 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-[var(--foreground)] flex items-center gap-2">
                        <BookOpen size={16} className="text-[var(--accent)]" />
                        {activeRule.title} — Rules
                      </h3>
                      <button
                        onClick={closeRules}
                        className="p-1 rounded-lg hover:bg-[var(--muted)] cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    {isRoomPaused && (
                      <p className="text-[11px] font-semibold text-amber-400 flex items-center gap-1">
                        <Pause size={12} /> Game & timer are paused while you read.
                      </p>
                    )}
                    <ul className="list-disc list-inside space-y-1 text-xs text-[var(--foreground)]/85">
                      {activeRule.howToPlay.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ul>
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-semibold">
                      🏆 How to Win: <span className="font-normal text-[var(--foreground)]/90">{activeRule.howToWin}</span>
                    </div>
                    <button
                      onClick={closeRules}
                      className="w-full py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-black cursor-pointer"
                    >
                      Got It — Resume Game
                    </button>
                  </div>
                </div>
              )}

              {!room.gameId || isChangingGame ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                    <div className="flex items-center gap-2">
                      <Gamepad2 className="text-[var(--accent)]" size={18} />
                      <h3 className="text-sm font-bold text-[var(--foreground)]">
                        {room.gameId ? "Select a New Game for Room" : "Choose a Game to Start Playing!"}
                      </h3>
                    </div>
                    {room.gameId && (
                      <button
                        onClick={() => updateChangingGame(false)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-[var(--muted)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer flex items-center gap-1"
                        title="Cancel & Resume Current Game"
                      >
                        <X size={14} />
                        <span className="hidden sm:inline">Cancel & Resume</span>
                      </button>
                    )}
                  </div>
                  <GameSelector
                    selectedGameId={room.gameId as TogetherGameId | null}
                    userStats={room.sessionStats}
                    currentUserId={userId || undefined}
                    partnerId={partnerId}
                    partnerName={partnerId ? getParticipantName(partnerId) : "Partner"}
                    gamificationState={gamificationState}
                    onSelectGame={(newGameId) => {
                      if (!newGameId) return;
                      switchGame(newGameId);
                      updateChangingGame(false);
                    }}
                  />
                </div>
              ) : (
                <>
                  {room.gameId === "tictactoe" && (
                    <TicTacToeBoard room={room} onLeave={() => updateChangingGame(true)} />
                  )}
                  {room.gameId === "rps" && (
                    <RockPaperScissorsBoard
                      room={room}
                      currentUserId={userId || ""}
                      onEmit={emit}
                      onLeaveRoom={() => updateChangingGame(true)}
                    />
                  )}
                  {room.gameId === "connect4" && (
                    <Connect4Board
                      room={room}
                      currentUserId={userId || ""}
                      onEmit={emit}
                      onLeaveRoom={() => updateChangingGame(true)}
                    />
                  )}
                  {room.gameId === "memory" && (
                    <MemoryMatchBoard
                      room={room}
                      currentUserId={userId || ""}
                      onEmit={emit}
                      onLeaveRoom={() => updateChangingGame(true)}
                    />
                  )}
                  {room.gameId === "drawing" && (
                    <DrawingBoard
                      room={room}
                      currentUserId={userId || ""}
                      onEmit={emit}
                      onLeaveRoom={() => updateChangingGame(true)}
                    />
                  )}
                  {room.gameId === "quiz" && (
                    <QuizBoard
                      room={room}
                      currentUserId={userId || ""}
                      onEmit={emit}
                      onLeaveRoom={() => updateChangingGame(true)}
                    />
                  )}
                  {room.gameId === "catchpartner" && (
                    <CatchMyPartnerBoard
                      room={room}
                      currentUserId={userId || ""}
                      onEmit={emit}
                      onLeaveRoom={() => updateChangingGame(true)}
                    />
                  )}
                  {room.gameId === "match_draw" && (
                    <MatchDrawBoard
                      room={room}
                      currentUserId={userId || ""}
                      onEmit={emit}
                      onLeaveRoom={() => updateChangingGame(true)}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {/* Activity Content Block */}
          {room.type === "activity" && (
            <ActivityBoard
              room={room}
              currentUserId={userId || ""}
              onEmit={emit}
              onLeaveRoom={leaveRoom}
            />
          )}

          {/* Watch Together Content Block */}
          {room.type === "watch" && (
            <WatchBoard
              room={room}
              currentUserId={userId || ""}
              onEmit={emit}
              onLeaveRoom={leaveRoom}
            />
          )}

          {/* Listen Together (Music) Content Block */}
          {room.type === "music" && (
            <ListenBoard
              room={room}
              currentUserId={userId || ""}
              onEmit={emit}
              onLeaveRoom={leaveRoom}
            />
          )}

          {/* Room Live WhatsApp Chat for Games & Activities */}
          {(room.type === "game" || room.type === "activity") && (
            <TogetherChatBox
              comments={getRoomComments()}
              currentUserId={userId || ""}
              hostId={room.hostId}
              onSendMessage={handleRoomSendComment}
              title={`${room.type === "game" ? "Game" : "Activity"} Room Live Chat`}
              accentColor={room.type === "game" ? "#8b5cf6" : "#ec4899"}
              collapsible={true}
              defaultExpanded={true}
            />
          )}
        </>
      )}

      {/* Participants List */}
      <div className="w-full bg-[var(--card)] rounded-2xl border border-[var(--border)] p-4">
        <h3 className="text-sm font-semibold text-[var(--foreground)] mb-3 flex items-center gap-2">
          <Users size={16} />
          Participants
        </h3>
        <div className="flex flex-col gap-2">
          {room.participants.map((pid) => {
            const isCurrentUser = pid === userId;
            const isParticipantHost = pid === room.hostId;
            const name = getParticipantName(pid);

            return (
              <div
                key={pid}
                className="flex items-center justify-between bg-[var(--muted)]/50 rounded-xl px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-[var(--accent)]/20 text-[var(--accent)] flex items-center justify-center font-bold text-[10px]">
                    {name.charAt(0).toUpperCase()}
                  </div>
                  <span className="font-medium text-[var(--foreground)]">
                    {name} {isCurrentUser && "(You)"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {isParticipantHost && (
                    <span className="flex items-center gap-1 bg-amber-500/10 text-amber-500 border border-amber-500/30 rounded-full px-2 py-0.5 text-[10px] font-medium">
                      <Crown size={10} />
                      Host
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Footer */}
      <div className="w-full flex items-center justify-end gap-2 pt-1">
        {isHost ? (
          <button
            onClick={() => setShowConfirm("close")}
            className="flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
          >
            <X size={14} />
            Close Room for All
          </button>
        ) : (
          <button
            onClick={() => setShowConfirm("leave")}
            className="flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-xl px-3 py-2 text-xs font-medium transition-colors cursor-pointer"
          >
            <LogOut size={14} />
            Leave Room Session
          </button>
        )}
      </div>

      {/* Confirmation Modal */}
      <AnimatePresence>
        {showConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowConfirm(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-5 max-w-sm w-full shadow-2xl flex flex-col gap-4"
            >
              <h3 className="text-base font-bold text-[var(--foreground)]">
                {showConfirm === "close" ? "Close Room for Everyone?" : "Leave Room Session?"}
              </h3>
              <p className="text-xs text-[var(--foreground)] opacity-70">
                {showConfirm === "close"
                  ? "This will end the session and disconnect all participants."
                  : "You will leave this room session. You can rejoin if the host keeps it open."}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowConfirm(null)}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--accent)] hover:text-white transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={showConfirm === "close" ? handleClose : handleLeave}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-rose-500 text-white hover:bg-rose-600 transition cursor-pointer"
                >
                  {showConfirm === "close" ? "Close Room" : "Leave"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Gamification Match Result & Level-Up Modal */}
      <GameResultModal
        isOpen={showResultModal}
        result={lastResult}
        currentUserId={userId || ""}
        onClose={dismissResultModal}
      />

      {/* Minimal modal shown to the second user while partner is switching games */}
      <AnimatePresence>
        {isPartnerSwitching && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[10000] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="bg-[var(--card)] border border-[var(--border)] rounded-2xl px-8 py-6 shadow-2xl"
            >
              <p className="text-sm font-bold text-[var(--foreground)] text-center">
                Switching game...
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default TogetherRoomShell;
