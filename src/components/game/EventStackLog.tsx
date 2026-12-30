"use client";

import { useState } from "react";
import { Layers, ScrollText, X } from "lucide-react";
import type { ClientGameView, GameLogEntry } from "@/game-engine";

interface EventStackLogProps {
  gameView: ClientGameView;
  open: boolean;
  onClose: () => void;
}

const LOG_KIND_STYLE: Record<GameLogEntry["kind"], string> = {
  system: "text-amber-300",
  action: "text-stone-100",
  skill: "text-sky-300",
  damage: "text-red-400",
  judge: "text-purple-300",
  stack: "text-emerald-300/90 font-mono text-[11px]",
  debug: "text-fuchsia-300 font-mono text-[11px]",
};

export function EventStackLog({ gameView, open, onClose }: EventStackLogProps) {
  const [tab, setTab] = useState<"battle" | "stack">("battle");
  if (!open) return null;

  const visibleLogs =
    tab === "battle"
      ? gameView.logs.filter((l) => l.kind !== "stack")
      : gameView.logs;

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-amber-500/30 bg-[#14110f]/95 text-stone-100 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-amber-500/20 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("battle")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              tab === "battle"
                ? "bg-amber-500/25 text-amber-200 border border-amber-400/50"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            Nhật ký chiến đấu
          </button>
          <button
            type="button"
            onClick={() => setTab("stack")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              tab === "stack"
                ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/50"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Ngăn xếp ({gameView.stack.length})
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {tab === "stack" && (
        <div className="border-b border-emerald-500/20 bg-emerald-950/20 p-3 text-xs">
          <p className="mb-1.5 font-bold text-emerald-300">
            Ngăn xếp hiện tại (LIFO — đỉnh ở trên cùng):
          </p>
          {gameView.stack.length === 0 ? (
            <p className="text-stone-400">Ngăn xếp trống.</p>
          ) : (
            <div className="space-y-1 max-h-36 overflow-y-auto font-mono text-[11px]">
              {[...gameView.stack].reverse().map((frame, idx) => (
                <div
                  key={idx}
                  className="rounded border border-emerald-500/25 bg-black/40 px-2 py-1 text-emerald-100"
                >
                  #{gameView.stack.length - idx} [{frame.kind}]{" "}
                  {"phase" in frame ? `phase=${frame.phase}` : ""}
                  {"stage" in frame ? `stage=${frame.stage}` : ""}
                  {"timing" in frame ? `timing=${frame.timing}` : ""}
                </div>
              ))}
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-stone-400">
            <span>Seed: {gameView.rng.seed}</span>
            <span>RNG calls: {gameView.rng.calls}</span>
            <span>Modifiers: {gameView.modifiers.length}</span>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {[...visibleLogs].reverse().map((log) => (
          <div
            key={log.id}
            className="rounded-lg border border-stone-800/80 bg-black/35 px-3 py-2 text-xs leading-relaxed"
          >
            <div className="flex items-center justify-between text-[10px] text-stone-500 mb-0.5">
              <span>Vòng {log.round} · #{log.id}</span>
              {log.stackDepth !== undefined && tab === "stack" && (
                <span>depth={log.stackDepth}</span>
              )}
            </div>
            <p className={LOG_KIND_STYLE[log.kind]}>{log.text}</p>
            {log.detail && tab === "stack" && (
              <p className="mt-0.5 text-[10px] text-stone-400">{log.detail}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
