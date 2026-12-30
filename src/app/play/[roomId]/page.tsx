"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  Copy,
  Crown,
  LogIn,
  Play,
  Trash2,
  UserPlus,
  Wifi,
  WifiOff,
  Wrench,
} from "lucide-react";
import type { ReplayBundle } from "@/game-engine";
import { GameTable } from "@/components/game/GameTable";
import { useGameSocket, usePlayerIdentity } from "@/lib/game-client";

export default function PlayRoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = use(params);
  const cleanRoomId = roomId.toUpperCase();
  const router = useRouter();
  const { identity, archiveAccount, loading } = usePlayerIdentity();
  const [copied, setCopied] = useState(false);

  const handleDownloadReplay = (bundle: ReplayBundle) => {
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tqs-replay-${cleanRoomId}-${bundle.finalHash}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const {
    connected,
    room,
    gameView,
    yourSeatIndex,
    errorMessage,
    clearError,
    send,
  } = useGameSocket(handleDownloadReplay);

  // Auto join room once socket & identity are ready
  useEffect(() => {
    if (!connected || loading || !identity) return;
    send({
      type: "join_room",
      roomId: cleanRoomId,
      playerId: identity.playerId,
      displayName: identity.displayName,
      avatarUrl: identity.avatarUrl,
    });
  }, [connected, loading, identity, cleanRoomId, send]);

  const isHost = Boolean(room && identity && room.hostPlayerId === identity.playerId);

  const handleLeave = () => {
    if (identity) {
      send({
        type: "leave_room",
        roomId: cleanRoomId,
        playerId: identity.playerId,
      });
    }
    router.push("/play");
  };

  // Active Match View (Drafting / Playing / Finished)
  if (room && gameView && identity) {
    return (
      <>
        {errorMessage && (
          <div className="fixed left-1/2 top-14 z-50 -translate-x-1/2 rounded-xl border border-red-400/70 bg-red-950/95 px-4 py-2 text-xs font-bold text-red-100 shadow-2xl">
            {errorMessage}
            <button
              type="button"
              onClick={clearError}
              className="ml-3 underline"
            >
              Đóng
            </button>
          </div>
        )}
        <GameTable
          room={room}
          gameView={gameView}
          yourSeatIndex={yourSeatIndex}
          isHost={isHost}
          isAdmin={archiveAccount?.role === "admin"}
          onAction={(action) =>
            send({
              type: "game_action",
              roomId: room.id,
              playerId: identity.playerId,
              action,
            })
          }
          onToggleShowBotHands={(next) =>
            send({
              type: "update_room_settings",
              roomId: room.id,
              playerId: identity.playerId,
              showBotHands: next,
            })
          }
          onResetMatch={() =>
            send({
              type: "reset_match",
              roomId: room.id,
              playerId: identity.playerId,
            })
          }
          onExportReplay={() =>
            send({
              type: "request_replay_export",
              roomId: room.id,
              playerId: identity.playerId,
            })
          }
          onLoadReplay={(bundle) =>
            send({
              type: "load_replay",
              roomId: room.id,
              playerId: identity.playerId,
              bundle,
            })
          }
          onLeaveRoom={handleLeave}
        />
      </>
    );
  }

  // Waiting Room Lobby
  return (
    <div
      className="min-h-screen w-full text-stone-100"
      style={{
        background:
          "radial-gradient(ellipse at 50% 0%, #244844 0%, #122424 40%, #0b0e11 100%)",
      }}
    >
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/play"
              onClick={handleLeave}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-xs font-bold text-stone-200 hover:border-amber-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Sảnh chờ
            </Link>
            <div>
              <h1 className="text-xl font-black text-amber-200">
                {room?.name ?? `Phòng ${cleanRoomId}`}
              </h1>
              <p className="text-xs text-stone-400">
                Mã phòng:{" "}
                <span className="font-mono font-bold text-amber-300">
                  {cleanRoomId}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!archiveAccount && !loading && (
              <Link
                href={`/login?next=${encodeURIComponent(`/play/${cleanRoomId}`)}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30"
              >
                <LogIn className="h-3.5 w-3.5" />
                Đăng nhập Archive
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Đã copy link mời!" : "Copy link mời"}
            </button>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                connected
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-red-400/40 bg-red-500/15 text-red-200"
              }`}
            >
              {connected ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {connected ? "Online" : "Offline"}
            </span>
          </div>
        </div>

        {errorMessage && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-red-500/50 bg-red-950/50 px-4 py-3 text-xs text-red-200">
            <span>{errorMessage}</span>
            <button type="button" onClick={clearError} className="underline">
              Đóng
            </button>
          </div>
        )}

        {!room ? (
          <div className="mt-10 rounded-2xl border border-stone-800 bg-black/40 p-10 text-center text-sm text-stone-300">
            Đang kết nối vào phòng <span className="font-mono text-amber-300">{cleanRoomId}</span>...
            <div className="mt-4">
              <Link
                href="/play"
                className="text-xs font-bold text-amber-300 underline"
              >
                Quay về sảnh tạo phòng mới
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Settings Summary */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-black/40 p-4 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-amber-500/20 px-2.5 py-1 font-bold text-amber-200">
                  {room.mode === "guozhan" ? "Quốc Chiến (2 tướng)" : "Vương Triều (1 tướng)"}
                </span>
                <span className="rounded-lg bg-stone-800 px-2.5 py-1 font-bold text-stone-200">
                  {room.seats.length}/{room.maxSeats} ghế
                </span>
                <span className="rounded-lg bg-teal-500/20 px-2.5 py-1 font-bold text-teal-200">
                  Xào lại bài: {room.mulliganLimit === 0 ? "Tắt" : `${room.mulliganLimit} lần`}
                </span>
                {isHost && identity && (
                  <select
                    aria-label="Số lần xào lại bài khởi đầu"
                    value={room.mulliganLimit}
                    onChange={(e) =>
                      send({
                        type: "update_room_settings",
                        roomId: room.id,
                        playerId: identity.playerId,
                        mulliganLimit: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-teal-400/40 bg-stone-900 px-2 py-1 text-[11px] font-bold text-teal-200 focus:border-amber-400 focus:outline-none"
                  >
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        Mulligan: {n === 0 ? "Tắt" : `${n} lần`}
                      </option>
                    ))}
                  </select>
                )}
                {isHost && identity ? (
                  <>
                    <select
                      aria-label="Thời gian chọn tướng"
                      value={room.draftTimeoutSeconds ?? 120}
                      onChange={(e) =>
                        send({
                          type: "update_room_settings",
                          roomId: room.id,
                          playerId: identity.playerId,
                          draftTimeoutSeconds: Number(e.target.value),
                        })
                      }
                      className="rounded-lg border border-amber-400/35 bg-stone-900 px-2 py-1 text-[11px] font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                    >
                      {[60, 90, 120, 180, 0].map((v) => (
                        <option key={v} value={v}>
                          Chọn tướng: {v === 0 ? "∞" : `${v}s`}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Thời gian lượt đánh"
                      value={room.turnTimeoutSeconds ?? 60}
                      onChange={(e) =>
                        send({
                          type: "update_room_settings",
                          roomId: room.id,
                          playerId: identity.playerId,
                          turnTimeoutSeconds: Number(e.target.value),
                        })
                      }
                      className="rounded-lg border border-amber-400/35 bg-stone-900 px-2 py-1 text-[11px] font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                    >
                      {[30, 45, 60, 90, 120, 0].map((v) => (
                        <option key={v} value={v}>
                          Lượt: {v === 0 ? "∞" : `${v}s`}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Thời gian phản hồi"
                      value={room.responseTimeoutSeconds ?? 30}
                      onChange={(e) =>
                        send({
                          type: "update_room_settings",
                          roomId: room.id,
                          playerId: identity.playerId,
                          responseTimeoutSeconds: Number(e.target.value),
                        })
                      }
                      className="rounded-lg border border-amber-400/35 bg-stone-900 px-2 py-1 text-[11px] font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                    >
                      {[15, 20, 30, 45, 60, 0].map((v) => (
                        <option key={v} value={v}>
                          Phản hồi: {v === 0 ? "∞" : `${v}s`}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                    ⏱ Chọn:{" "}
                    {(room.draftTimeoutSeconds ?? 120) === 0
                      ? "∞"
                      : `${room.draftTimeoutSeconds ?? 120}s`}{" "}
                    · Lượt:{" "}
                    {(room.turnTimeoutSeconds ?? 60) === 0
                      ? "∞"
                      : `${room.turnTimeoutSeconds ?? 60}s`}{" "}
                    · Phản hồi:{" "}
                    {(room.responseTimeoutSeconds ?? 30) === 0
                      ? "∞"
                      : `${room.responseTimeoutSeconds ?? 30}s`}
                  </span>
                )}
                {room.debugMode && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-200">
                    <Wrench className="h-3.5 w-3.5" />
                    Chế độ Test Sandbox
                  </span>
                )}
              </div>

              {isHost && identity && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={room.seats.length >= room.maxSeats}
                    onClick={() =>
                      send({
                        type: "add_bot",
                        roomId: room.id,
                        playerId: identity.playerId,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 px-3.5 py-1.5 font-bold text-sky-200 hover:bg-sky-500/35 disabled:opacity-40"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    + Thêm Bot AI
                  </button>
                  <button
                    type="button"
                    disabled={room.seats.length < 2}
                    onClick={() =>
                      send({
                        type: "start_match",
                        roomId: room.id,
                        playerId: identity.playerId,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/70 bg-gradient-to-b from-amber-400 to-amber-600 px-5 py-1.5 font-black text-stone-950 shadow hover:from-amber-300 hover:to-amber-500 disabled:opacity-40"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    BẮT ĐẦU TRẬN ĐẤU
                  </button>
                </div>
              )}
            </div>

            {/* Seat Grid (2–8 Seats) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Array.from({ length: room.maxSeats }).map((_, idx) => {
                const seat = room.seats[idx];
                return (
                  <div
                    key={idx}
                    className={`flex items-center justify-between rounded-xl border p-4 ${
                      seat
                        ? "border-amber-500/30 bg-[#18130f]/90"
                        : "border-dashed border-stone-700 bg-black/25"
                    }`}
                  >
                    {seat ? (
                      <>
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 font-black text-amber-200">
                            {seat.isBot ? (
                              <Bot className="h-5 w-5 text-sky-300" />
                            ) : (
                              idx + 1
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-amber-50">
                                {seat.displayName}
                              </span>
                              {seat.isHost && (
                                <Crown className="h-3.5 w-3.5 text-amber-400" />
                              )}
                              {seat.playerId === identity?.playerId && (
                                <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-stone-400">
                              Ghế {idx + 1} ·{" "}
                              {seat.isBot
                                ? "Bot AI tự động"
                                : seat.connected
                                  ? "Đã kết nối"
                                  : "Mất kết nối"}
                            </p>
                          </div>
                        </div>

                        {isHost && seat.isBot && identity && (
                          <button
                            type="button"
                            onClick={() =>
                              send({
                                type: "remove_bot",
                                roomId: room.id,
                                playerId: identity.playerId,
                                seatIndex: seat.seatIndex,
                              })
                            }
                            title="Xóa Bot"
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-red-950/60 hover:text-red-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </>
                    ) : (
                      <div className="flex w-full items-center justify-between text-xs text-stone-500">
                        <span>Ghế {idx + 1} — Đang chờ người chơi hoặc Bot AI...</span>
                        {isHost && identity && (
                          <button
                            type="button"
                            onClick={() =>
                              send({
                                type: "add_bot",
                                roomId: room.id,
                                playerId: identity.playerId,
                              })
                            }
                            className="rounded border border-stone-700 px-2 py-1 text-[11px] text-stone-300 hover:border-sky-400 hover:text-sky-200"
                          >
                            + Bot
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
