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
  peek: {
    name: "NHÌN",
    rule: "Chỉ ra ô trống tốt nhất cho bạn.",
  },
  blast: {
    name: "NỔ KÉP",
    rule: "Xoá hai quân đối thủ nguy hiểm nhất.",
  },
};

export const DAILY = {
  title: "THỬ THÁCH NGÀY",
  streak: (n) => `CHUỖI ${n} NGÀY`,
  first: "NGÀY ĐẦU",
  copy: "CHÉP KẾT QUẢ",
  copied: "ĐÃ CHÉP",
  failed: "KHÔNG CHÉP ĐƯỢC",
  note: "Cùng một mã cho mọi người trong ngày. Chuỗi đếm những ngày bạn chơi xong.",
  line: (day, streak) => `THỬ THÁCH NGÀY ${day}${streak > 1 ? ` · CHUỖI ${streak} NGÀY` : ""}`,
};

export const BOARD = {
  label: "BÀN CỜ",
  small: "3x3",
  large: "10x10",
  hint: "3x3 thắng ba, 12 lượt. 10x10 thắng bốn, 40 lượt.",
};

export const PROFILE = {
  title: "NGƯỜI CHƠI",
  name: "TÊN",
  face: "MẶT MÁY",
  reset: "XOÁ HỒ SƠ",
  saved: "ĐÃ LƯU",
  stats: (w, l, d) => `${w} THẮNG · ${l} THUA · ${d} HÒA`,
  matches: (n) => `${n} VÁN`,
  seen: "QUYỀN NĂNG ĐÃ GẶP",
  none: "CHƯA GẶP",
};

export const FAMILY = {
  cast: "THI TRIỂN",
  bank: "TÍCH LUỸ",
};

export const SETTINGS = {
  title: "CÀI MÁY",
  mode: "CHẾ ĐỘ",
  powers: "QUYỀN NĂNG",
  classic: "CỔ ĐIỂN",
  classicHint: "Không gieo. Tic tac toe như cũ.",
  theme: "ÁNH SÁNG",
  night: "BAN ĐÊM",
  day: "BAN NGÀY",
  sound: "ÂM THANH",
  on: "BẬT",
  off: "TẮT",
  soundHint: "Hai tiếng ngắn: bấm phím và máy in. Mặc định tắt.",
  storage: "Chuỗi ngày nằm trong máy này; xoá dữ liệu trình duyệt là mất.",
};

export const TAPE_CLASSIC = "CỔ ĐIỂN";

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
