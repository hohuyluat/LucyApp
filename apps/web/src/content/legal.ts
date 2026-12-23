/**
 * US-10.4: nội dung pháp lý (bản NHÁP kỹ thuật, mô tả đúng hành vi hệ thống hiện tại).
 * Phải được luật sư/người có thẩm quyền rà soát trước khi ra mắt công khai (xem docs/launch-checklist.md).
 * Đổi nội dung có ý nghĩa pháp lý → tăng `access.terms_version` trong app_config để buộc đồng ý lại.
 */
export interface LegalDoc { title: string; updated: string; draft: boolean; sections: { h: string; p: string[] }[] }
export const LEGAL_UPDATED = "2026-12-06";
const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "support@lucy.example";

export const TERMS: LegalDoc = {
  title: "Điều khoản sử dụng", updated: LEGAL_UPDATED, draft: true,
  sections: [
    { h: "1. Dịch vụ", p: ["Lucy là trò chơi học từ vựng tiếng Anh/TOEIC trên web. Bạn chơi các bài học ngẫu nhiên, nhận điểm kinh nghiệm (XP) và Xu trong trò chơi, mua và sưu tầm vật phẩm ảo.", "Dịch vụ được cung cấp \"nguyên trạng\". Chúng tôi cố gắng giữ nội dung chính xác nhưng không bảo đảm mọi mục từ, nghĩa hay ví dụ đều không có sai sót; bạn có thể báo lỗi ngay trong ứng dụng."] },
    { h: "2. Tài khoản", p: ["Bạn cần cung cấp email hợp lệ và giữ bí mật mật khẩu. Bạn chịu trách nhiệm với hoạt động trên tài khoản của mình.", "Bạn có thể xuất dữ liệu hoặc xóa tài khoản bất cứ lúc nào trong mục Hồ sơ."] },
    { h: "3. Hành vi bị cấm", p: ["Không gian lận điểm/Xu (ví dụ dùng công cụ tự động, khai thác lỗi, gửi dữ liệu giả), không tấn công hoặc làm quá tải dịch vụ, không dùng email dùng một lần để lách giới hạn, không sao chép trái phép nội dung.", "Điểm và Xu được máy chủ tính và kiểm tra lại; chúng tôi có thể điều chỉnh hoặc thu hồi điểm/Xu/vật phẩm có được do gian lận hoặc lỗi hệ thống, và có thể khóa tài khoản vi phạm."] },
    { h: "4. Vật phẩm ảo và Xu", p: ["Xu và vật phẩm ảo chỉ có giá trị trong trò chơi. Xem thêm mục \"Vật phẩm ảo & Xu\"."] },
    { h: "5. Nội dung và bản quyền", p: ["Nội dung học (từ vựng, câu ví dụ) có nguồn và giấy phép được liệt kê tại trang \"Nguồn dữ liệu\". Phần mã nguồn, thiết kế và vật phẩm của Lucy thuộc về chủ sở hữu dịch vụ."] },
    { h: "6. Thay đổi và chấm dứt", p: ["Chúng tôi có thể cập nhật điều khoản; khi có thay đổi quan trọng, bạn sẽ được yêu cầu đồng ý lại trước khi tiếp tục. Chúng tôi có thể thay đổi, tạm ngưng hoặc ngừng dịch vụ; nếu ngừng hẳn, chúng tôi sẽ thông báo trước một thời gian hợp lý."] },
    { h: "7. Liên hệ", p: [`Mọi thắc mắc: ${CONTACT}.`] },
  ],
};

export const PRIVACY: LegalDoc = {
  title: "Chính sách quyền riêng tư", updated: LEGAL_UPDATED, draft: true,
  sections: [
    { h: "1. Dữ liệu chúng tôi thu thập", p: ["Tài khoản: email, tên hiển thị, mật khẩu (chỉ lưu dạng băm argon2id), mục tiêu TOEIC (tùy chọn), múi giờ.", "Học tập: tiến độ từng từ, lịch sử bài học, XP, level, chuỗi ngày, ví Xu và kho vật phẩm cùng sổ giao dịch.", "Đo lường sử dụng: sự kiện ẩn danh theo tài khoản (ví dụ bắt đầu bài, hoàn thành chặng) không chứa nội dung bạn gõ; lưu tối đa 180 ngày. Bạn có thể tắt trong Hồ sơ → Quyền riêng tư (sự kiện liên quan điểm/Xu vẫn được ghi để chống gian lận).", "Kỹ thuật: địa chỉ IP được dùng tạm thời trong bộ nhớ để giới hạn tốc độ, không lưu lâu dài; nhật ký lỗi không chứa email, mật khẩu hay mã đăng nhập."] },
    { h: "2. Mục đích sử dụng", p: ["Vận hành trò chơi, tính điểm/Xu chính xác, chống gian lận, cải thiện nội dung và chất lượng dịch vụ. Chúng tôi không bán dữ liệu cá nhân và không dùng cho quảng cáo."] },
    { h: "3. Bên thứ ba (chỉ khi tính năng được bật)", p: ["YouTube (youtube-nocookie.com): chỉ tải khi bạn xem clip trong một thẻ từ; có thể đặt cookie của YouTube theo chính sách của họ.", "Google: nếu bạn chọn đăng nhập bằng Google, chúng tôi nhận email và tên hiển thị đã xác minh.", "Dịch vụ gửi email (đặt lại mật khẩu), dịch vụ theo dõi lỗi (không kèm dữ liệu cá nhân), Cloudflare Turnstile (chống bot) có thể được dùng khi cấu hình."] },
    { h: "4. Quyền của bạn", p: ["Xuất toàn bộ dữ liệu cá nhân dạng JSON và xóa tài khoản ngay trong Hồ sơ. Khi xóa, thông tin định danh được ẩn danh hóa; sổ giao dịch được giữ lại ở dạng không còn gắn với danh tính để bảo đảm tính toàn vẹn kế toán của trò chơi.", `Muốn sửa/truy cập/khiếu nại: ${CONTACT}.`] },
    { h: "5. Bảo mật và lưu trữ", p: ["Kết nối HTTPS, cookie đăng nhập httpOnly, mật khẩu băm, giới hạn tốc độ, ghi nhật ký thao tác quản trị. Dữ liệu được sao lưu định kỳ; không hệ thống nào an toàn tuyệt đối, và chúng tôi sẽ thông báo nếu có sự cố ảnh hưởng đến dữ liệu của bạn."] },
    { h: "6. Trẻ em", p: ["Dịch vụ dành cho người từ 13 tuổi trở lên. Người dưới 18 tuổi nên có sự đồng ý của phụ huynh/người giám hộ."] },
  ],
};

export const VIRTUAL: LegalDoc = {
  title: "Vật phẩm ảo & Xu", updated: LEGAL_UPDATED, draft: true,
  sections: [
    { h: "Xu và vật phẩm là gì", p: ["Xu là đơn vị tính trong trò chơi, kiếm được khi học và dùng để mua vật phẩm ảo (trang phục, khung avatar, thú cưng, vật phẩm tiêu hao). Hiện tại không có hình thức mua Xu bằng tiền thật."] },
    { h: "Quy tắc", p: ["Xu và vật phẩm không có giá trị quy đổi ra tiền, không thể rút, chuyển nhượng hay bán lại giữa người dùng.", "Mỗi ngày có trần số Xu kiếm được; XP vẫn tăng khi chạm trần.", "Vật phẩm đã mua không được hoàn Xu, trừ khi lỗi hệ thống hoặc theo quy định pháp luật.", "Quà lên level trùng vật phẩm sẽ được quy đổi thành Xu theo tỷ lệ hiển thị khi nhận.", "Chúng tôi có thể điều chỉnh giá, tắt bán hoặc cân bằng lại nền kinh tế trong game; vật phẩm bạn đã sở hữu được giữ nguyên."] },
    { h: "Tính năng trả phí trong tương lai", p: ["Nếu sau này có thanh toán, chúng tôi sẽ cập nhật điều khoản, nêu rõ giá, quyền lợi và chính sách hoàn tiền trước khi bán."] },
  ],
};

export const COOKIES: LegalDoc = {
  title: "Cookie & đo lường", updated: LEGAL_UPDATED, draft: true,
  sections: [
    { h: "Cookie chúng tôi đặt", p: ["lucy_at, lucy_rt: cookie đăng nhập (httpOnly, thời hạn ngắn/dài), bắt buộc để dịch vụ hoạt động. Không có cookie quảng cáo hay theo dõi liên trang.", "Lưu trữ cục bộ trên trình duyệt: tiến độ bài đang chơi (để vào lại đúng chỗ) và bộ nhớ đệm ứng dụng (PWA). Bạn có thể xóa trong cài đặt trình duyệt."] },
    { h: "Đo lường", p: ["Chúng tôi dùng hệ thống đo lường nội bộ (không dùng công cụ phân tích bên thứ ba). Bạn có thể tắt trong Hồ sơ."] },
    { h: "Bên thứ ba", p: ["Khi xem clip, YouTube có thể đặt cookie riêng theo chính sách của YouTube."] },
  ],
};

export const CONTACT_INFO = { email: CONTACT };
