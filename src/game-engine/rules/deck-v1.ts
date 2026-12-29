import { gameAssetUrl } from "../../lib/game-assets";
import type {
  CardCategory,
  CardColor,
  CardDefinition,
  CardInstance,
  CardKind,
  FactionCode,
  GameState,
  Suit,
} from "../core/types";

export const CARD_DEFINITIONS: Record<CardKind, CardDefinition> = {
  slash_normal: {
    kind: "slash_normal",
    name: "Sát",
    category: "basic",
    element: "normal",
    isSlash: true,
    imagePath: gameAssetUrl("cards/normal-sat.webp"),
    description:
      "Giai đoạn ra bài, chọn 1 người chơi khác trong tầm đánh. Trừ khi họ đả xuất [Thiểm], bạn gây 1 Sát thương Thường cho họ.",
  },
  slash_fire: {
    kind: "slash_fire",
    name: "Sát Hỏa",
    category: "basic",
    element: "fire",
    isSlash: true,
    imagePath: gameAssetUrl("cards/fire-sat.webp"),
    description:
      "Giai đoạn ra bài, chọn 1 người chơi khác trong tầm đánh. Trừ khi họ đả xuất [Thiểm], bạn gây 1 Sát thương Hỏa cho họ.",
  },
  slash_thunder: {
    kind: "slash_thunder",
    name: "Sát Lôi",
    category: "basic",
    element: "thunder",
    isSlash: true,
    imagePath: gameAssetUrl("cards/thunder-sat.webp"),
    description:
      "Giai đoạn ra bài, chọn 1 người chơi khác trong tầm đánh. Trừ khi họ đả xuất [Thiểm], bạn gây 1 Sát thương Lôi cho họ.",
  },
  dodge: {
    kind: "dodge",
    name: "Thiểm",
    category: "basic",
    imagePath: gameAssetUrl("cards/thiem.webp"),
    description:
      "Khi trở thành mục tiêu của [Sát] hoặc [Vạn Tiễn Tề Phát], đả xuất [Thiểm] để triệt tiêu hiệu quả lên bạn.",
  },
  peach: {
    kind: "peach",
    name: "Đào",
    category: "basic",
    imagePath: gameAssetUrl("cards/dao.webp"),
    description:
      "Giai đoạn ra bài tự hồi 1 sinh lực (khi chưa đầy máu); hoặc dùng khi có người Hấp hối để giúp họ hồi 1 sinh lực.",
  },
  alcohol: {
    kind: "alcohol",
    name: "Tửu",
    category: "basic",
    imagePath: gameAssetUrl("cards/tuu.webp"),
    description:
      "Giai đoạn ra bài (1 lần/lượt): lá [Sát] kế tiếp trong lượt tăng +1 Sát thương. Hoặc tự hồi 1 sinh lực khi bản thân Hấp hối.",
  },
  dismantle: {
    kind: "dismantle",
    name: "Quá Hà Sách Kiều",
    category: "scroll",
    imagePath: gameAssetUrl("cards/qua-ha-sach-kieu.webp"),
    description:
      "Cẩm Nang: chọn 1 người chơi khác có bài trong khu vực của họ và bỏ đi 1 lá bài của họ.",
  },
  scroll_ex_nihilo: {
    kind: "scroll_ex_nihilo",
    name: "Vô Trung Sinh Hữu",
    shortSubTitle: "Cẩm Nang · Rút 2",
    category: "scroll",
    imagePath: null,
    description: "Cẩm Nang: sử dụng lên bản thân, bạn rút 2 lá bài.",
  },
  scroll_duel: {
    kind: "scroll_duel",
    name: "Quyết Đấu",
    shortSubTitle: "Cẩm Nang · Đấu Sát",
    category: "scroll",
    imagePath: null,
    description:
      "Cẩm Nang: chọn 1 người chơi khác; bắt đầu từ họ, hai bên luân phiên đả xuất 1 [Sát]. Người không đả xuất [Sát] chịu 1 Sát thương từ người kia.",
  },
  scroll_savage: {
    kind: "scroll_savage",
    name: "Nam Man Xâm Nhập",
    shortSubTitle: "Cẩm Nang · Toàn Bàn",
    category: "scroll",
    isAoeScroll: true,
    imagePath: null,
    description:
      "Cẩm Nang: nhắm vào tất cả người chơi khác; mỗi mục tiêu cần đả xuất 1 [Sát], nếu không sẽ chịu 1 Sát thương từ bạn.",
  },
  scroll_archery: {
    kind: "scroll_archery",
    name: "Vạn Tiễn Tề Phát",
    shortSubTitle: "Cẩm Nang · Toàn Bàn",
    category: "scroll",
    isAoeScroll: true,
    imagePath: null,
    description:
      "Cẩm Nang: nhắm vào tất cả người chơi khác; mỗi mục tiêu cần đả xuất 1 [Thiểm], nếu không sẽ chịu 1 Sát thương từ bạn.",
  },
  scroll_nullification: {
    kind: "scroll_nullification",
    name: "Vô Giải Khả Kích",
    shortSubTitle: "Cẩm Nang · Phản Hồi",
    category: "scroll",
    imagePath: null,
    description:
      "Cẩm Nang: trước khi 1 lá Cẩm Nang có hiệu lực lên 1 mục tiêu, vô hiệu hóa hiệu quả của Cẩm Nang đó đối với mục tiêu này.",
  },
  equip_crossbow: {
    kind: "equip_crossbow",
    name: "Gia Cát Liên Nỏ",
    shortSubTitle: "Vũ Khí · Tầm 1",
    category: "equipment",
    equipSlot: "weapon",
    weaponRange: 1,
    imagePath: null,
    description:
      "Trang Bị · Vũ Khí (Tầm 1): Tỏa Định Kỹ. Bạn sử dụng [Sát] không giới hạn số lần.",
  },
  equip_qinggang: {
    kind: "equip_qinggang",
    name: "Thanh Hồng Kiếm",
    shortSubTitle: "Vũ Khí · Tầm 2",
    category: "equipment",
    equipSlot: "weapon",
    weaponRange: 2,
    imagePath: null,
    description:
      "Trang Bị · Vũ Khí (Tầm 2): Tỏa Định Kỹ. Khi bạn sử dụng [Sát], vô hiệu hóa Phòng cụ của mục tiêu.",
  },
  equip_bagua: {
    kind: "equip_bagua",
    name: "Bát Quái Trận",
    shortSubTitle: "Phòng Cụ · Phán Xét",
    category: "equipment",
    equipSlot: "armor",
    imagePath: null,
    description:
      "Trang Bị · Phòng Cụ: Khi bạn cần sử dụng hoặc đả xuất [Thiểm], bạn có thể mở phán xét; nếu kết quả màu Đỏ thì xem như bạn đã đả xuất [Thiểm].",
  },
  equip_renwang: {
    kind: "equip_renwang",
    name: "Nhân Vương Thuẫn",
    shortSubTitle: "Phòng Cụ · Chặn Đen",
    category: "equipment",
    equipSlot: "armor",
    imagePath: null,
    description:
      "Trang Bị · Phòng Cụ: Tỏa Định Kỹ. [Sát] màu Đen vô hiệu đối với bạn.",
  },
  equip_chitu: {
    kind: "equip_chitu",
    name: "Xích Thố",
    shortSubTitle: "Ngựa Công · -1",
    category: "equipment",
    equipSlot: "horse_minus",
    imagePath: null,
    description:
      "Trang Bị · Tọa Kỵ (-1): Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
  },
  equip_dilu: {
    kind: "equip_dilu",
    name: "Đích Lô",
    shortSubTitle: "Ngựa Thủ · +1",
    category: "equipment",
    equipSlot: "horse_plus",
    imagePath: null,
    description:
      "Trang Bị · Tọa Kỵ (+1): Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
  },
};

export function getCardColor(suit: Suit): CardColor {
  return suit === "heart" || suit === "diamond" ? "red" : "black";
}

export function isSlashKind(kind: CardKind): boolean {
  return Boolean(CARD_DEFINITIONS[kind]?.isSlash);
}

export function formatRank(rank: number): string {
  if (rank === 1) return "A";
  if (rank === 11) return "J";
  if (rank === 12) return "Q";
  if (rank === 13) return "K";
  return String(rank);
}

export function formatSuitSymbol(suit: Suit): string {
  switch (suit) {
    case "spade":
      return "♠";
    case "heart":
      return "♥";
    case "club":
      return "♣";
    case "diamond":
      return "♦";
  }
}

export function formatCardLabel(card: CardInstance): string {
  const def = CARD_DEFINITIONS[card.kind];
  return `${def.name}[${formatSuitSymbol(card.suit)}${formatRank(card.rank)}]`;
}

export const FACTION_LABELS: Record<FactionCode, string> = {
  wei: "Ngụy",
  shu: "Thục",
  wu: "Ngô",
  qun: "Quần",
  careerist: "Dã Tâm",
  hidden: "Ẩn",
};

export const FACTION_COLORS: Record<FactionCode, string> = {
  wei: "#3b82f6",
  shu: "#ef4444",
  wu: "#22c55e",
  qun: "#eab308",
  careerist: "#a855f7",
  hidden: "#78716c",
};

/**
 * Classic GuoZhan Companion Pairs (Châu Liên Hợp Bích) among official generals,
 * merged automatically with any companion links loaded from SanguoshaArchive DB!
 */
export const CLASSIC_COMPANION_PAIRS: Array<[string, string]> = [
  ["Quan Vũ", "Trương Phi"],
  ["Quan Vũ", "Triệu Vân"],
  ["Trương Phi", "Triệu Vân"],
  ["Triệu Vân", "Mã Siêu"],
  ["Tào Tháo", "Quách Gia"],
  ["Tào Tháo", "Tào Nhân"],
  ["Chu Du", "Hoàng Cái"],
  ["Cam Ninh", "Lục Tốn"],
  ["Điêu Thuyền", "Hoa Đà"],
];

/**
 * 90-card GuoZhan Core Deck:
 * 52 Basic + 24 Scrolls + 14 Equipment (4 slots: Weapons, Armors, -1/+1 Horses).
 */
const DECK_BLUEPRINT: Array<{ kind: CardKind; suit: Suit; rank: number }> = [
  // 20x Sát Thường
  { kind: "slash_normal", suit: "spade", rank: 7 },
  { kind: "slash_normal", suit: "spade", rank: 8 },
  { kind: "slash_normal", suit: "spade", rank: 8 },
  { kind: "slash_normal", suit: "spade", rank: 9 },
  { kind: "slash_normal", suit: "spade", rank: 9 },
  { kind: "slash_normal", suit: "spade", rank: 10 },
  { kind: "slash_normal", suit: "club", rank: 2 },
  { kind: "slash_normal", suit: "club", rank: 3 },
  { kind: "slash_normal", suit: "club", rank: 4 },
  { kind: "slash_normal", suit: "club", rank: 5 },
  { kind: "slash_normal", suit: "club", rank: 6 },
  { kind: "slash_normal", suit: "club", rank: 7 },
  { kind: "slash_normal", suit: "heart", rank: 10 },
  { kind: "slash_normal", suit: "heart", rank: 10 },
  { kind: "slash_normal", suit: "heart", rank: 11 },
  { kind: "slash_normal", suit: "diamond", rank: 6 },
  { kind: "slash_normal", suit: "diamond", rank: 7 },
  { kind: "slash_normal", suit: "diamond", rank: 8 },
  { kind: "slash_normal", suit: "diamond", rank: 9 },
  { kind: "slash_normal", suit: "diamond", rank: 13 },

  // 6x Sát Hỏa
  { kind: "slash_fire", suit: "heart", rank: 4 },
  { kind: "slash_fire", suit: "heart", rank: 7 },
  { kind: "slash_fire", suit: "heart", rank: 10 },
  { kind: "slash_fire", suit: "diamond", rank: 4 },
  { kind: "slash_fire", suit: "diamond", rank: 5 },
  { kind: "slash_fire", suit: "diamond", rank: 10 },

  // 6x Sát Lôi
  { kind: "slash_thunder", suit: "spade", rank: 4 },
  { kind: "slash_thunder", suit: "spade", rank: 5 },
  { kind: "slash_thunder", suit: "spade", rank: 6 },
  { kind: "slash_thunder", suit: "club", rank: 5 },
  { kind: "slash_thunder", suit: "club", rank: 6 },
  { kind: "slash_thunder", suit: "club", rank: 8 },

  // 14x Thiểm
  { kind: "dodge", suit: "heart", rank: 2 },
  { kind: "dodge", suit: "heart", rank: 2 },
  { kind: "dodge", suit: "heart", rank: 13 },
  { kind: "dodge", suit: "diamond", rank: 2 },
  { kind: "dodge", suit: "diamond", rank: 2 },
  { kind: "dodge", suit: "diamond", rank: 3 },
  { kind: "dodge", suit: "diamond", rank: 4 },
  { kind: "dodge", suit: "diamond", rank: 5 },
  { kind: "dodge", suit: "diamond", rank: 6 },
  { kind: "dodge", suit: "diamond", rank: 7 },
  { kind: "dodge", suit: "diamond", rank: 8 },
  { kind: "dodge", suit: "diamond", rank: 9 },
  { kind: "dodge", suit: "diamond", rank: 10 },
  { kind: "dodge", suit: "diamond", rank: 11 },

  // 8x Đào
  { kind: "peach", suit: "heart", rank: 3 },
  { kind: "peach", suit: "heart", rank: 4 },
  { kind: "peach", suit: "heart", rank: 6 },
  { kind: "peach", suit: "heart", rank: 7 },
  { kind: "peach", suit: "heart", rank: 8 },
  { kind: "peach", suit: "heart", rank: 9 },
  { kind: "peach", suit: "heart", rank: 12 },
  { kind: "peach", suit: "diamond", rank: 12 },

  // 4x Tửu
  { kind: "alcohol", suit: "spade", rank: 3 },
  { kind: "alcohol", suit: "spade", rank: 9 },
  { kind: "alcohol", suit: "club", rank: 9 },
  { kind: "alcohol", suit: "diamond", rank: 9 },

  // 6x Quá Hà Sách Kiều
  { kind: "dismantle", suit: "spade", rank: 3 },
  { kind: "dismantle", suit: "spade", rank: 4 },
  { kind: "dismantle", suit: "spade", rank: 12 },
  { kind: "dismantle", suit: "club", rank: 3 },
  { kind: "dismantle", suit: "club", rank: 4 },
  { kind: "dismantle", suit: "heart", rank: 12 },

  // 4x Vô Trung Sinh Hữu
  { kind: "scroll_ex_nihilo", suit: "heart", rank: 7 },
  { kind: "scroll_ex_nihilo", suit: "heart", rank: 8 },
  { kind: "scroll_ex_nihilo", suit: "heart", rank: 9 },
  { kind: "scroll_ex_nihilo", suit: "heart", rank: 11 },

  // 3x Quyết Đấu
  { kind: "scroll_duel", suit: "spade", rank: 1 },
  { kind: "scroll_duel", suit: "club", rank: 1 },
  { kind: "scroll_duel", suit: "diamond", rank: 1 },

  // 3x Nam Man Xâm Nhập
  { kind: "scroll_savage", suit: "spade", rank: 7 },
  { kind: "scroll_savage", suit: "spade", rank: 13 },
  { kind: "scroll_savage", suit: "club", rank: 7 },

  // 2x Vạn Tiễn Tề Phát
  { kind: "scroll_archery", suit: "heart", rank: 1 },
  { kind: "scroll_archery", suit: "diamond", rank: 1 },

  // 4x Vô Giải Khả Kích
  { kind: "scroll_nullification", suit: "spade", rank: 11 },
  { kind: "scroll_nullification", suit: "club", rank: 12 },
  { kind: "scroll_nullification", suit: "club", rank: 13 },
  { kind: "scroll_nullification", suit: "diamond", rank: 12 },

  // 2x Gia Cát Liên Nỏ (Weapon range 1, unlimited Slash)
  { kind: "equip_crossbow", suit: "club", rank: 1 },
  { kind: "equip_crossbow", suit: "diamond", rank: 1 },

  // 2x Thanh Hồng Kiếm (Weapon range 2, ignores Armor)
  { kind: "equip_qinggang", suit: "spade", rank: 6 },
  { kind: "equip_qinggang", suit: "club", rank: 6 },

  // 2x Bát Quái Trận (Armor, red judge = Dodge)
  { kind: "equip_bagua", suit: "spade", rank: 2 },
  { kind: "equip_bagua", suit: "club", rank: 2 },

  // 2x Nhân Vương Thuẫn (Armor, immune to Black Slash)
  { kind: "equip_renwang", suit: "club", rank: 2 },
  { kind: "equip_renwang", suit: "spade", rank: 2 },

  // 2x Xích Thố (-1 Offense Horse)
  { kind: "equip_chitu", suit: "heart", rank: 5 },
  { kind: "equip_chitu", suit: "diamond", rank: 13 },

  // 2x Đích Lô (+1 Defense Horse)
  { kind: "equip_dilu", suit: "club", rank: 5 },
  { kind: "equip_dilu", suit: "heart", rank: 13 },
];

export function buildDeckV1(): CardInstance[] {
  return DECK_BLUEPRINT.map((spec, idx) => ({
    instanceId: `c_${String(idx + 1).padStart(3, "0")}`,
    kind: spec.kind,
    suit: spec.suit,
    rank: spec.rank,
  }));
}

/**
 * Circular distance among ALIVE players, adjusted by Horses (-1/+1) and skill modifiers.
 */
export function getSeatDistance(
  state: GameState,
  fromSeat: number,
  toSeat: number
): number {
  if (fromSeat === toSeat) return 0;
  const aliveSeats = state.players
    .filter((p) => p.alive)
    .map((p) => p.seatIndex);
  const aIdx = aliveSeats.indexOf(fromSeat);
  const bIdx = aliveSeats.indexOf(toSeat);
  if (aIdx === -1 || bIdx === -1) return 99;
  const n = aliveSeats.length;
  const cw = (bIdx - aIdx + n) % n;
  const ccw = (aIdx - bIdx + n) % n;
  let dist = Math.min(cw, ccw);

  const fromPlayer = state.players[fromSeat];
  const toPlayer = state.players[toSeat];
  if (fromPlayer?.equip.horse_minus) dist -= 1;
  if (toPlayer?.equip.horse_plus) dist += 1;

  for (const mod of state.modifiers) {
    if (mod.type === "distance_offense_delta" && mod.targetSeat === fromSeat) {
      dist += mod.value;
    }
    if (mod.type === "distance_defense_delta" && mod.targetSeat === toSeat) {
      dist += mod.value;
    }
  }

  return Math.max(1, dist);
}

export function getAttackRange(state: GameState, seatIndex: number): number {
  const player = state.players[seatIndex];
  if (!player) return 1;
  const weapon = player.equip.weapon;
  if (weapon) {
    return CARD_DEFINITIONS[weapon.kind].weaponRange ?? 1;
  }
  return 1;
}

export function getHandLimit(state: GameState, seatIndex: number): number {
  const player = state.players[seatIndex];
  if (!player) return 0;
  let limit = Math.max(0, Math.floor(player.hp));
  for (const mod of state.modifiers) {
    if (mod.type === "hand_limit_delta" && mod.targetSeat === seatIndex) {
      limit += mod.value;
    }
  }
  return Math.max(0, limit);
}

export function getSlashLimit(state: GameState, seatIndex: number): number {
  let limit = 1;
  const player = state.players[seatIndex];
  if (player?.equip.weapon?.kind === "equip_crossbow") {
    limit += 999;
  }
  for (const mod of state.modifiers) {
    if (mod.type === "slash_limit_delta" && mod.targetSeat === seatIndex) {
      limit += mod.value;
    }
  }
  return limit;
}

export function getCategorySortOrder(category: CardCategory): number {
  if (category === "basic") return 0;
  if (category === "scroll") return 1;
  return 2;
}
