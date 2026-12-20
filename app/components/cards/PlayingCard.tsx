"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CardInstance, CardSuit } from "../../states/cardGameTypes";

const SUIT_META: Record<CardSuit, { symbol: string; colorClass: string; label: string }> = {
  hearts: { symbol: "♥", colorClass: "text-rose-500", label: "Hearts" },
  diamonds: { symbol: "♦", colorClass: "text-rose-500", label: "Diamonds" },
  clubs: { symbol: "♣", colorClass: "text-slate-900", label: "Clubs" },
  spades: { symbol: "♠", colorClass: "text-slate-900", label: "Spades" },
};

interface PlayingCardProps {
  card?: CardInstance | null;
  faceDown?: boolean;
  playable?: boolean;
  selected?: boolean;
  rejected?: boolean;
  pending?: boolean;
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  playable = false,
  selected = false,
  rejected = false,
  pending = false,
  compact = false,
  onClick,
  className = "",
}) => {
  const prefersReduced = useReducedMotion();
  const suit = card ? SUIT_META[card.suit] : null;
  const sizeClass = compact
    ? "w-14 h-20 sm:w-16 sm:h-24 text-xs"
    : "w-16 h-24 sm:w-20 sm:h-28 text-sm";

  const label = faceDown || !card ? "Face-down playing card" : `${card.rank} of ${suit?.label}`;

  return (
    <motion.button
      type="button"
      aria-label={label}
      disabled={!onClick}
      onClick={onClick}
      whileHover={
        !prefersReduced && onClick && playable
          ? { y: -12, scale: 1.05 }
          : undefined
      }
      whileTap={!prefersReduced && onClick ? { scale: 0.96 } : undefined}
      animate={
        rejected && !prefersReduced
          ? { x: [0, -8, 8, -6, 6, 0] }
          : selected
          ? { y: prefersReduced ? 0 : -10, scale: prefersReduced ? 1 : 1.04 }
          : { x: 0, y: 0, scale: 1 }
      }
      transition={{ duration: rejected ? 0.28 : 0.18 }}
      className={`relative select-none rounded-xl border shadow-md flex flex-col justify-between p-1.5 sm:p-2 transition-shadow ${sizeClass} ${
        faceDown
          ? "bg-gradient-to-br from-indigo-700 via-violet-700 to-slate-900 border-indigo-400/50 text-white"
          : "bg-white border-slate-300"
      } ${playable ? "ring-2 ring-emerald-400 shadow-emerald-500/30 cursor-pointer" : ""} ${
        pending ? "opacity-70 animate-pulse" : ""
      } ${onClick ? "focus:outline-none focus:ring-2 focus:ring-amber-400" : "cursor-default"} ${className}`}
    >
      {faceDown || !card || !suit ? (
        <div className="w-full h-full rounded-lg border border-white/20 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.16),transparent_70%)]">
          <span className="text-lg sm:text-xl opacity-90">🂠</span>
        </div>
      ) : (
        <>
          <div className={`flex flex-col items-start leading-none font-black ${suit.colorClass}`}>
            <span>{card.rank}</span>
            <span className="text-xs sm:text-sm">{suit.symbol}</span>
          </div>
          <div className={`text-xl sm:text-2xl self-center ${suit.colorClass}`}>
            {suit.symbol}
          </div>
          <div className={`flex flex-col items-end leading-none font-black rotate-180 ${suit.colorClass}`}>
            <span>{card.rank}</span>
            <span className="text-xs sm:text-sm">{suit.symbol}</span>
          </div>
        </>
      )}
    </motion.button>
  );
};
