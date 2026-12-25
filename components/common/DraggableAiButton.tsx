"use client";

import React, { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "tripvahan_ai_fab_pos_v1";
const BUTTON_SIZE = 56; // 14 * 4px (w-14 h-14)
const EDGE_MARGIN = 12;
const DRAG_THRESHOLD_PX = 6;

interface Position {
  x: number;
  y: number;
}

interface DraggableAiButtonProps {
  onClick: () => void;
  label?: string;
}

function clampPosition(x: number, y: number): Position {
  if (typeof window === "undefined") return { x, y };
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BUTTON_SIZE - EDGE_MARGIN);
  return {
    x: Math.min(Math.max(EDGE_MARGIN, x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, y), maxY),
  };
}

function getDefaultPosition(): Position {
  if (typeof window === "undefined") return { x: 24, y: 24 };
  const bottomOffset = window.innerWidth < 768 ? 92 : 28;
  return clampPosition(
    window.innerWidth - BUTTON_SIZE - 20,
    window.innerHeight - BUTTON_SIZE - bottomOffset
  );
}

/**
 * Custom round Tripvahan emblem (no AI sparkle icon):
 * Winding highway road converging toward a warm sunrise destination pin.
 */
function TripvahanRoundLogo() {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="tvBadgeGrad" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D7E6E" />
          <stop offset="100%" stopColor="#064A42" />
        </linearGradient>
        <linearGradient id="tvGoldGrad" x1="24" y1="14" x2="40" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <clipPath id="tvCircleClip">
          <circle cx="32" cy="32" r="29" />
        </clipPath>
      </defs>

      {/* Outer crisp ring */}
      <circle cx="32" cy="32" r="30.5" fill="url(#tvBadgeGrad)" stroke="#FFFFFF" strokeWidth="2.5" />

      {/* Subtle inner compass hairline */}
      <circle cx="32" cy="32" r="25.5" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="1" />

      <g clipPath="url(#tvCircleClip)">
        {/* Distant rolling hills horizon */}
        <path
          d="M4 37C12 31 20 31 28 36C36 30 47 29 60 36V64H4V37Z"
          fill="#043A34"
          fillOpacity="0.7"
        />

        {/* Winding road leading toward destination pin */}
        <path
          d="M27.5 34.5C29 39 24.5 42.5 18 47.5L13 62H51L41.5 46.5C37.5 40.8 34.5 38.5 36 34.5H27.5Z"
          fill="#FFFFFF"
          fillOpacity="0.96"
        />

        {/* Dashed highway center line */}
        <path
          d="M32 37.5C31.5 41.5 29.5 44.5 27.5 48.5C26 51.5 24.5 55 24 58"
          stroke="#075E54"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="4 4"
        />

        {/* Destination route pin / sunrise beacon */}
        <path
          d="M32 13C26.75 13 22.5 17.2 22.5 22.4C22.5 28.9 32 36.2 32 36.2C32 36.2 41.5 28.9 41.5 22.4C41.5 17.2 37.25 13 32 13Z"
          fill="url(#tvGoldGrad)"
        />

        {/* Pin center cab/compass dot */}
        <circle cx="32" cy="22.3" r="4.1" fill="#064A42" />
        <circle cx="32" cy="22.3" r="1.6" fill="#FFFFFF" />
      </g>
    </svg>
  );
}

export default function DraggableAiButton({
  onClick,
  label = "Trip Assistant",
}: DraggableAiButtonProps) {
  const [pos, setPos] = useState<Position | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragState = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  // Load saved position or place at clean bottom-right default on client mount
  useEffect(() => {
    let initial = getDefaultPosition();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Position>;
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          initial = clampPosition(parsed.x, parsed.y);
        }
      }
    } catch {
      // Ignore invalid storage
    }
    setPos(initial);

    const onResize = () => {
      setPos((prev) => (prev ? clampPosition(prev.x, prev.y) : getDefaultPosition()));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pos) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      state.moved = true;
    }

    const next = clampPosition(state.originX + dx, state.originY + dy);
    setPos(next);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Already released
    }

    const wasDrag = state.moved;
    dragState.current = null;
    setIsDragging(false);

    if (pos) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
      } catch {
        // Non-blocking
      }
    }

    if (!wasDrag) {
      onClick();
    }
  };

  if (!pos) return null;

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        touchAction: "none",
      }}
      aria-label={label}
      title={`${label} (drag to move)`}
      className={`group fixed z-40 w-14 h-14 rounded-full p-0 bg-transparent shadow-xl flex items-center justify-center select-none transition-transform duration-150 print:hidden ${
        isDragging ? "cursor-grabbing scale-110 shadow-2xl" : "cursor-grab hover:scale-105 hover:shadow-2xl"
      }`}
    >
      <TripvahanRoundLogo />
      <span className="sr-only">{label}</span>

      {/* Subtle hover label (desktop) */}
      <span
        className={`pointer-events-none hidden md:block absolute right-16 whitespace-nowrap px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[11px] font-medium shadow-md transition-opacity ${
          isDragging ? "opacity-0" : "opacity-0 group-hover:opacity-100"
        }`}
      >
        {label}
      </span>
    </button>
  );
}
