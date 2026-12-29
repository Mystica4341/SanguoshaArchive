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
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "1 người chơi khác trong phạm vi công kích của bạn",
    effectLabel:
      "Trừ khi mục tiêu đả xuất [Thiểm], bạn gây 1 Sát thương Thường cho họ.",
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
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "1 người chơi khác trong phạm vi công kích của bạn",
    effectLabel:
      "Trừ khi mục tiêu đả xuất [Thiểm], bạn gây 1 Sát thương Hỏa cho họ (tăng +1 sát thương lên [Đằng Giáp]).",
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
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "1 người chơi khác trong phạm vi công kích của bạn",
    effectLabel:
      "Trừ khi mục tiêu đả xuất [Thiểm], bạn gây 1 Sát thương Lôi cho họ (xuyên qua miễn nhiễm Sát Thường của [Đằng Giáp]).",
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
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Khi trở thành mục tiêu của [Sát] hoặc [Vạn Tiễn Tề Phát]",
    targetLabel: "Lá [Sát] hoặc [Vạn Tiễn Tề Phát] đang nhắm vào bạn",
    effectLabel: "Đả xuất [Thiểm] để triệt tiêu hiệu quả lá đó lên bạn.",
    imagePath: gameAssetUrl("cards/thiem.webp"),
    description:
      "Khi trở thành mục tiêu của [Sát] hoặc [Vạn Tiễn Tề Phát], đả xuất [Thiểm] để triệt tiêu hiệu quả lên bạn.",
  },
  peach: {
    kind: "peach",
    name: "Đào",
    category: "basic",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (khi bị thương) hoặc khi có người Hấp hối",
    targetLabel: "Bản thân (hoặc người đang Hấp hối)",
    effectLabel: "Mục tiêu hồi phục 1 điểm sinh lực.",
    imagePath: gameAssetUrl("cards/dao.webp"),
    description:
      "Giai đoạn ra bài tự hồi 1 sinh lực (khi chưa đầy máu); hoặc dùng khi có người Hấp hối để giúp họ hồi 1 sinh lực.",
  },
  alcohol: {
    kind: "alcohol",
    name: "Tửu",
    category: "basic",
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động (1 lần/lượt) hoặc khi bản thân Hấp hối",
    targetLabel: "Bản thân",
    effectLabel:
      "Lá [Sát] tiếp theo trong lượt tăng +1 Sát thương; hoặc tự hồi 1 sinh lực khi Hấp hối.",
    imagePath: gameAssetUrl("cards/tuu.webp"),
    description:
      "Giai đoạn ra bài (1 lần/lượt): lá [Sát] kế tiếp trong lượt tăng +1 Sát thương. Hoặc tự hồi 1 sinh lực khi bản thân Hấp hối.",
  },
  dismantle: {
    kind: "dismantle",
    name: "Quá Hà Sách Kiều",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "1 người chơi khác có bài trong khu vực của họ",
    effectLabel: "Bỏ đi 1 lá bài trong khu vực của mục tiêu.",
    imagePath: gameAssetUrl("cards/qua-ha-sach-kieu.webp"),
    description:
      "Cẩm Nang: chọn 1 người chơi khác có bài trong khu vực của họ và bỏ đi 1 lá bài của họ.",
  },
  scroll_snatch: {
    kind: "scroll_snatch",
    name: "Thuận Thủ Khiên Dương",
    shortSubTitle: "Cẩm Nang · Cự Ly 1",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "1 người chơi khác ở cự ly 1 có bài trong khu vực của họ",
    effectLabel: "Bạn thu lấy 1 lá bài trong khu vực của mục tiêu lên tay.",
    imagePath: gameAssetUrl("cards/thuan-thu-khien-duong.webp"),
    description:
      "Cẩm Nang (Cự ly 1): chọn 1 người chơi khác trong cự ly 1 có bài và thu lấy 1 lá bài của họ.",
  },
  scroll_ex_nihilo: {
    kind: "scroll_ex_nihilo",
    name: "Vô Trung Sinh Hữu",
    shortSubTitle: "Cẩm Nang · Rút 2",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "Bản thân",
    effectLabel: "Bạn rút 2 lá bài từ chồng bài rút.",
    imagePath: gameAssetUrl("cards/vo-trung-sinh-huu.webp"),
    description: "Cẩm Nang: sử dụng lên bản thân, bạn rút 2 lá bài.",
  },
  scroll_duel: {
    kind: "scroll_duel",
    name: "Quyết Đấu",
    shortSubTitle: "Cẩm Nang · Đấu Sát",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "1 người chơi khác",
    effectLabel:
      "Bắt đầu từ mục tiêu, hai bên luân phiên đả xuất 1 [Sát]; ai không đả xuất chịu 1 Sát thương từ bên kia.",
    imagePath: gameAssetUrl("cards/quyet-dau.webp"),
    description:
      "Cẩm Nang: chọn 1 người chơi khác; bắt đầu từ họ, hai bên luân phiên đả xuất 1 [Sát]. Người không đả xuất [Sát] chịu 1 Sát thương từ người kia.",
  },
  scroll_savage: {
    kind: "scroll_savage",
    name: "Nam Man Xâm Nhập",
    shortSubTitle: "Cẩm Nang · Toàn Bàn",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "Tất cả người chơi khác",
    effectLabel:
      "Mỗi mục tiêu lần lượt đả xuất 1 [Sát], nếu không sẽ chịu 1 Sát thương từ bạn.",
    isAoeScroll: true,
    imagePath: gameAssetUrl("cards/nam-man-xam-nhap.webp"),
    description:
      "Cẩm Nang: nhắm vào tất cả người chơi khác; mỗi mục tiêu cần đả xuất 1 [Sát], nếu không sẽ chịu 1 Sát thương từ bạn.",
  },
  scroll_archery: {
    kind: "scroll_archery",
    name: "Vạn Tiễn Tề Phát",
    shortSubTitle: "Cẩm Nang · Toàn Bàn",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "Tất cả người chơi khác",
    effectLabel:
      "Mỗi mục tiêu lần lượt đả xuất 1 [Thiểm], nếu không sẽ chịu 1 Sát thương từ bạn.",
    isAoeScroll: true,
    imagePath: gameAssetUrl("cards/van-tien-te-phat.webp"),
    description:
      "Cẩm Nang: nhắm vào tất cả người chơi khác; mỗi mục tiêu cần đả xuất 1 [Thiểm], nếu không sẽ chịu 1 Sát thương từ bạn.",
  },
  scroll_peach_garden: {
    kind: "scroll_peach_garden",
    name: "Đào Viên Kết Nghĩa",
    shortSubTitle: "Cẩm Nang · Toàn Bàn",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động",
    targetLabel: "Tất cả người chơi đang bị thương",
    effectLabel:
      "Lần lượt từ bạn theo chiều kim đồng hồ, mỗi mục tiêu chưa đầy máu hồi 1 sinh lực.",
    isAoeScroll: true,
    imagePath: gameAssetUrl("cards/dao-vien-ket-nghia.webp"),
    description:
      "Cẩm Nang: mọi người chơi còn sống chưa đầy sinh lực lần lượt hồi 1 sinh lực.",
  },
  scroll_nullification: {
    kind: "scroll_nullification",
    name: "Vô Giải Khả Kích",
    shortSubTitle: "Cẩm Nang · Phản Hồi",
    category: "scroll",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Trước khi 1 lá Cẩm Nang có hiệu lực lên 1 mục tiêu",
    targetLabel: "Lá Cẩm Nang đang chuẩn bị phát huy hiệu lực",
    effectLabel:
      "Vô hiệu hóa hiệu quả của Cẩm Nang đó lên mục tiêu (có thể bị [Vô Giải Khả Kích] khác phản vô hiệu).",
    imagePath: gameAssetUrl("cards/vo-giai-kha-kich.webp"),
    description:
      "Cẩm Nang: trước khi 1 lá Cẩm Nang có hiệu lực lên 1 mục tiêu, vô hiệu hóa hiệu quả của Cẩm Nang đó đối với mục tiêu này.",
  },
  equip_crossbow: {
    kind: "equip_crossbow",
    name: "Gia Cát Liên Nỏ",
    shortSubTitle: "Vũ Khí · Tầm 1",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Vũ khí)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Bạn sử dụng [Sát] không giới hạn số lần.",
    equipSlot: "weapon",
    weaponRange: 1,
    imagePath: gameAssetUrl("cards/gia-cat-lien-no.webp"),
    description:
      "Trang Bị · Vũ Khí (Tầm 1): Tỏa Định Kỹ. Bạn sử dụng [Sát] không giới hạn số lần.",
  },
  equip_qinggang: {
    kind: "equip_qinggang",
    name: "Thanh Hồng Kiếm",
    shortSubTitle: "Vũ Khí · Tầm 2",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Vũ khí)",
    targetLabel: "Bản thân",
    effectLabel:
      "Tỏa Định Kỹ. Khi bạn sử dụng [Sát], vô hiệu hóa Phòng cụ của mục tiêu.",
    equipSlot: "weapon",
    weaponRange: 2,
    imagePath: gameAssetUrl("cards/thanh-hong-kiem.webp"),
    description:
      "Trang Bị · Vũ Khí (Tầm 2): Tỏa Định Kỹ. Khi bạn sử dụng [Sát], vô hiệu hóa Phòng cụ của mục tiêu.",
  },
  equip_zhuque_fan: {
    kind: "equip_zhuque_fan",
    name: "Chu Tước Vũ Phiến",
    shortSubTitle: "Vũ Khí · Tầm 4",
    category: "equipment",
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Vũ khí)",
    targetLabel: "Bản thân",
    effectLabel:
      "Khi bạn sử dụng [Sát] Thường, bạn có thể chuyển nó thành [Sát Hỏa].",
    equipSlot: "weapon",
    weaponRange: 4,
    imagePath: gameAssetUrl("cards/chu-tuoc-vu-phien.webp"),
    description:
      "Trang Bị · Vũ Khí (Tầm 4): Khi bạn sử dụng [Sát] Thường, bạn có thể chuyển thành [Sát Hỏa].",
  },
  equip_guanshi_axe: {
    kind: "equip_guanshi_axe",
    name: "Quán Thạch Phủ",
    shortSubTitle: "Vũ Khí · Tầm 3",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Vũ khí)",
    targetLabel: "Bản thân",
    effectLabel:
      "Khi [Sát] của bạn bị mục tiêu dùng [Thiểm] né tránh, bạn có thể bỏ 2 lá bài (trừ Quán Thạch Phủ) để buộc [Sát] vẫn gây sát thương.",
    equipSlot: "weapon",
    weaponRange: 3,
    imagePath: gameAssetUrl("cards/quan-thach-phu.webp"),
    description:
      "Trang Bị · Vũ Khí (Tầm 3): Khi [Sát] của bạn bị [Thiểm] triệt tiêu, bạn có thể bỏ 2 lá bài để buộc [Sát] vẫn gây sát thương.",
  },
  equip_serpent_spear: {
    kind: "equip_serpent_spear",
    name: "Trượng Bát Xà Mâu",
    shortSubTitle: "Vũ Khí · Tầm 3",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Vũ khí)",
    targetLabel: "Bản thân",
    effectLabel:
      "Bạn có thể dùng 2 lá bài trên tay xem như sử dụng hoặc đả xuất 1 [Sát] Thường.",
    equipSlot: "weapon",
    weaponRange: 3,
    imagePath: gameAssetUrl("cards/truong-bat-xa-mau.webp"),
    description:
      "Trang Bị · Vũ Khí (Tầm 3): Khi bạn cần sử dụng hoặc đả xuất [Sát], bạn có thể dùng 2 lá bài trên tay thay thế cho 1 [Sát] Thường.",
  },
  equip_bagua: {
    kind: "equip_bagua",
    name: "Bát Quái Trận",
    shortSubTitle: "Phòng Cụ · Phán Xét",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Phòng cụ)",
    targetLabel: "Bản thân",
    effectLabel:
      "Khi bạn cần sử dụng hoặc đả xuất [Thiểm], bạn có thể mở phán xét; nếu kết quả màu Đỏ thì xem như bạn đã đả xuất [Thiểm].",
    equipSlot: "armor",
    imagePath: gameAssetUrl("cards/bat-quai-tran.webp"),
    description:
      "Trang Bị · Phòng Cụ: Khi bạn cần sử dụng hoặc đả xuất [Thiểm], bạn có thể mở phán xét; nếu kết quả màu Đỏ thì xem như bạn đã đả xuất [Thiểm].",
  },
  equip_renwang: {
    kind: "equip_renwang",
    name: "Nhân Vương Thuẫn",
    shortSubTitle: "Phòng Cụ · Chặn Đen",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Phòng cụ)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. [Sát] màu Đen vô hiệu đối với bạn.",
    equipSlot: "armor",
    imagePath: gameAssetUrl("cards/nhan-vuong-thuan.webp"),
    description:
      "Trang Bị · Phòng Cụ: Tỏa Định Kỹ. [Sát] màu Đen vô hiệu đối với bạn.",
  },
  equip_vine_armor: {
    kind: "equip_vine_armor",
    name: "Đằng Giáp",
    shortSubTitle: "Phòng Cụ · Kháng Thường",
    category: "equipment",
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Phòng cụ)",
    targetLabel: "Bản thân",
    effectLabel:
      "Tỏa Định Kỹ. [Nam Man Xâm Nhập], [Vạn Tiễn Tề Phát] và [Sát] Thường vô hiệu đối với bạn; khi bạn chịu Sát thương Hỏa, sát thương đó +1.",
    equipSlot: "armor",
    imagePath: gameAssetUrl("cards/dang-giap.webp"),
    description:
      "Trang Bị · Phòng Cụ: Tỏa Định Kỹ. [Nam Man], [Vạn Tiễn] và [Sát] Thường vô hiệu lên bạn; nhưng bạn chịu Sát thương Hỏa +1.",
  },
  equip_chitu: {
    kind: "equip_chitu",
    name: "Xích Thố",
    shortSubTitle: "Ngựa Công · -1",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ -1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
    equipSlot: "horse_minus",
    imagePath: gameAssetUrl("cards/xich-tho.webp"),
    description:
      "Trang Bị · Tọa Kỵ (-1): Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
  },
  equip_dayuan: {
    kind: "equip_dayuan",
    name: "Đại Uyển",
    shortSubTitle: "Ngựa Công · -1",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ -1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
    equipSlot: "horse_minus",
    imagePath: gameAssetUrl("cards/dai-uyen.webp"),
    description:
      "Trang Bị · Tọa Kỵ (-1): Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
  },
  equip_zixing: {
    kind: "equip_zixing",
    name: "Tử Tuynh",
    shortSubTitle: "Ngựa Công · -1",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ -1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
    equipSlot: "horse_minus",
    imagePath: gameAssetUrl("cards/tu-tuynh.webp"),
    description:
      "Trang Bị · Tọa Kỵ (-1): Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
  },
  equip_jingfan: {
    kind: "equip_jingfan",
    name: "Kinh Phàm",
    shortSubTitle: "Ngựa Công · -1",
    category: "equipment",
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ -1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
    equipSlot: "horse_minus",
    imagePath: gameAssetUrl("cards/kinh-pham.webp"),
    description:
      "Trang Bị · Tọa Kỵ (-1): Tỏa Định Kỹ. Bạn tính toán cự ly đến người chơi khác -1.",
  },
  equip_dilu: {
    kind: "equip_dilu",
    name: "Đích Lô",
    shortSubTitle: "Ngựa Thủ · +1",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ +1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
    equipSlot: "horse_plus",
    imagePath: gameAssetUrl("cards/dich-lo.webp"),
    description:
      "Trang Bị · Tọa Kỵ (+1): Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
  },
  equip_jueying: {
    kind: "equip_jueying",
    name: "Tuyệt Ảnh",
    shortSubTitle: "Ngựa Thủ · +1",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ +1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
    equipSlot: "horse_plus",
    imagePath: gameAssetUrl("cards/tuyet-anh.webp"),
    description:
      "Trang Bị · Tọa Kỵ (+1): Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
  },
  equip_zhuahuang: {
    kind: "equip_zhuahuang",
    name: "Trảo Hoàng Phi Điện",
    shortSubTitle: "Ngựa Thủ · +1",
    category: "equipment",
    packLabel: "Bài Tiêu Chuẩn",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ +1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
    equipSlot: "horse_plus",
    imagePath: gameAssetUrl("cards/trao-hoang-phi-dien.webp"),
    description:
      "Trang Bị · Tọa Kỵ (+1): Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
  },
  equip_hualiu: {
    kind: "equip_hualiu",
    name: "Hoa Lư",
    shortSubTitle: "Ngựa Thủ · +1",
    category: "equipment",
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Tọa kỵ +1)",
    targetLabel: "Bản thân",
    effectLabel: "Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
    equipSlot: "horse_plus",
    imagePath: gameAssetUrl("cards/hoa-lu.webp"),
    description:
      "Trang Bị · Tọa Kỵ (+1): Tỏa Định Kỹ. Người chơi khác tính toán cự ly đến bạn +1.",
  },
  equip_wooden_ox: {
    kind: "equip_wooden_ox",
    name: "Mộc Ngưu Lưu Mã",
    shortSubTitle: "Bảo Vật · Cất & Chuyền",
    category: "equipment",
    packLabel: "Quốc Chiến · Quân Tranh",
    timingLabel: "Giai đoạn hành động (Trang bị vào ô Bảo vật)",
    targetLabel: "Bản thân",
    effectLabel:
      "1 lần/giai đoạn ra bài: đặt 1 lá trên tay úp dưới Mộc Ngưu (tối đa 5 lá), rồi bạn có thể chuyển Mộc Ngưu (kèm bài bên dưới) sang ô Bảo vật trống của 1 người chơi khác. Bài dưới Mộc Ngưu có thể sử dụng/đả xuất như bài trên tay.",
    equipSlot: "treasure",
    imagePath: gameAssetUrl("cards/moc-nguu-luu-ma.webp"),
    description:
      "Trang Bị · Bảo Vật: 1 lần/giai đoạn ra bài cất 1 lá bài dưới Mộc Ngưu (tối đa 5 lá) rồi tùy chọn chuyển sang người chơi khác. Bài dưới Mộc Ngưu dùng như bài trên tay.",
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
  ["Tào Tháo", "Hứa Chử"],
  ["Chu Du", "Hoàng Cái"],
  ["Cam Ninh", "Lục Tốn"],
  ["Tôn Quyền", "Tôn Thượng Hương"],
  ["Điêu Thuyền", "Hoa Đà"],
  ["Lữ Bố", "Điêu Thuyền"],
];

/**
 * 106-card GuoZhan Expanded Deck:
 * 58 Basic + 28 Scrolls + 20 Equipment across all 5 slots (Weapon, Armor, -1/+1 Horse, Treasure).
 * Exported as the single source of truth for both gameplay & the Playing Deck Compendium Modal.
 */
export const DECK_BLUEPRINT: Array<{ kind: CardKind; suit: Suit; rank: number }> = [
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

  // 5x Quá Hà Sách Kiều
  { kind: "dismantle", suit: "spade", rank: 3 },
  { kind: "dismantle", suit: "spade", rank: 4 },
  { kind: "dismantle", suit: "spade", rank: 12 },
  { kind: "dismantle", suit: "club", rank: 3 },
  { kind: "dismantle", suit: "heart", rank: 12 },

  // 4x Thuận Thủ Khiên Dương
  { kind: "scroll_snatch", suit: "spade", rank: 3 },
  { kind: "scroll_snatch", suit: "spade", rank: 4 },
  { kind: "scroll_snatch", suit: "diamond", rank: 3 },
  { kind: "scroll_snatch", suit: "diamond", rank: 4 },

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

  // 2x Đào Viên Kết Nghĩa
  { kind: "scroll_peach_garden", suit: "heart", rank: 1 },
  { kind: "scroll_peach_garden", suit: "heart", rank: 2 },

  // 5x Vô Giải Khả Kích
  { kind: "scroll_nullification", suit: "spade", rank: 11 },
  { kind: "scroll_nullification", suit: "spade", rank: 13 },
  { kind: "scroll_nullification", suit: "club", rank: 12 },
  { kind: "scroll_nullification", suit: "club", rank: 13 },
  { kind: "scroll_nullification", suit: "diamond", rank: 12 },

  // Weapons (9)
  { kind: "equip_crossbow", suit: "club", rank: 1 },
  { kind: "equip_crossbow", suit: "diamond", rank: 1 },
  { kind: "equip_qinggang", suit: "spade", rank: 6 },
  { kind: "equip_qinggang", suit: "club", rank: 6 },
  { kind: "equip_zhuque_fan", suit: "diamond", rank: 1 },
  { kind: "equip_guanshi_axe", suit: "diamond", rank: 5 },
  { kind: "equip_guanshi_axe", suit: "spade", rank: 5 },
  { kind: "equip_serpent_spear", suit: "spade", rank: 12 },
  { kind: "equip_serpent_spear", suit: "club", rank: 12 },

  // Armors (6)
  { kind: "equip_bagua", suit: "spade", rank: 2 },
  { kind: "equip_bagua", suit: "club", rank: 2 },
  { kind: "equip_renwang", suit: "club", rank: 2 },
  { kind: "equip_renwang", suit: "spade", rank: 2 },
  { kind: "equip_vine_armor", suit: "spade", rank: 2 },
  { kind: "equip_vine_armor", suit: "club", rank: 2 },

  // Horses (8 classic mounts: 4 Offense -1 + 4 Defense +1)
  { kind: "equip_chitu", suit: "heart", rank: 5 },
  { kind: "equip_dayuan", suit: "spade", rank: 13 },
  { kind: "equip_zixing", suit: "diamond", rank: 13 },
  { kind: "equip_jingfan", suit: "heart", rank: 13 },
  { kind: "equip_dilu", suit: "club", rank: 5 },
  { kind: "equip_jueying", suit: "spade", rank: 5 },
  { kind: "equip_zhuahuang", suit: "heart", rank: 13 },
  { kind: "equip_hualiu", suit: "diamond", rank: 13 },

  // Treasure (1)
  { kind: "equip_wooden_ox", suit: "diamond", rank: 5 },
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
