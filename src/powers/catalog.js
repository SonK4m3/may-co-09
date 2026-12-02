// The twenty powers of MÁY CỜ 09 V5, in two families the owner named:
// - THI TRIỂN ("cast"): the effect happens in this turn.
// - TÍCH LUỸ ("bank"): the roll adds charges to the caster's meter, and the
//   payoff fires when the meter reaches the threshold; the rest stays banked.
//
// Data only. src/powers.js is the engine that reads `effect`.
// A power never adds more than one mark or removes more than two, and the win
// is still decided by the board, so no roll decides a match on its own.

export const FAMILY_LABELS = { cast: "THI TRIỂN", bank: "TÍCH LUỸ" };

export const POWER_CATALOG = [
  // --- THI TRIỂN: the eight the machine already had -------------------------
  { id: "bomb", name: "BOM", family: "cast", weight: 10, rule: "Xoá quân đối thủ nguy hiểm nhất.", needs: ["rivalMark"], effect: { kind: "remove", count: 1, pick: "threat" } },
  { id: "steal", name: "CƯỚP", family: "cast", weight: 8, rule: "Biến quân đối thủ nguy hiểm nhất thành quân của bạn.", needs: ["rivalMark"], effect: { kind: "swap" } },
  { id: "twin", name: "NHÂN ĐÔI", family: "cast", weight: 8, rule: "Đặt thêm một quân nữa vào ô trống đầu tiên.", needs: ["freeCell"], effect: { kind: "add", count: 1, pick: "anyEmpty" } },
  { id: "freeze", name: "ĐÓNG BĂNG", family: "cast", weight: 6, rule: "Đối thủ không gieo được ở lượt kế tiếp.", needs: ["always"], effect: { kind: "silence" } },
  { id: "swap", name: "ĐỔI", family: "cast", weight: 6, rule: "Đổi một quân của bạn lấy một quân của đối thủ.", needs: ["ownAndRival"], effect: { kind: "swap" } },
  { id: "silence", name: "CÂM LẶNG", family: "cast", weight: 5, rule: "Đối thủ không gieo được ở lượt kế tiếp.", needs: ["always"], effect: { kind: "silence" } },
  { id: "peek", name: "NHÌN", family: "cast", weight: 5, rule: "Chỉ ra ô trống tốt nhất cho bạn.", needs: ["freeCell"], effect: { kind: "hint", pick: "bestEmpty" } },
  { id: "blast", name: "NỔ KÉP", family: "cast", weight: 5, rule: "Xoá hai quân đối thủ ít nguy hiểm nhất.", needs: ["rivalMarks2"], effect: { kind: "remove", count: 2, pick: "least" } },
  // --- THI TRIỂN: five more, lighter and narrower --------------------------
  { id: "shove", name: "GẠT", family: "cast", weight: 4, rule: "Xoá quân đối thủ ít nguy hiểm nhất.", needs: ["rivalMark"], effect: { kind: "remove", count: 1, pick: "least" } },
  { id: "insert", name: "CHÈN", family: "cast", weight: 4, rule: "Đặt thêm một quân vào ô trống đầu tiên.", needs: ["freeCell"], effect: { kind: "add", count: 1, pick: "anyEmpty" } },
  { id: "switch", name: "TRÁO", family: "cast", weight: 4, rule: "Đổi quân yếu nhất của bạn với quân mạnh nhất của đối thủ, theo hướng có lợi.", needs: ["ownAndRival"], effect: { kind: "swap" } },
  { id: "mark", name: "ĐÁNH DẤU", family: "cast", weight: 3, rule: "Chỉ ra một ô trống bất kỳ cho bạn.", needs: ["freeCell"], effect: { kind: "hint", pick: "anyEmpty" } },
  { id: "lean", name: "NGHIÊNG", family: "cast", weight: 3, rule: "Chỉ ra một ô trống bất kỳ cho bạn.", needs: ["freeCell"], effect: { kind: "hint", pick: "anyEmpty" } },

  // --- TÍCH LUỸ: banked charges, paid at the meter's threshold -------------
  { id: "capacitor", name: "TỤ ĐIỆN", family: "bank", weight: 5, rule: "Nạp 1 điện; đủ 3 thì đặt thêm một quân vào ô tốt nhất.", needs: ["freeCell", "meter"], effect: { kind: "charge", charges: 1, pay: { kind: "add", count: 1, pick: "bestEmpty" } } },
  { id: "coil", name: "CUỘN DÂY", family: "bank", weight: 5, rule: "Nạp 1 điện; đủ 3 thì xoá quân nguy hiểm nhất.", needs: ["rivalMark", "meter"], effect: { kind: "charge", charges: 1, pay: { kind: "remove", count: 1, pick: "threat" } } },
  { id: "battery", name: "ẮC QUY", family: "bank", weight: 4, rule: "Nạp 2 điện; đủ 3 thì xoá hai quân nguy hiểm nhất.", needs: ["rivalMarks2", "meter"], effect: { kind: "charge", charges: 2, pay: { kind: "remove", count: 2, pick: "threat" } } },
  { id: "flywheel", name: "BÁNH ĐÀ", family: "bank", weight: 4, rule: "Nạp 1 điện; đủ 3 thì đối thủ mất lượt kế tiếp.", needs: ["always", "meter"], effect: { kind: "charge", charges: 1, pay: { kind: "freeze" } } },
  { id: "relay", name: "RƠ LE", family: "bank", weight: 4, rule: "Nạp 2 điện; đủ 3 thì biến quân nguy hiểm nhất thành quân của bạn.", needs: ["rivalMark", "meter"], effect: { kind: "charge", charges: 2, pay: { kind: "convert", pick: "threat" } } },
  { id: "dynamo", name: "MÁY PHÁT", family: "bank", weight: 4, rule: "Nạp 1 điện; đủ 3 thì chỉ ra ô trống tốt nhất.", needs: ["freeCell", "meter"], effect: { kind: "charge", charges: 1, pay: { kind: "hint", pick: "bestEmpty" } } },
  { id: "fuse", name: "CẦU CHÌ", family: "bank", weight: 3, rule: "Nạp 1 điện; đủ 3 thì đối thủ không gieo được lượt kế tiếp.", needs: ["always", "meter"], effect: { kind: "charge", charges: 1, pay: { kind: "silence" } } },
];

export const POWER_BY_ID = Object.fromEntries(POWER_CATALOG.map((power) => [power.id, power]));
export const POWER_ORDER = POWER_CATALOG.map((power) => power.id);
export const CAST_IDS = POWER_CATALOG.filter((power) => power.family === "cast").map((power) => power.id);
export const BANK_IDS = POWER_CATALOG.filter((power) => power.family === "bank").map((power) => power.id);
export const WEIGHTS = Object.fromEntries(POWER_CATALOG.map((power) => [power.id, power.weight]));

export function other(side) {
  return side === 1 ? 2 : 1;
}

export function marksOf(board, side) {
  const out = [];
  for (let i = 0; i < board.length; i += 1) if (board[i] === side) out.push(i);
  return out;
}

export function emptyCells(board) {
  const out = [];
  for (let i = 0; i < board.length; i += 1) if (board[i] === 0) out.push(i);
  return out;
}

// A power whose condition does not hold is never rolled, so a hit always does
// something. The meter condition only affects the bank family: a banked power
// can always bank, because the charge itself is the action.
export function availablePowers(state) {
  const side = state.turn;
  const rival = other(side);
  const rivalMarks = marksOf(state.board, rival).length;
  const ownMarks = marksOf(state.board, side).length;
  const free = emptyCells(state.board).length;
  return POWER_ORDER.filter((id) => {
    const needs = POWER_BY_ID[id].needs;
    if ((state.blockedPowers || []).includes(id)) return false;
    return needs.every((need) => {
      if (need === "always" || need === "meter") return true;
      if (need === "rivalMark") return rivalMarks > 0;
      if (need === "rivalMarks2") return rivalMarks > 1;
      if (need === "freeCell") return free > 0;
      if (need === "ownMark") return ownMarks > 0;
      if (need === "ownAndRival") return ownMarks > 0 && rivalMarks > 0;
      return false;
    });
  });
}
