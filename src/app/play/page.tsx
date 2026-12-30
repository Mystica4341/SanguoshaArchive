"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bot,
  Crop,
  Layers,
  LogIn,
  Plus,
  RefreshCw,
  ShieldCheck,
  Swords,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  Wrench,
} from "lucide-react";
import type { GameMode } from "@/game-engine";
import {
  getGameServerHealthHttpUrl,
  getWebSocketUrl,
  useGameSocket,
  usePlayerIdentity,
} from "@/lib/game-client";
import { PlayingDeckModal } from "@/components/game/PlayingDeckModal";

export default function PlayLobbyPage() {
  const router = useRouter();
  const {
    identity,
    archiveAccount,
    loading,
    updateGuestName,
    switchToFreshGuest,
    useArchiveAccount,
  } = usePlayerIdentity();
  const { connected, rooms, room, errorMessage, clearError, send } =
    useGameSocket();

  const [roomName, setRoomName] = useState("Bàn Test Quốc Chiến");
  const [mode, setMode] = useState<GameMode>("guozhan");
  const [maxSeats, setMaxSeats] = useState<number>(2);
  const [mulliganLimit, setMulliganLimit] = useState<number>(1);
  const [draftTimeoutSeconds, setDraftTimeoutSeconds] = useState<number>(120);
  const [turnTimeoutSeconds, setTurnTimeoutSeconds] = useState<number>(60);
  const [responseTimeoutSeconds, setResponseTimeoutSeconds] =
    useState<number>(30);
  const [debugMode, setDebugMode] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState("");
  const [guestNameInput, setGuestNameInput] = useState("");
  const [deckOpen, setDeckOpen] = useState(false);

  useEffect(() => {
    if (identity) {
      setGuestNameInput(identity.displayName);
    }
  }, [identity]);

  useEffect(() => {
    if (connected) {
      send({ type: "list_rooms" });
    }
  }, [connected, send]);

  // Navigate automatically once create_room / join_room returns room_state
  useEffect(() => {
    if (room?.id) {
      router.push(`/play/${room.id}`);
    }
  }, [room?.id, router]);

  const handleCreateRoom = () => {
    if (!identity) return;
    clearError();
    send({
      type: "create_room",
      playerId: identity.playerId,
      displayName: guestNameInput.trim() || identity.displayName,
      avatarUrl: identity.avatarUrl,
      roomName,
      mode,
      maxSeats,
      debugMode,
      mulliganLimit,
      draftTimeoutSeconds,
      turnTimeoutSeconds,
      responseTimeoutSeconds,
    });
  };

  const handleJoinCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    router.push(`/play/${clean}`);
  };

  return (
    <div
      className="min-h-screen w-full text-stone-100"
      style={{
        background:
          "radial-gradient(ellipse at 50% 0%, #244844 0%, #122424 40%, #0b0e11 100%)",
      }}
    >
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-500/20 pb-5">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300/80 hover:text-amber-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Về Sanguosha Archive
            </Link>
            <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-black tracking-wide text-amber-200 sm:text-3xl">
              <Swords className="h-7 w-7 text-amber-400" />
              Tam Quốc Sát Online · Test Arena
            </h1>
            <p className="mt-1 text-xs text-stone-300 sm:text-sm">
              Full Rules Engine · Skill Framework API · Phòng 2–8 người + Bot AI · Bộ bài 110 lá (Cơ bản, Cẩm nang, 5 ô Trang bị, 8 Chiến mã &amp; Bảo vật)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDeckOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30 transition-colors"
            >
              <Layers className="h-4 w-4 text-amber-300" />
              Kho Tướng &amp; Bài
            </button>
            {archiveAccount?.role === "admin" && (
              <>
                <Link
                  href="/play/studio"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 transition-colors"
                >
                  <Wrench className="h-4 w-4 text-emerald-300" />
                  Game Studio (Admin)
                </Link>
                <Link
                  href="/play/portrait-cropper"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-purple-400/60 bg-purple-500/15 px-3.5 py-1.5 text-xs font-bold text-purple-200 hover:bg-purple-500/30 transition-colors"
                >
                  <Crop className="h-4 w-4 text-purple-300" />
                  Cắt ảnh tướng (Admin)
                </Link>
              </>
            )}
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${
                connected
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                  : "border-red-400/50 bg-red-500/15 text-red-200"
              }`}
            >
              {connected ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  Game Server Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  Đang kết nối Server (ws:3001)...
                </>
              )}
            </div>
          </div>
        </div>

        {!connected && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/40 p-4 text-xs text-amber-100">
            <p className="font-bold">
              Chưa kết nối được tới Game WebSocket Server ({getWebSocketUrl()}).
            </p>
            {typeof window !== "undefined" &&
            window.location.hostname.includes("devtunnels.ms") ? (
              <div className="mt-2 space-y-1.5 text-amber-200/90">
                <p>
                  Bạn đang vào qua <b>VS Code Dev Tunnels</b>. Hãy chắc chắn chủ phòng đã bật{" "}
                  <b>Visibility = Public</b> cho cả 2 port <code>3000</code> và <code>3001</code>, sau đó bấm nút dưới để xác nhận cổng 3001 rồi quay lại F5 trang này:
                </p>
                <a
                  href={getGameServerHealthHttpUrl()}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-500/20 px-3 py-1.5 font-bold text-amber-200 hover:bg-amber-500/30"
                >
                  🔓 Mở cổng Game Server (bấm Continue rồi quay lại)
                </a>
              </div>
            ) : (
              <p className="mt-1 text-amber-200/80">
                Khi chạy local, hãy dùng lệnh{" "}
                <code className="rounded bg-black/60 px-1.5 py-0.5 text-amber-300">
                  npm run dev:game
                </code>{" "}
                (hoặc mở thêm terminal chạy{" "}
                <code className="rounded bg-black/60 px-1.5 py-0.5 text-amber-300">
                  npm run game:server
                </code>
                ) để khởi động WebSocket Server.
              </p>
            )}
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-red-500/50 bg-red-950/50 px-4 py-3 text-xs text-red-200">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={clearError}
              className="font-bold underline"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Identity Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/25 bg-black/40 p-4 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            {identity?.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={identity.avatarUrl}
                alt={identity.displayName}
                className="h-11 w-11 rounded-full border border-amber-400/60 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-400/50 bg-amber-500/20 font-black text-amber-200">
                {loading ? "..." : (identity?.displayName.slice(0, 1) ?? "K")}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-stone-400">
                  Danh tính phòng chơi:
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    identity?.isGuest
                      ? "bg-stone-700 text-stone-200"
                      : "bg-emerald-500/25 text-emerald-200"
                  }`}
                >
                  {identity?.isGuest
                    ? "Khách (Guest)"
                    : identity?.role === "admin"
                      ? "Archive · Admin"
                      : "Tài khoản Archive"}
                </span>
              </div>
              {identity?.isGuest ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <input
                    value={guestNameInput}
                    onChange={(e) => {
                      setGuestNameInput(e.target.value);
                      updateGuestName(e.target.value);
                    }}
                    placeholder="Nhập tên hiển thị..."
                    className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-xs font-bold text-amber-100 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={switchToFreshGuest}
                    className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-stone-300 hover:border-amber-400"
                  >
                    Đổi ID khách
                  </button>
                  {archiveAccount && (
                    <button
                      type="button"
                      onClick={useArchiveAccount}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Dùng tài khoản {archiveAccount.displayName}
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-amber-100">
                    {identity?.displayName}
                  </p>
                  <button
                    type="button"
                    onClick={switchToFreshGuest}
                    className="rounded border border-stone-700 bg-stone-900/80 px-2 py-0.5 text-[10px] font-semibold text-stone-400 hover:border-amber-400 hover:text-stone-200"
                  >
                    Tạo Khách test tab phụ
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!archiveAccount && !loading && (
              <Link
                href="/login?next=/play"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/20 px-3.5 py-2 text-xs font-black text-amber-200 hover:bg-amber-500 hover:text-black transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" />
                Đăng nhập Archive (Discord / Google)
              </Link>
            )}
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[400px_1fr]">
          {/* Create Room Card */}
          <div className="rounded-2xl border border-amber-500/30 bg-[#15120f]/90 p-5 shadow-xl">
            <h2 className="flex items-center gap-2 text-base font-black text-amber-200">
              <Plus className="h-4 w-4 text-amber-400" />
              Tạo Phòng Mới
            </h2>

            <div className="mt-4 space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-bold text-stone-300">
                  Tên phòng
                </label>
                <input
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-stone-100 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-stone-300">
                  Chế độ chơi
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode("guozhan")}
                    className={`rounded-xl border p-2.5 text-left transition-all ${
                      mode === "guozhan"
                        ? "border-amber-400 bg-amber-500/20 text-amber-100"
                        : "border-stone-700 bg-stone-900/70 text-stone-400 hover:border-stone-500"
                    }`}
                  >
                    <p className="font-black">Quốc Chiến</p>
                    <p className="mt-0.5 text-[10px] opacity-80">
                      2 tướng úp/mở · 0.5 máu
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("identity")}
                    className={`rounded-xl border p-2.5 text-left transition-all ${
                      mode === "identity"
                        ? "border-amber-400 bg-amber-500/20 text-amber-100"
                        : "border-stone-700 bg-stone-900/70 text-stone-400 hover:border-stone-500"
                    }`}
                  >
                    <p className="font-black">Vương Triều</p>
                    <p className="mt-0.5 text-[10px] opacity-80">
                      1 tướng · khung chuẩn VT
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center justify-between font-bold text-stone-300">
                  <span>Số ghế tối đa</span>
                  <span className="text-amber-300">{maxSeats} người</span>
                </label>
                <div className="grid grid-cols-7 gap-1.5">
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMaxSeats(n)}
                      className={`rounded-lg border py-1.5 font-black transition-colors ${
                        maxSeats === n
                          ? "border-amber-400 bg-amber-500 text-black"
                          : "border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-400/50"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center justify-between font-bold text-stone-300">
                  <span>Xào lại bài khởi đầu (Mulligan)</span>
                  <span className="text-amber-300">
                    {mulliganLimit === 0 ? "Tắt" : `${mulliganLimit} lần`}
                  </span>
                </label>
                <div className="grid grid-cols-6 gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMulliganLimit(n)}
                      className={`rounded-lg border py-1.5 font-black transition-colors ${
                        mulliganLimit === n
                          ? "border-emerald-400 bg-emerald-500 text-black"
                          : "border-stone-700 bg-stone-900 text-stone-300 hover:border-emerald-400/50"
                      }`}
                    >
                      {n === 0 ? "0" : `${n}x`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Timers (Draft / Turn / Response) */}
              <div className="space-y-2 rounded-xl border border-amber-500/20 bg-black/30 p-3">
                <p className="font-bold text-amber-200">
                  Thời gian mỗi pha (0 = Không giới hạn ∞)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-stone-400">
                      Chọn tướng (s)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      step={5}
                      value={draftTimeoutSeconds}
                      onChange={(e) =>
                        setDraftTimeoutSeconds(
                          Math.max(0, Math.min(600, Number(e.target.value) || 0))
                        )
                      }
                      className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-center font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                    />
                    <div className="mt-1 flex gap-1">
                      {[60, 120, 0].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setDraftTimeoutSeconds(v)}
                          className={`flex-1 rounded border py-0.5 text-[10px] font-bold ${
                            draftTimeoutSeconds === v
                              ? "border-amber-400 bg-amber-500 text-black"
                              : "border-stone-700 bg-stone-900 text-stone-400 hover:border-amber-400/50"
                          }`}
                        >
                          {v === 0 ? "∞" : `${v}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-stone-400">
                      Lượt đánh (s)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      step={5}
                      value={turnTimeoutSeconds}
                      onChange={(e) =>
                        setTurnTimeoutSeconds(
                          Math.max(0, Math.min(600, Number(e.target.value) || 0))
                        )
                      }
                      className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-center font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                    />
                    <div className="mt-1 flex gap-1">
                      {[45, 60, 0].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setTurnTimeoutSeconds(v)}
                          className={`flex-1 rounded border py-0.5 text-[10px] font-bold ${
                            turnTimeoutSeconds === v
                              ? "border-amber-400 bg-amber-500 text-black"
                              : "border-stone-700 bg-stone-900 text-stone-400 hover:border-amber-400/50"
                          }`}
                        >
                          {v === 0 ? "∞" : `${v}s`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-stone-400">
                      Phản hồi / Xào (s)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      step={5}
                      value={responseTimeoutSeconds}
                      onChange={(e) =>
                        setResponseTimeoutSeconds(
                          Math.max(0, Math.min(600, Number(e.target.value) || 0))
                        )
                      }
                      className="w-full rounded-lg border border-stone-700 bg-stone-900 px-2 py-1 text-center font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                    />
                    <div className="mt-1 flex gap-1">
                      {[20, 30, 0].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setResponseTimeoutSeconds(v)}
                          className={`flex-1 rounded border py-0.5 text-[10px] font-bold ${
                            responseTimeoutSeconds === v
                              ? "border-amber-400 bg-amber-500 text-black"
                              : "border-stone-700 bg-stone-900 text-stone-400 hover:border-amber-400/50"
                          }`}
                        >
                          {v === 0 ? "∞" : `${v}s`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/25 bg-black/35 p-3">
                <input
                  type="checkbox"
                  checked={debugMode}
                  onChange={(e) => setDebugMode(e.target.checked)}
                  className="mt-0.5 accent-amber-400"
                />
                <div>
                  <p className="inline-flex items-center gap-1 font-bold text-amber-200">
                    <Wrench className="h-3.5 w-3.5" />
                    Bật Chế độ Test (Debug Sandbox & Replay)
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-400">
                    Cho phép mở tự do kho tướng, lấy lá bài bất kỳ, soi bài Bot AI, kích Phán xét và xuất/nạp Replay JSON.
                  </p>
                </div>
              </label>

              <button
                type="button"
                disabled={!connected || loading}
                onClick={handleCreateRoom}
                className="w-full rounded-xl border border-amber-300/70 bg-gradient-to-b from-amber-400 to-amber-600 py-2.5 text-sm font-black text-stone-950 shadow-lg hover:from-amber-300 hover:to-amber-500 disabled:opacity-40"
              >
                TẠO PHÒNG & VÀO SẢNH CHỜ
              </button>
            </div>
          </div>

          {/* Right Column: Join by Code + Active Rooms List */}
          <div className="flex flex-col gap-5">
            {/* Join by Code */}
            <div className="rounded-2xl border border-amber-500/25 bg-[#15120f]/85 p-5">
              <h2 className="text-sm font-black text-amber-200">
                Vào nhanh bằng Mã phòng
              </h2>
              <div className="mt-3 flex gap-2">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === "Enter" && handleJoinCode(joinCode)}
                  placeholder="Nhập mã 6 ký tự (vd: AB12CD)..."
                  className="flex-1 rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 font-mono text-sm uppercase text-amber-100 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!connected || !joinCode.trim()}
                  onClick={() => handleJoinCode(joinCode)}
                  className="rounded-lg border border-amber-400/60 bg-amber-500/20 px-5 py-2 text-xs font-black text-amber-200 hover:bg-amber-500/35 disabled:opacity-40"
                >
                  Vào phòng
                </button>
              </div>
            </div>

            {/* Open Rooms List */}
            <div className="flex-1 rounded-2xl border border-amber-500/25 bg-[#15120f]/85 p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-black text-amber-200">
                  <Users className="h-4 w-4 text-amber-400" />
                  Danh sách phòng đang mở ({rooms.length})
                </h2>
                <button
                  type="button"
                  onClick={() => send({ type: "list_rooms" })}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-stone-300 hover:border-amber-400"
                >
                  <RefreshCw className="h-3 w-3" />
                  Làm mới
                </button>
              </div>

              {rooms.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-stone-700 py-10 text-center text-xs text-stone-400">
                  Chưa có phòng nào đang mở. Tạo phòng ở bên trái rồi bấm{" "}
                  <strong className="text-amber-200">+ Thêm Bot AI</strong> để test ngay!
                </div>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {rooms.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-800 bg-black/40 p-3.5 hover:border-amber-500/40"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-amber-300">
                            {r.id}
                          </span>
                          <span className="text-sm font-bold text-stone-100">
                            {r.name}
                          </span>
                          {r.debugMode && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                              TEST
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex items-center gap-3 text-[11px] text-stone-400">
                          <span>
                            {r.mode === "guozhan" ? "Quốc Chiến" : "Vương Triều"}
                          </span>
                          <span>
                            Ghế: {r.humanCount + r.botCount}/{r.maxSeats} (
                            <Bot className="inline h-3 w-3" /> {r.botCount} Bot)
                          </span>
                          <span>Chủ: {r.hostName}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleJoinCode(r.id)}
                        className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-4 py-1.5 text-xs font-black text-amber-200 hover:bg-amber-500 hover:text-black transition-colors"
                      >
                        {r.status === "waiting" ? "Tham gia" : "Xem / Vào lại"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Summary Footer */}
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 px-4 py-3 text-[11px] text-emerald-100/90 flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Kho tướng Test v1: <strong>24 tướng Chính thức độc nhất</strong> (6 Ngụy, 6 Thục, 6 Ngô, 6 Quần — đảm bảo chia không trùng cho cả bàn 2–8 người) tự động lấy chân dung & biến thể thật từ DB SanguoshaArchive.
              </span>
            </div>
          </div>
        </div>
      </div>

      <PlayingDeckModal
        open={deckOpen}
        onClose={() => setDeckOpen(false)}
        isAdmin={archiveAccount?.role === "admin"}
      />
    </div>
  );
}
