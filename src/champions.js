// The six champions of MÁY CỜ 09: one character per player, picked before a
// match, each with one passive that is always on for its owner.
//
// Data only. src/rules.js reads `passive` and applies it inside the same steps
// the machine already plays, so a champion changes numbers and marks, never the
// win condition or the board size.

export const DEFAULT_CHAMPION = "printer";

export const CHAMPIONS = [
  {
    id: "printer",
    name: "THỢ IN",
    rule: "Lần gieo đầu tiên của bạn trong ván luôn trúng quyền năng.",
    passive: "firstRollHit",
    trigger: "THỢ IN: lần gieo đầu chắc chắn trúng",
  },
  {
    id: "battery",
    name: "ẮC QUY",
    rule: "Đồng hồ TÍCH LUỸ của bạn khởi đầu với 1 điện.",
    passive: "meterStart",
    trigger: "ẮC QUY: đồng hồ có sẵn 1 điện",
  },
  {
    id: "shield",
    name: "KHIÊN",
    rule: "Quân đầu tiên bị quyền năng đối thủ xoá sẽ được giữ lại, một lần.",
    passive: "shield",
    trigger: "KHIÊN: giữ lại một quân",
  },
  {
    id: "deaf",
    name: "NGƯỜI ĐIẾC",
    rule: "CÂM LẶNG không chặn được lần gieo của bạn.",
    passive: "deaf",
    trigger: "NGƯỜI ĐIẾC: bỏ qua CÂM LẶNG",
  },
  {
    id: "seer",
    name: "MẮT THẦN",
    rule: "Mỗi lượt của bạn, ô trống tốt nhất được chỉ ra.",
    passive: "seer",
    trigger: "MẮT THẦN: chỉ ô tốt nhất",
  },
  {
    id: "tailor",
    name: "THỢ MAY",
    rule: "Cơ hội gieo trúng của bạn là 68% thay vì 60%.",
    passive: "chance",
    trigger: "THỢ MAY: cơ hội 68%",
  },
];

export const CHAMPION_IDS = CHAMPIONS.map((champion) => champion.id);
export const CHAMPION_BY_ID = Object.fromEntries(CHAMPIONS.map((champion) => [champion.id, champion]));

export function isChampionId(id) {
  return typeof id === "string" && CHAMPION_IDS.includes(id);
}

export function championById(id) {
  if (!isChampionId(id)) throw new Error(`unknown champion: ${String(id)}`);
  return CHAMPION_BY_ID[id];
}

// A pick that arrives from a browser can be anything; anything unknown falls
// back to the default champion, so a seat always has one.
export function normalizeChampion(id) {
  return isChampionId(id) ? id : DEFAULT_CHAMPION;
}

// The passive of one side, or null when no champions were passed at all (the
// old tests and the pure model call createGame with no options).
export function passiveOf(champions, side) {
  if (!champions) return null;
  const id = normalizeChampion(champions[side === 1 ? "x" : "o"]);
  return CHAMPION_BY_ID[id].passive;
}
