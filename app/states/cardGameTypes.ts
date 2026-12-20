export type CardSuit = "hearts" | "diamonds" | "clubs" | "spades";
export type CardRank = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";

export interface CardInstance {
  id: string;
  suit: CardSuit;
  rank: CardRank;
}

export interface CardGameRulesSnapshot {
  startingHandSize: number;
  playDrawnCardImmediately: boolean;
  emptyDrawPileRule: "reshuffle_keep_top" | "end_compare_hand";
  finalCardRule: "normal_win" | "must_match_rank_or_suit";
  turnTimeoutSec: number;
  matchExpiryMin: number;
  reconnectGraceSec: number;
  allowRematch: boolean;
  rematchCooldownSec: number;
}

export interface CardGameRewardsSnapshot {
  participationEnabled: boolean;
  participationPoints: number;
  winEnabled: boolean;
  winPoints: number;
  lossEnabled: boolean;
  lossPoints: number;
  streakEnabled: boolean;
  streakBonusPerWin: number;
  maxStreakBonus: number;
}

export interface CardGameLobbyItem {
  key: string;
  title: string;
  description: string;
  icon: string;
  category: string;
  enabled: boolean;
  configVersion: number;
  rules: CardGameRulesSnapshot;
  rewardsConfig: CardGameRewardsSnapshot;
  pairProgress: {
    combinedEligiblePoints: number;
    combinedWins: number;
    matchesPlayed: number;
    currentStreak: number;
    level: number;
    unlocked: boolean;
  };
}

export interface CardMatchPublicState {
  activeCard?: CardInstance | null;
  discardCount?: number;
  drawCount?: number;
  handCounts?: Record<string, number>;
  currentTurnUserId?: string | null;
  turnNumber?: number;
  hasPendingDrawnCard?: boolean;
  lastAction?: {
    type: string;
    actorUserId: string;
    card?: CardInstance;
    reshuffled?: boolean;
    canPlayDrawn?: boolean;
    at: number;
  } | null;
  status?: string;
  winnerUserId?: string | null;
  result?: { outcome: string; winnerUserId: string | null; reason: string } | null;
}

export interface CardMatchPrivateState {
  userId: string;
  hand: CardInstance[];
  pendingDrawnCardId: string | null;
  legalActions: {
    canPlay: string[];
    canDraw: boolean;
    canPass: boolean;
  };
}

export interface CardRewardSummary {
  eligible: boolean;
  ineligibleReason?: string | null;
  configVersion: number;
  totalPairAwarded: number;
  pairTotalPoints: number;
  pairLevel: number;
  pairWins: number;
  pairStreak: number;
  byUser: Record<
    string,
    {
      outcome: "win" | "loss" | "draw";
      entries: Array<{ type: string; points: number }>;
      totalAwarded: number;
      capApplied: boolean;
    }
  >;
}

export interface CardMatchView {
  matchId: string;
  gameKey: string;
  status: "waiting" | "setup" | "playing" | "finished" | "expired" | "invalidated";
  phase: string;
  participantUserIds: string[];
  hostUserId: string;
  acceptedUserIds: string[];
  readyUserIds: string[];
  firstPlayerSelection: "host" | "guest" | "random";
  stateVersion: number;
  configVersion: number;
  rulesSnapshot?: CardGameRulesSnapshot;
  rewardsSnapshot?: CardGameRewardsSnapshot;
  turnDeadlineAt?: string | null;
  publicState?: CardMatchPublicState;
  privateState?: CardMatchPrivateState | null;
  winnerUserId?: string | null;
  result?: { outcome: string; winnerUserId: string | null; reason: string } | null;
  rewardSummary?: CardRewardSummary | null;
}
