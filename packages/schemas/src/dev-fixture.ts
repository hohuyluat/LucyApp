import { DEV_FIXTURE_LICENSE, type Lesson, type Word } from "./content";

/**
 * DỮ LIỆU CHẠY THỬ (dev/test) — KHÔNG phải kho nội dung thật.
 * license = "DEV-FIXTURE": validator publish ở production phải từ chối (EPIC-02 sẽ thay bằng kho dựng từ nguồn mở + biên soạn tay).
 * Drill cloze dựng bằng luật đơn giản: che từ mục tiêu trong câu ví dụ, nhiễu = từ cùng loại khác.
 */
type Row = [word: string, pos: Word["pos"], meaning: string, emoji: string, en: string, vi: string];

const OFFICE: Row[] = [
  ["meeting", "noun", "cuộc họp", "🤝", "The meeting starts at nine tomorrow morning", "Cuộc họp bắt đầu lúc chín giờ sáng mai"],
  ["deadline", "noun", "hạn chót", "⏰", "We must finish the report before the deadline", "Chúng ta phải hoàn thành báo cáo trước hạn chót"],
  ["report", "noun", "báo cáo", "📄", "She wrote a short report about sales", "Cô ấy viết một báo cáo ngắn về doanh số"],
  ["schedule", "noun", "lịch trình", "📅", "Please check the schedule for next week", "Vui lòng kiểm tra lịch trình tuần tới"],
  ["colleague", "noun", "đồng nghiệp", "🧑‍💼", "My colleague helped me with the project", "Đồng nghiệp của tôi đã giúp tôi làm dự án"],
  ["attend", "verb", "tham dự", "🎟️", "Many employees attend the weekly training", "Nhiều nhân viên tham dự buổi đào tạo hằng tuần"],
  ["submit", "verb", "nộp", "📤", "Please submit your application by Friday", "Vui lòng nộp đơn của bạn trước thứ Sáu"],
  ["approve", "verb", "phê duyệt", "✅", "The manager will approve the budget today", "Quản lý sẽ phê duyệt ngân sách hôm nay"],
  ["urgent", "adj", "khẩn cấp", "🚨", "This is an urgent message for the director", "Đây là tin nhắn khẩn cấp cho giám đốc"],
  ["available", "adj", "có sẵn, rảnh", "🟢", "Is the conference room available this afternoon", "Phòng họp có trống chiều nay không"],
  ["temporary", "adj", "tạm thời", "⏳", "He accepted a temporary position at the bank", "Anh ấy nhận một vị trí tạm thời ở ngân hàng"],
  ["promptly", "adv", "ngay lập tức", "⚡", "Please reply to the email promptly", "Vui lòng trả lời email ngay lập tức"],
  ["recently", "adv", "gần đây", "🕒", "The company recently opened a new office", "Công ty gần đây đã mở một văn phòng mới"],
  ["agenda", "noun", "chương trình nghị sự", "🗒️", "Everyone received the agenda before the meeting", "Mọi người nhận chương trình trước cuộc họp"],
  ["client", "noun", "khách hàng", "💼", "Our client wants a faster delivery date", "Khách hàng của chúng tôi muốn ngày giao nhanh hơn"],
];

const LOGISTICS: Row[] = [
  ["shipment", "noun", "lô hàng", "📦", "Please track the shipment using this code", "Vui lòng theo dõi lô hàng bằng mã này"],
  ["warehouse", "noun", "nhà kho", "🏭", "The goods are stored in the warehouse", "Hàng hóa được cất trong nhà kho"],
  ["invoice", "noun", "hóa đơn", "🧾", "We will send the invoice by email today", "Chúng tôi sẽ gửi hóa đơn qua email hôm nay"],
  ["delivery", "noun", "việc giao hàng", "🚚", "Delivery usually takes three working days", "Việc giao hàng thường mất ba ngày làm việc"],
  ["inventory", "noun", "hàng tồn kho", "📋", "They count the inventory every month", "Họ kiểm đếm hàng tồn kho mỗi tháng"],
  ["ship", "verb", "vận chuyển", "🚢", "We ship orders to customers worldwide", "Chúng tôi gửi đơn hàng đến khách trên toàn thế giới"],
  ["load", "verb", "chất hàng", "⬆️", "Workers load the boxes onto the truck", "Công nhân chất các thùng lên xe tải"],
  ["order", "verb", "đặt hàng", "🛒", "You can order the parts directly online", "Bạn có thể đặt các linh kiện trực tiếp trực tuyến"],
  ["fragile", "adj", "dễ vỡ", "🥚", "Handle this fragile package with great care", "Hãy xử lý gói hàng dễ vỡ này thật cẩn thận"],
  ["domestic", "adj", "trong nước", "🏠", "Domestic shipping is cheaper than international shipping", "Vận chuyển trong nước rẻ hơn vận chuyển quốc tế"],
  ["overdue", "adj", "quá hạn", "📛", "The payment for this invoice is overdue", "Khoản thanh toán cho hóa đơn này đã quá hạn"],
  ["directly", "adv", "trực tiếp", "➡️", "The supplier delivers directly to our store", "Nhà cung cấp giao trực tiếp đến cửa hàng chúng tôi"],
  ["carefully", "adv", "cẩn thận", "🧤", "Please unpack the equipment carefully", "Vui lòng mở thiết bị ra một cách cẩn thận"],
  ["supplier", "noun", "nhà cung cấp", "🏢", "The supplier promised a faster response", "Nhà cung cấp hứa sẽ phản hồi nhanh hơn"],
  ["package", "noun", "kiện hàng", "🎁", "The package arrived two days earlier than expected", "Kiện hàng đến sớm hơn dự kiến hai ngày"],
];

function buildLesson(id: string, zone: string, difficulty: number, titleVi: string, titleEn: string, rows: Row[]): Lesson {
  const src = { type: "DEV_FIXTURE", id, license: DEV_FIXTURE_LICENSE, attribution: "Dữ liệu chạy thử nội bộ, không dùng cho production" };
  const ids = rows.map((_, i) => `${id}_w${String(i + 1).padStart(2, "0")}`);
  const words: Word[] = rows.map(([word, pos, meaning, emoji, en, vi], i) => {
    const wid = ids[i]!;
    const samePos = rows.map((r, j) => ({ r, j })).filter(({ r, j }) => j !== i && r[1] === pos).map(({ j }) => j);
    const others = rows.map((_, j) => j).filter((j) => j !== i);
    // nhiễu ưu tiên cùng loại từ, bù bằng từ khác
    const dIdx = [...samePos, ...others.filter((j) => !samePos.includes(j))].slice(0, 6);
    const cloze = en.toLowerCase().includes(word)
      ? {
          example_id: "ex1",
          sentence: en.replace(new RegExp(word, "i"), "_____"),
          answer: word,
          options: { kind: "VOCAB" as const, distractors: dIdx.slice(0, 3).map((j) => rows[j]![0]) },
          grammar_note: null,
        }
      : null;
    return {
      word_id: wid,
      word,
      pos,
      phonetic: null,
      meaning_vi: meaning,
      audio: { url: null, tts: "BROWSER", source: null },
      image: { kind: "EMOJI", emoji },
      examples: [{ id: "ex1", en, vi, tag: "WORK", audio_url: null, source: src }],
      drills: { cloze, reply: null },
      word_family: null,
      distractor_ids: dIdx.map((j) => ids[j]!),
    };
  });
  return { lesson_id: id, zone, difficulty, title_vi: titleVi, title_en: titleEn, is_published: false, curation: { status: "DRAFT" }, words };
}

export function buildDevFixtureLessons(): Lesson[] {
  return [
    buildLesson("DEV001", "OFFICE", 1, "Công việc văn phòng", "Office Work", OFFICE),
    buildLesson("DEV002", "LOGISTICS", 1, "Giao nhận hàng", "Shipping & Delivery", LOGISTICS),
  ];
}
