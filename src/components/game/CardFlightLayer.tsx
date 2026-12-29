"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type {
  CardInstance,
  DamageElement,
  VisualGameEvent,
} from "@/game-engine";
import { gameAssetUrl } from "@/lib/game-assets";
import { gameAudio } from "@/lib/game-audio";
import { PlayingCard } from "./PlayingCard";

interface Point {
  x: number;
  y: number;
}

interface FlyingCardAnim {
  key: string;
  mode: "play" | "draw" | "discard" | "obtain";
  card?: CardInstance;
  badgeText?: string;
  from: Point;
  to: Point;
  end?: Point;
  fromRot: number;
  toRot: number;
  delayMs: number;
  durationMs: number;
}

interface TargetBeamAnim {
  key: string;
  from: Point;
  to: Point;
  color: string;
}

interface FloatingPopAnim {
  key: string;
  pos: Point;
  text: string;
  colorClass: string;
}

interface CardFlightLayerProps {
  visualEvents: VisualGameEvent[];
  viewerSeat: number;
  /** Optional exact screen origin captured when the local user clicked a card in hand */
  lastPlayedCardRectRef: React.MutableRefObject<Record<string, Point>>;
  /** Live screen coordinates of cards rendered in the center row before removal */
  centerCardRectsRef?: React.MutableRefObject<Record<string, Point>>;
  onSeatHitEffect?: (seatIndex: number, effect: "damage" | "recover") => void;
  onActiveFlightCardsChange?: (cardIds: string[]) => void;
}

function getCenterOf(selector: string): Point | null {
  if (typeof document === "undefined") return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function getSeatPoint(
  seatIndex: number,
  viewerSeat: number,
  preferHand: boolean
): Point {
  if (preferHand && seatIndex === viewerSeat) {
    const hand = getCenterOf("[data-hand-anchor]");
    if (hand) return hand;
  }
  const seat = getCenterOf(`[data-seat-anchor="${seatIndex}"]`);
  if (seat) return seat;
  return {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 640,
    y: typeof window !== "undefined" ? window.innerHeight / 2 : 360,
  };
}

function getBeamColor(label?: string): string {
  const lower = (label ?? "").toLowerCase();
  if (lower.includes("hỏa")) return "#f97316";
  if (lower.includes("lôi")) return "#a855f7";
  if (lower.includes("quá hà") || lower.includes("kỳ tập")) return "#14b8a6";
  if (lower.includes("đào") || lower.includes("cứu")) return "#22c55e";
  if (lower.includes("quyết đấu") || lower.includes("nam man") || lower.includes("vạn tiễn"))
    return "#ef4444";
  return "#f59e0b";
}

function formatDamagePop(
  amount: number,
  element?: DamageElement
): {
  text: string;
  colorClass: string;
} {
  if (element === "fire") {
    return { text: `-${amount} Hỏa`, colorClass: "text-orange-400" };
  }
  if (element === "thunder") {
    return { text: `-${amount} Lôi`, colorClass: "text-violet-300" };
  }
  return { text: `-${amount}`, colorClass: "text-red-400" };
}

export function CardFlightLayer({
  visualEvents,
  viewerSeat,
  lastPlayedCardRectRef,
  centerCardRectsRef,
  onSeatHitEffect,
  onActiveFlightCardsChange,
}: CardFlightLayerProps) {
  const lastSeenIdRef = useRef<number | null>(null);
  const fanIndexRef = useRef<number>(0);

  const [flights, setFlights] = useState<FlyingCardAnim[]>([]);
  const [beams, setBeams] = useState<TargetBeamAnim[]>([]);
  const [pops, setPops] = useState<FloatingPopAnim[]>([]);

  useEffect(() => {
    if (!onActiveFlightCardsChange) return;
    const ids = flights
      .filter((f) => f.mode === "play" && f.card)
      .map((f) => f.card!.instanceId);
    onActiveFlightCardsChange(ids);
  }, [flights, onActiveFlightCardsChange]);

  useEffect(() => {
    if (visualEvents.length === 0) return;

    // On first mount/reconnect, seed cursor so we don't replay stale historical events
    if (lastSeenIdRef.current === null) {
      lastSeenIdRef.current = visualEvents[visualEvents.length - 1].id;
      return;
    }

    const fresh = visualEvents.filter((ev) => ev.id > lastSeenIdRef.current!);
    if (fresh.length === 0) return;
    lastSeenIdRef.current = fresh[fresh.length - 1].id;

    const centerPt = getCenterOf("[data-center-anchor]") ?? {
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.48,
    };
    const drawPt = getCenterOf("[data-draw-pile-anchor]") ?? {
      x: window.innerWidth - 96,
      y: window.innerHeight * 0.46,
    };
    const discardPt = getCenterOf("[data-discard-pile-anchor]") ?? {
      x: window.innerWidth - 96,
      y: window.innerHeight * 0.54,
    };

    const newFlights: FlyingCardAnim[] = [];
    const newBeams: TargetBeamAnim[] = [];
    const newPops: FloatingPopAnim[] = [];

    for (const ev of fresh) {
      if (
        ev.kind === "play_card" ||
        ev.kind === "respond_card" ||
        ev.kind === "judge_card"
      ) {
        const cards = ev.cards ?? [];
        const baseFrom =
          ev.kind === "judge_card"
            ? drawPt
            : getSeatPoint(ev.actorSeat, viewerSeat, true);

        cards.forEach((card, idx) => {
          const capturedCardPt =
            ev.actorSeat === viewerSeat
              ? lastPlayedCardRectRef.current[card.instanceId]
              : undefined;
          const from = capturedCardPt ?? baseFrom;

          const slotOffset = ((fanIndexRef.current % 5) - 2) * 34;
          fanIndexRef.current += 1;
          const to: Point = {
            x: centerPt.x + slotOffset + idx * 26,
            y: centerPt.y + (idx % 2 === 0 ? -4 : 6),
          };

          newFlights.push({
            key: `play_${ev.id}_${card.instanceId}_${idx}`,
            mode: "play",
            card,
            badgeText: ev.label,
            from,
            to,
            end: to,
            fromRot: ev.actorSeat === viewerSeat ? -5 : 7,
            toRot: (slotOffset / 34) * 3,
            delayMs: idx * 80,
            durationMs: 460,
          });
        });

        // Audio cue for played/responded card (and ViewAs skill voice if any)
        if (ev.kind === "judge_card") {
          gameAudio.playSystem("pop-up");
        } else {
          if (ev.skillId) {
            gameAudio.playSkill(ev.skillId);
          }
          const spokenKind = ev.virtualKind ?? cards[0]?.kind;
          if (spokenKind) {
            gameAudio.playCard(spokenKind);
          }
        }

        // Draw animated targeting beam when acting on another seat
        const targets = (ev.targetSeats ?? []).filter(
          (t) => t !== ev.actorSeat
        );
        if (targets.length > 0) {
          const actorPt = getSeatPoint(ev.actorSeat, viewerSeat, false);
          for (const tSeat of targets) {
            newBeams.push({
              key: `beam_${ev.id}_${tSeat}`,
              from: actorPt,
              to: getSeatPoint(tSeat, viewerSeat, false),
              color: getBeamColor(ev.label),
            });
          }
        }
      } else if (ev.kind === "equip_card") {
        const cards = ev.cards ?? [];
        const seatPt = getSeatPoint(ev.actorSeat, viewerSeat, false);
        const handPt = getSeatPoint(ev.actorSeat, viewerSeat, true);
        cards.forEach((card, idx) => {
          const capturedCardPt =
            ev.actorSeat === viewerSeat
              ? lastPlayedCardRectRef.current[card.instanceId]
              : undefined;
          newFlights.push({
            key: `equip_${ev.id}_${card.instanceId}_${idx}`,
            mode: "obtain",
            card,
            badgeText: ev.label ?? "Trang bị",
            from: capturedCardPt ?? handPt,
            to: seatPt,
            fromRot: -6,
            toRot: 0,
            delayMs: idx * 70,
            durationMs: 560,
          });
        });
        gameAudio.playEquip(ev.equipSlot ?? "weapon");
      } else if (ev.kind === "obtain_cards") {
        const dest = getSeatPoint(ev.actorSeat, viewerSeat, true);
        const visibleCards = ev.cards ?? [];
        const totalCount = Math.min(
          6,
          Math.max(1, visibleCards.length || ev.count || 1)
        );

        const resolveOrigin = (card?: CardInstance): Point => {
          if (ev.sourceZone === "center" || ev.sourceZone === "limbo") {
            if (card && centerCardRectsRef?.current[card.instanceId]) {
              return centerCardRectsRef.current[card.instanceId];
            }
            return centerPt;
          }
          if (ev.sourceZone === "discard") {
            if (card && centerCardRectsRef?.current[card.instanceId]) {
              return centerCardRectsRef.current[card.instanceId];
            }
            return discardPt;
          }
          if (ev.sourceZone === "deck") return drawPt;
          if (ev.sourceSeat !== undefined) {
            return getSeatPoint(
              ev.sourceSeat,
              viewerSeat,
              ev.sourceZone === "hand"
            );
          }
          return centerPt;
        };

        if (visibleCards.length > 0) {
          // Face-up flight (from center/discard/equip, or visible hand transfer for sender/receiver/debug)
          visibleCards.slice(0, 6).forEach((card, idx) => {
            const from = resolveOrigin(card);
            const spreadX = (idx - (Math.min(6, visibleCards.length) - 1) / 2) * 28;
            newFlights.push({
              key: `obtain_up_${ev.id}_${card.instanceId}_${idx}`,
              mode: "obtain",
              card,
              badgeText: ev.label ?? "Thu lấy",
              from,
              to: { x: dest.x + spreadX, y: dest.y },
              fromRot: -4,
              toRot: (idx % 2 === 0 ? 1 : -1) * 3,
              delayMs: idx * 120,
              durationMs: 620,
            });
            setTimeout(() => gameAudio.playSystem("pop-up"), idx * 120);
          });
        } else {
          // Face-down card-back flight (hidden opponent-to-opponent hand transfer)
          const from = resolveOrigin();
          for (let i = 0; i < totalCount; i += 1) {
            const spreadX = (i - (totalCount - 1) / 2) * 26;
            newFlights.push({
              key: `obtain_dn_${ev.id}_${i}`,
              mode: "draw",
              from,
              to: { x: dest.x + spreadX, y: dest.y },
              fromRot: -8,
              toRot: (i - (totalCount - 1) / 2) * 4,
              delayMs: i * 130,
              durationMs: 560,
            });
            setTimeout(() => gameAudio.playSystem("pop-up"), i * 130);
          }
        }
      } else if (ev.kind === "draw_cards") {
        const count = Math.min(6, Math.max(1, ev.count ?? ev.cards?.length ?? 2));
        const dest = getSeatPoint(ev.actorSeat, viewerSeat, true);

        for (let i = 0; i < count; i += 1) {
          const spreadX = (i - (count - 1) / 2) * 26;
          newFlights.push({
            key: `draw_${ev.id}_${i}`,
            mode: "draw",
            from: drawPt,
            to: { x: dest.x + spreadX, y: dest.y },
            fromRot: -10,
            toRot: (i - (count - 1) / 2) * 4,
            delayMs: i * 145,
            durationMs: 560,
          });
          setTimeout(() => gameAudio.playSystem("pop-up"), i * 145);
        }
      } else if (ev.kind === "discard_cards") {
        const cards = (ev.cards ?? []).slice(0, 4);
        const from = getSeatPoint(ev.actorSeat, viewerSeat, true);
        if (cards.length > 0) gameAudio.playSystem("choose-item");
        cards.forEach((card, idx) => {
          newFlights.push({
            key: `disc_${ev.id}_${card.instanceId}_${idx}`,
            mode: "discard",
            card,
            from: { x: from.x + idx * 18, y: from.y },
            to: discardPt,
            fromRot: 0,
            toRot: 8,
            delayMs: idx * 95,
            durationMs: 580,
          });
        });
      } else if (ev.kind === "damage") {
        const tSeat = ev.targetSeats?.[0] ?? ev.actorSeat;
        const pos = getSeatPoint(tSeat, viewerSeat, false);
        const fmt = formatDamagePop(ev.amount ?? 1, ev.element);
        newPops.push({
          key: `pop_${ev.id}_${tSeat}`,
          pos,
          text: fmt.text,
          colorClass: fmt.colorClass,
        });
        onSeatHitEffect?.(tSeat, "damage");
        gameAudio.playDamage(ev.amount ?? 1, ev.label === "Mất sinh lực");
      } else if (ev.kind === "recover") {
        const tSeat = ev.targetSeats?.[0] ?? ev.actorSeat;
        const pos = getSeatPoint(tSeat, viewerSeat, false);
        newPops.push({
          key: `pop_${ev.id}_${tSeat}`,
          pos,
          text: `+${ev.amount ?? 1} ♥`,
          colorClass: "text-emerald-300",
        });
        onSeatHitEffect?.(tSeat, "recover");
      } else if (ev.kind === "skill_trigger" && ev.skillId) {
        gameAudio.playSkill(ev.skillId);
      } else if (ev.kind === "dying") {
        gameAudio.playSystem("male_sos");
      } else if (ev.kind === "death") {
        gameAudio.playDeath(ev.generalId);
      }
    }

    if (newFlights.length > 0) {
      setFlights((prev) => [...prev, ...newFlights]);
      const keys = new Set(newFlights.map((f) => f.key));
      const maxTime = Math.max(
        ...newFlights.map((f) => f.delayMs + f.durationMs)
      );
      setTimeout(() => {
        setFlights((prev) => prev.filter((f) => !keys.has(f.key)));
      }, maxTime + 120);
    }

    if (newBeams.length > 0) {
      setBeams((prev) => [...prev, ...newBeams]);
      const keys = new Set(newBeams.map((b) => b.key));
      setTimeout(() => {
        setBeams((prev) => prev.filter((b) => !keys.has(b.key)));
      }, 900);
    }

    if (newPops.length > 0) {
      setPops((prev) => [...prev, ...newPops]);
      const keys = new Set(newPops.map((p) => p.key));
      setTimeout(() => {
        setPops((prev) => prev.filter((p) => !keys.has(p.key)));
      }, 1050);
    }
  }, [
    visualEvents,
    viewerSeat,
    lastPlayedCardRectRef,
    centerCardRectsRef,
    onSeatHitEffect,
  ]);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {/* Animated Target Beams */}
      {beams.length > 0 && (
        <svg className="absolute inset-0 h-full w-full">
          {beams.map((b) => {
            const mx = (b.from.x + b.to.x) / 2;
            const my = (b.from.y + b.to.y) / 2 - 42;
            const d = `M ${b.from.x} ${b.from.y} Q ${mx} ${my} ${b.to.x} ${b.to.y}`;
            return (
              <g key={b.key}>
                <path
                  d={d}
                  pathLength={100}
                  fill="none"
                  stroke={b.color}
                  strokeWidth="4"
                  strokeLinecap="round"
                  className="animate-tqs-beam"
                  style={{ filter: `drop-shadow(0 0 8px ${b.color})` }}
                />
                <circle
                  cx={b.to.x}
                  cy={b.to.y}
                  r="8"
                  fill={b.color}
                  className="animate-ping opacity-75"
                />
              </g>
            );
          })}
        </svg>
      )}

      {/* Flying Cards (Played / Drawn / Obtained / Discards) */}
      {flights.map((f) => {
        const halfW = f.mode === "draw" ? 42 : 48;
        const halfH = f.mode === "draw" ? 58 : 66;
        const style = {
          "--from-x": `${f.from.x - halfW}px`,
          "--from-y": `${f.from.y - halfH}px`,
          "--to-x": `${f.to.x - halfW}px`,
          "--to-y": `${f.to.y - halfH}px`,
          "--end-x": `${(f.end?.x ?? f.to.x) - halfW}px`,
          "--end-y": `${(f.end?.y ?? f.to.y) - halfH}px`,
          "--from-rot": `${f.fromRot}deg`,
          "--to-rot": `${f.toRot}deg`,
          animationDelay: `${f.delayMs}ms`,
        } as CSSProperties;

        if (f.mode === "draw") {
          return (
            <div
              key={f.key}
              style={style}
              className="animate-tqs-draw absolute left-0 top-0 h-[116px] w-[84px] overflow-hidden rounded-lg border border-amber-200/70 shadow-[0_12px_28px_rgba(0,0,0,0.7)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gameAssetUrl("card-back.webp")}
                alt="Lá bài úp"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          );
        }

        const animClass =
          f.mode === "play"
            ? "animate-tqs-play"
            : f.mode === "obtain"
              ? "animate-tqs-obtain"
              : "animate-tqs-discard";

        return (
          <div
            key={f.key}
            style={style}
            className={`${animClass} absolute left-0 top-0 drop-shadow-[0_14px_26px_rgba(0,0,0,0.75)]`}
          >
            {f.card && (
              <PlayingCard
                card={f.card}
                size="md"
                playable={false}
                badgeText={f.badgeText}
              />
            )}
          </div>
        );
      })}

      {/* Floating Damage / Heal Numbers */}
      {pops.map((p) => (
        <div
          key={p.key}
          style={{ left: p.pos.x, top: p.pos.y }}
          className={`animate-tqs-float-pop absolute font-black text-2xl tracking-tight drop-shadow-[0_3px_8px_rgba(0,0,0,0.95)] ${p.colorClass}`}
        >
          {p.text}
        </div>
      ))}
    </div>
  );
}
