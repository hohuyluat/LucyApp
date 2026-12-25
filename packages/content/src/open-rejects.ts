/**
 * Cặp "từ: nghĩa" bị loại sau khi đọc lại danh sách chọn tự động: nghĩa đúng trong từ điển nhưng hiếm hoặc sai ngữ cảnh,
 * sai loại từ, bị cụt chữ, hoặc phiên âm kiểu cũ. Bộ dựng thử nghĩa kế tiếp có đủ bằng chứng; không còn thì bỏ từ.
 * CHỈ dùng để loại — không bao giờ thêm nghĩa mới ở đây (nghĩa phải do nguồn mở cung cấp).
 */
const RAW = `
reservation: đặt | lobby: hành lang | seminar: xêmina | sandwich: kẹp | impact: va chạm | dental: âm răng | microphone: máy vi âm
buffet: búp phê | jog: đi | vitamin: sinh tố | parade: sự phô trương | deck: cỗ bài | puzzle: sự bối rối | headphone: ống nghe
microwave: vi sóng | gum: lợi | pan: cái giần | skate: cá đuối | play: chơi | might: có lẽ | run: chạy | service: vụ | lead: chì
form: hình | parent: mẹ | level: mực | per: mỗi | deal: chia bài | nothing: không | figure: đoán | answer: trả lời | sense: nghĩa
charge: điện tích | front: mặt trận | raise: nuôi | themselves: tự | claim: đòi | boy: trai | death: chết | technology: kỹ thuật
choice: sự lựa | pick: hái | current: dòng | former: cũ | response: trả lời | article: mạo từ | factor: thừa số | bed: đi ngủ
college: khoa | cent: phần trăm | doctor: tiến sĩ | agreement: hợp | bill: dự luật | post: bưu điện | conclusion: kết thúc
track: dấu | weight: cân | fill: đầy | surprise: ngạc nhiên | brother: em trai | sister: em gái | cousin: chị họ | otherwise: khác
tour: du lịch | overall: quần yếm | decade: chục | feed: ăn | gas: khí tê | flight: bay | lady: nữ | attract: hút | expand: khai triển
climb: lên | shot: bắn | blame: lỗi | mail: bưu điện | entry: mục từ | folk: dân | faith: tin | neighborhood: lân cận | latter: sau
tone: tiếng | joke: đùa | plate: mạ | victory: thắng | reward: thưởng | prime: số nguyên tố | gray: bạc | crash: bị sự cố | beauty: đẹp
luck: vận | bet: cá | examination: thi | crop: diều | hero: anh hùng | meter: cái đo | height: cao | march: hành khúc
aggressive: xâm lược | hunger: đói | thirst: khát | prison: tù | jail: tù | ignore: bơ | trace: dấu | lay: đẻ trứng | exchange: đổi
extra: thêm | opposition: đối lập | harm: hại | wed: cưới | hello: chào | total: tổng cộng | alarm: sự báo động | suit: hoa
volume: thể tích | revenue: thu nhập | brother: em | sister: em | parent: cha | current: dòng điện | ignore: kệ | shot: phát
opposition: đảng đối lập | microwave: vi ba | post: dán
`;
export const OPEN_REJECTS: ReadonlyMap<string, ReadonlySet<string>> = RAW.split(/[|\n]/).map((x) => x.trim()).filter(Boolean).reduce((m, x) => {
  const i = x.indexOf(":"), w = x.slice(0, i).trim();
  return m.set(w, (m.get(w) ?? new Set<string>()).add(x.slice(i + 1).trim()));
}, new Map<string, Set<string>>());
