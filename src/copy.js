// Every string the player reads. Code comments and identifiers stay English;
// the interface is Vietnamese because the owner reads it.

export const MACHINE = {
  brand: "MÁY CỜ",
  number: "09",
  tapeLabel: "MÁY IN QUYỀN NĂNG",
  rulesTitle: "LUẬT MÁY",
  close: "ĐÓNG",
};

export const SIDE = {
  1: "BẠN",
  2: "MÁY",
};

export const TURN = {
  yours: "LƯỢT BẠN",
  theirs: "MÁY ĐANG NGHĨ",
  twoPlayerX: "LƯỢT X",
  twoPlayerO: "LƯỢT O",
  over: "VÁN ĐÃ XONG",
};

export const TALLY = {
  win: "THẮNG",
  loss: "THUA",
  draw: "HÒA",
};

export const RESULT = {
  win: "BẠN THẮNG",
  loss: "MÁY THẮNG",
  draw: "HÒA",
  paper: "HẾT GIẤY",
  xWin: "X THẮNG",
  oWin: "O THẮNG",
  twoDraw: "HÒA",
  powers: "QUYỀN NĂNG TRONG VÁN",
  noPowers: "Ván này không gieo được quyền năng nào.",
  rematch: "VÁN MỚI",
  sweep: "QUÉT BÀN",
};

export const TAPE = {
  miss: "TRẮNG TAY",
  missNote: "không gieo được gì",
  silenced: "BỊ CÂM LẶNG",
  silencedNote: "không gieo được lượt này",
  skip: "MẤT LƯỢT",
  skipNote: "bị đóng băng",
  winNoRoll: "THẮNG — KHÔNG GIEO",
  dud: "HỤT",
  dudNote: "không có mục tiêu",
  swapNone: "KHÔNG ĐỔI",
  swapNoneNote: "không có nước đổi nào tốt hơn",
  paper: "HẾT GIẤY",
  paperNote: "máy đã in hết 12 lượt",
  full: "BÀN ĐẦY",
  fullNote: "không còn ô trống",
};

export const POWERS = {
  bomb: {
    name: "BOM",
    rule: "Xoá một quân đối thủ đang nguy hiểm nhất.",
  },
  steal: {
    name: "CHIẾM",
    rule: "Biến một quân đối thủ thành quân của mình.",
  },
  twin: {
    name: "NHÂN ĐÔI",
    rule: "Đặt thêm một quân nữa vào ô trống tốt nhất.",
  },
  freeze: {
    name: "ĐÓNG BĂNG",
    rule: "Đối thủ mất lượt kế tiếp.",
  },
  swap: {
    name: "HOÁN VỊ",
    rule: "Đổi chỗ một quân mình với một quân đối thủ.",
  },
  silence: {
    name: "CÂM LẶNG",
    rule: "Đối thủ không gieo được ở lượt kế tiếp.",
  },
};

export const MODE = {
  machine: "MÁY",
  twoPlayer: "NGƯỜI",
  label: "ĐỐI THỦ",
};

export const LEVEL = {
  easy: "DỄ",
  normal: "VỪA",
  hard: "KHÓ",
  label: "MÁY",
};

export const CODEX = {
  title: "SỔ QUYỀN NĂNG",
  met: (met, total) => `đã gặp ${met}/${total} quyền năng`,
  seen: (n) => `×${n}`,
  unseen: "chưa gặp",
  reset: "XOÁ SỔ",
  note: "Sổ chỉ đếm những quyền năng bạn đã thấy in ra, và nằm trong máy này.",
};

export const SEED = {
  label: (code) => `MÃ VÁN ${code}`,
  copy: "CHÉP LIÊN KẾT",
  copied: "ĐÃ CHÉP",
  failed: "KHÔNG CHÉP ĐƯỢC",
  today: "VÁN HÔM NAY",
  hint: "Cùng một mã thì hai máy ra cùng một dãy quyền năng.",
  chip: (code) => `VÁN HÔM NAY · ${code}`,
  chipTitle: "Chơi đúng ván của hôm nay",
};

export const RULES = {
  intro:
    "Bấm một ô. Quân của bạn đặt xuống trước, sau đó máy gieo một quyền năng ẩn và in ra cuộn giấy trước khi bàn cờ đổi.",
  odds: (chance) =>
    `Mỗi lượt có ${Math.round(chance * 100)}% cơ hội gieo được quyền năng. Máy cũng gieo như bạn.`,
  paper: (turns) => `Ván tự dừng ở ${turns} lượt, gọi là hết giấy.`,
  seed: "Mỗi ván có một mã. Gửi liên kết cho người khác là họ chơi lại đúng ván đó.",
  keys: "Bàn phím: Tab để chọn ô, Enter để đặt quân.",
};

export function cellLabel(index) {
  return `ô ${index + 1}`;
}

export function sideName(side) {
  return SIDE[side] || "";
}
