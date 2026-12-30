"use client";

import { useRef, useState } from "react";
import {
  Download,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import type {
  CardKind,
  ClientGameView,
  GameAction,
  ReplayBundle,
} from "@/game-engine";
import { CARD_DEFINITIONS, FACTION_LABELS } from "@/game-engine";

interface TestSandboxDrawerProps {
  open: boolean;
  onClose: () => void;
  gameView: ClientGameView;
  isHost: boolean;
  showBotHands: boolean;
  onToggleShowBotHands: (next: boolean) => void;
  onDebugAction: (action: GameAction) => void;
  onResetMatch: () => void;
  onExportReplay: () => void;
  onLoadReplay: (bundle: ReplayBundle) => void;
}

const CARD_KINDS = Object.keys(CARD_DEFINITIONS) as CardKind[];

export function TestSandboxDrawer({
  open,
  onClose,
  gameView,
  isHost,
  showBotHands,
  onToggleShowBotHands,
  onDebugAction,
  onResetMatch,
  onExportReplay,
  onLoadReplay,
}: TestSandboxDrawerProps) {
  const [targetSeat, setTargetSeat] = useState<number>(
    Math.max(0, gameView.viewerSeat)
  );
  const [cardKind, setCardKind] = useState<CardKind>("slash_normal");
  const defaultPrimary = gameView.generalCatalog[0];
  const defaultDeputy =
    gameView.generalCatalog.find(
      (g) =>
        defaultPrimary &&
        g.name !== defaultPrimary.name &&
        g.faction === defaultPrimary.faction
    ) ?? gameView.generalCatalog[1];

  const [primaryId, setPrimaryId] = useState<string>(
    defaultPrimary?.id ?? "gz_cao_cao"
  );
  const [deputyId, setDeputyId] = useState<string>(
    defaultDeputy?.id ?? "gz_guo_jia"
  );
  const [markKey, setMarkKey] = useState<string>("bao_le");
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const actorSeat = Math.max(0, gameView.viewerSeat);

  return (
    <div className="fixed inset-y-0 left-0 z-50 flex w-full max-w-sm flex-col border-r border-amber-500/35 bg-[#16120f]/95 text-stone-100 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-amber-500/20 px-4 py-3">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-amber-300" />
          <h3 className="text-sm font-black text-amber-200">
            Test Sandbox & Replay
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-stone-400 hover:bg-stone-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {!gameView.config.debugMode && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-3 text-amber-200">
            Phòng này chưa bật <strong>Chế độ Test</strong> khi tạo phòng. Bạn vẫn có thể xuất Replay để kiểm tra.
          </div>
        )}

        {/* Target Seat Selector */}
        {gameView.config.debugMode && isHost && (
          <>
            <div className="space-y-1.5">
              <label className="font-bold text-amber-200">Ghế tác động</label>
              <select
                value={targetSeat}
                onChange={(e) => setTargetSeat(Number(e.target.value))}
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-2 text-stone-100"
              >
                {gameView.players.map((p) => (
                  <option key={p.seatIndex} value={p.seatIndex}>
                    Ghế {p.seatIndex + 1}: {p.displayName} ({p.hp}/{p.hpMax} HP)
                  </option>
                ))}
              </select>
            </div>

            {/* Bot Visibility Toggle */}
            <button
              type="button"
              onClick={() => onToggleShowBotHands(!showBotHands)}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 font-semibold transition-colors ${
                showBotHands
                  ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                  : "border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-400/50"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {showBotHands ? (
                  <Eye className="h-4 w-4" />
                ) : (
                  <EyeOff className="h-4 w-4" />
                )}
                Soi bài & tướng úp của Bot AI
              </span>
              <span>{showBotHands ? "BẬT" : "TẮT"}</span>
            </button>

            {/* Give Card */}
            <div className="space-y-2 rounded-xl border border-stone-800 bg-black/35 p-3">
              <p className="font-bold text-amber-200">Lấy lá bài bất kỳ từ chồng bài</p>
              <select
                value={cardKind}
                onChange={(e) => setCardKind(e.target.value as CardKind)}
                className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5"
              >
                {CARD_KINDS.map((k) => (
                  <option key={k} value={k}>
                    [{CARD_DEFINITIONS[k].name}]
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onDebugAction({
                      type: "debug_give_card",
                      seatIndex: actorSeat,
                      targetSeat,
                      cardKind,
                      destination: "hand",
                    })
                  }
                  className="rounded-lg bg-amber-600/80 px-2.5 py-1.5 font-bold text-black hover:bg-amber-500"
                >
                  Đưa lên tay
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDebugAction({
                      type: "debug_give_card",
                      seatIndex: actorSeat,
                      targetSeat,
                      cardKind,
                      destination: "top_of_deck",
                    })
                  }
                  className="rounded-lg border border-amber-500/40 bg-stone-900 px-2.5 py-1.5 font-bold text-amber-200 hover:bg-stone-800"
                >
                  Đặt đỉnh rút
                </button>
              </div>
            </div>

            {/* Swap Generals */}
            <div className="space-y-2 rounded-xl border border-stone-800 bg-black/35 p-3">
              <p className="font-bold text-amber-200">Đổi tướng tự do (Chính thức)</p>
              <div className="space-y-1.5">
                <select
                  value={primaryId}
                  onChange={(e) => setPrimaryId(e.target.value)}
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5"
                >
                  {gameView.generalCatalog.map((g) => (
                    <option key={g.id} value={g.id}>
                      Chủ: {g.name} ({FACTION_LABELS[g.faction]}, {g.hp}♥)
                    </option>
                  ))}
                </select>
                {gameView.config.mode === "guozhan" && (
                  <select
                    value={deputyId}
                    onChange={(e) => setDeputyId(e.target.value)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5"
                  >
                    {gameView.generalCatalog.map((g) => (
                      <option key={g.id} value={g.id}>
                        Phó: {g.name} ({FACTION_LABELS[g.faction]}, {g.hp}♥)
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  onDebugAction({
                    type: "debug_set_generals",
                    seatIndex: actorSeat,
                    targetSeat,
                    primaryId,
                    deputyId: gameView.config.mode === "guozhan" ? deputyId : null,
                    reveal: true,
                  })
                }
                className="w-full rounded-lg bg-sky-600/80 px-3 py-1.5 font-bold text-white hover:bg-sky-500"
              >
                Áp dụng & Lật tướng ngay
              </button>
            </div>

            {/* Quick HP, Judge & Marks */}
            <div className="space-y-2 rounded-xl border border-stone-800 bg-black/35 p-3">
              <p className="font-bold text-amber-200">Kích thử Phán Xét / HP / Tiêu ký</p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onDebugAction({
                      type: "debug_adjust_hp",
                      seatIndex: actorSeat,
                      targetSeat,
                      delta: -1,
                    })
                  }
                  className="rounded-lg bg-red-600/80 py-1.5 font-bold text-white hover:bg-red-500"
                >
                  -1 HP
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDebugAction({
                      type: "debug_adjust_hp",
                      seatIndex: actorSeat,
                      targetSeat,
                      delta: 1,
                    })
                  }
                  className="rounded-lg bg-emerald-600/80 py-1.5 font-bold text-white hover:bg-emerald-500"
                >
                  +1 HP
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onDebugAction({
                      type: "debug_trigger_judge",
                      seatIndex: actorSeat,
                      targetSeat,
                      reason: "Test Phán Xét",
                    })
                  }
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-purple-600/80 py-1.5 font-bold text-white hover:bg-purple-500"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Phán xét
                </button>
              </div>
              <div className="flex gap-2">
                <select
                  value={markKey}
                  onChange={(e) => setMarkKey(e.target.value)}
                  className="flex-1 rounded-lg border border-stone-700 bg-stone-900 px-2 py-1"
                >
                  <option value="bao_le">[Bạo Lệ]</option>
                  <option value="am_duong_ngu">[Âm Dương Ngư]</option>
                  <option value="tien_phong">[Tiên phong]</option>
                  <option value="chau_lien">[Châu Liên]</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onDebugAction({
                      type: "debug_add_mark",
                      seatIndex: actorSeat,
                      targetSeat,
                      mark: markKey,
                      delta: 1,
                    })
                  }
                  className="rounded-lg border border-amber-500/40 bg-stone-900 px-2.5 py-1 font-bold text-amber-200 hover:bg-stone-800"
                >
                  +1
                </button>
              </div>
            </div>
          </>
        )}

        {/* Seeded Replay & Match Reset */}
        <div className="space-y-2 rounded-xl border border-stone-800 bg-black/35 p-3">
          <p className="font-bold text-amber-200">
            Seeded Replay (Seed: {gameView.rng.seed})
          </p>
          <p className="text-[11px] text-stone-400">
            Đã ghi nhận {gameView.actionHistory.length} hành động. Xuất JSON để tái hiện chính xác 100% tình huống lỗi luật.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportReplay}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-stone-900 py-1.5 font-bold text-amber-200 hover:bg-stone-800"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất Replay
            </button>
            <button
              type="button"
              disabled={!isHost}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-stone-900 py-1.5 font-bold text-sky-200 hover:bg-stone-800 disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" />
              Nạp Replay
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const text = await file.text();
                  const bundle = JSON.parse(text) as ReplayBundle;
                  onLoadReplay(bundle);
                } catch {
                  // ignore malformed JSON
                }
                e.target.value = "";
              }}
            />
          </div>

          {isHost && (
            <button
              type="button"
              onClick={onResetMatch}
              className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-950/40 py-2 font-bold text-red-200 hover:bg-red-900/50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset ván đấu mới ngay
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
