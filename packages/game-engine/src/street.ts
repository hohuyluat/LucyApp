import { matcher, tilesOf, typingLine, type Line, type Match } from "./chat";
import type { Typing } from "./home";

/**
 * Tình huống ngoài phố: mỗi bước cho biết việc cần làm bằng tiếng Việt, người chơi ghép từ thành câu tiếng Anh, nhân vật làm theo.
 * Câu đúng tiếng Anh nhưng chưa phải lúc thì có chuyện xảy ra (xe tới, người kia chưa hiểu…), không chỉ báo sai.
 */
export type StreetAct = "walk" | "stop" | "wave" | "take" | "talk" | "cheer" | "look";
export interface StreetStep { say: string; /** việc cần làm */ goal: string; also?: string[]; /** từ ghi vào lịch ôn */ word: string; act: StreetAct; done: Line }
export interface StreetScene { id: string; emoji: string; title: string; intro: Line; steps: readonly StreetStep[]; /** câu hợp ngữ pháp nhưng không nên lúc này */ traps: readonly { say: string; why: string }[]; end: Line }
const L = (en: string, vi: string): Line => ({ en, vi });
const S = (say: string, goal: string, word: string, act: StreetAct, en: string, vi: string, also?: string[]): StreetStep => ({ say, goal, word, act, done: L(en, vi), ...(also ? { also } : {}) });

export const STREET: readonly StreetScene[] = [
  { id: "CROSS", emoji: "🚦", title: "Giúp cụ bà qua đường", intro: L("Excuse me. Can you help me cross the street?", "Xin lỗi. Cháu giúp bà qua đường được không?"), steps: [
    S("Hold her hand.", "Nắm tay bà", "hand", "take", "Thank you, dear.", "Cảm ơn cháu.", ["Take her hand."]),
    S("Wait for the green light.", "Chờ đèn xanh", "light", "stop", "The light is green now.", "Đèn xanh rồi."),
    S("Look left and right.", "Nhìn trái, nhìn phải", "look", "look", "No cars are coming.", "Không có xe nào tới."),
    S("Walk across the street.", "Đi qua đường", "street", "walk", "We are on the other side!", "Mình sang tới bên kia rồi!", ["Cross the street."])],
    traps: [{ say: "Run across the street.", why: "Bà không chạy được, và chạy qua đường rất nguy hiểm." }, { say: "Wait for the red light.", why: "Đèn đỏ thì phải đứng lại, chưa được qua." }], end: L("You are very kind. Have a nice day!", "Cháu tốt bụng quá. Chúc cháu một ngày vui!") },
  { id: "TOURIST", emoji: "🗺️", title: "Chỉ đường cho du khách", intro: L("Hello! I'm lost. Where is the hotel?", "Xin chào! Tôi bị lạc. Khách sạn ở đâu?"), steps: [
    S("Can I see your map?", "Xin xem bản đồ của họ", "map", "talk", "Sure. Here you are.", "Được chứ. Đây."),
    S("Go straight to the fountain.", "Bảo đi thẳng tới đài phun nước", "straight", "look", "OK, straight to the fountain.", "Vâng, thẳng tới đài phun nước."),
    S("Turn right at the bench.", "Bảo rẽ phải ở chỗ ghế dài", "turn", "wave", "Right at the bench. And then?", "Rẽ phải ở ghế dài. Rồi sao nữa?"),
    S("The hotel is on your left.", "Bảo khách sạn nằm bên tay trái", "hotel", "wave", "I can see it now!", "Tôi thấy rồi!")],
    traps: [{ say: "Turn left at the bench.", why: "Rẽ trái là ra sân bay, du khách lại lạc mất." }, { say: "The hotel is on your right.", why: "Bên phải là quán ăn, không phải khách sạn." }], end: L("Thank you so much! Your town is beautiful.", "Cảm ơn nhiều lắm! Thị trấn của bạn đẹp quá.") },
  { id: "WALLET", emoji: "👛", title: "Nhặt được ví", intro: L("There is a wallet on the ground.", "Có một chiếc ví dưới đất."), steps: [
    S("Pick up the wallet.", "Nhặt chiếc ví lên", "wallet", "take", "It is heavy. There is a name card inside.", "Ví khá nặng. Bên trong có một tấm danh thiếp."),
    S("Read the name on the card.", "Đọc tên trên danh thiếp", "card", "look", "The name is Tom Baker.", "Tên là Tom Baker."),
    S("Call the phone number.", "Gọi số điện thoại", "phone", "talk", "Hello? Oh, that's my wallet!", "A lô? Ôi, ví của tôi!"),
    S("Give the wallet back.", "Trả lại ví", "give", "wave", "Everything is here. Thank you!", "Còn đủ cả. Cảm ơn bạn!", ["Give back the wallet."])],
    traps: [{ say: "Keep the wallet.", why: "Ví của người khác thì phải trả lại." }, { say: "Read the name on the phone.", why: "Tên nằm trên tấm danh thiếp." }], end: L("You are an honest person!", "Bạn thật thà quá!") },
  { id: "FRUIT", emoji: "🍎", title: "Mua trái cây ở sạp", intro: L("Good morning! Fresh fruit here!", "Chào buổi sáng! Trái cây tươi đây!"), steps: [
    S("How much are the apples?", "Hỏi giá táo", "apple", "talk", "They are two dollars each.", "Hai đô la một quả."),
    S("I would like three apples.", "Nói muốn mua ba quả táo", "three", "talk", "Three apples. Anything else?", "Ba quả táo. Còn gì nữa không?", ["I want three apples.", "I'd like three apples."]),
    S("Can I have a bag?", "Xin một cái túi", "bag", "talk", "Of course. That is six dollars.", "Dĩ nhiên. Tất cả là sáu đô la."),
    S("Here is the money.", "Đưa tiền", "money", "take", "Thank you. Here is your fruit.", "Cảm ơn. Trái cây của bạn đây.", ["Here you are."])],
    traps: [{ say: "I would like three oranges.", why: "Bạn đang muốn mua táo, không phải cam." }, { say: "How much are the bags?", why: "Hỏi giá táo trước đã." }], end: L("Enjoy your apples!", "Ăn táo ngon miệng nhé!") },
  { id: "TRASH", emoji: "🗑️", title: "Dọn rác ở quảng trường", intro: L("Oh no! Someone left trash near the fountain.", "Ôi! Ai đó để rác gần đài phun nước."), steps: [
    S("Put on the gloves.", "Đeo găng tay", "gloves", "take", "Now my hands are safe.", "Giờ tay mình an toàn rồi."),
    S("Pick up the bottles.", "Nhặt các chai lên", "bottle", "take", "One, two, three bottles!", "Một, hai, ba cái chai!"),
    S("Put the bottles in the bin.", "Bỏ chai vào thùng rác", "bin", "walk", "The ground is clean again.", "Mặt đất lại sạch rồi."),
    S("Wash your hands.", "Rửa tay", "wash", "look", "Clean and fresh!", "Sạch sẽ, thơm tho!")],
    traps: [{ say: "Put the bottles in the fountain.", why: "Làm vậy nước sẽ bẩn. Rác phải vào thùng." }, { say: "Kick the bottles.", why: "Đá chai chỉ làm rác văng khắp nơi." }], end: L("The square looks great. Good job!", "Quảng trường đẹp hẳn. Giỏi lắm!") },
  { id: "CHILD", emoji: "🧒", title: "Em bé bị lạc", intro: L("I can't find my mom!", "Em không tìm thấy mẹ!"), steps: [
    S("Don't cry. I can help you.", "Dỗ em: đừng khóc, mình giúp được", "help", "talk", "Really? Thank you.", "Thật ạ? Cảm ơn anh chị."),
    S("What is your name?", "Hỏi tên em", "name", "talk", "My name is Anna.", "Em tên là Anna."),
    S("What is your mom wearing?", "Hỏi mẹ em đang mặc gì", "wear", "look", "She is wearing a yellow dress.", "Mẹ em mặc váy vàng."),
    S("Look! She is over there.", "Chỉ cho em: mẹ ở đằng kia", "there", "wave", "Mom! Mom!", "Mẹ ơi! Mẹ ơi!")],
    traps: [{ say: "Go home alone.", why: "Em bé không được đi về một mình." }, { say: "What is your mom eating?", why: "Cần biết mẹ em mặc gì để nhận ra." }], end: L("Thank you for finding my daughter!", "Cảm ơn bạn đã tìm thấy con gái tôi!") },
  { id: "BUS", emoji: "🚌", title: "Đi xe buýt", intro: L("The bus stop is here. Many people are waiting.", "Trạm xe buýt đây rồi. Nhiều người đang chờ."), steps: [
    S("Stand in line.", "Xếp hàng", "line", "stop", "You are the third person.", "Bạn là người thứ ba."),
    S("Does this bus go to the airport?", "Hỏi xe này có tới sân bay không", "airport", "talk", "Yes, it does. Get on, please.", "Có. Mời bạn lên xe."),
    S("One ticket, please.", "Mua một vé", "ticket", "take", "Here is your ticket.", "Vé của bạn đây."),
    S("Please take my seat.", "Nhường ghế cho cụ già", "seat", "wave", "How kind! Thank you.", "Tử tế quá! Cảm ơn bạn.", ["You can take my seat."])],
    traps: [{ say: "Push the people.", why: "Không được chen lấn. Hãy xếp hàng." }, { say: "Does this bus go to the moon?", why: "Xe buýt chưa bay lên mặt trăng được!" }], end: L("Next stop, the airport!", "Trạm kế tiếp: sân bay!") },
  { id: "CAFE", emoji: "☕", title: "Gọi món ở quán vỉa hè", intro: L("Welcome! Are you ready to order?", "Mời vào! Bạn gọi món chưa?"), steps: [
    S("Can I see the menu?", "Xin xem thực đơn", "menu", "talk", "Here is the menu.", "Thực đơn đây."),
    S("I would like an iced coffee.", "Gọi một ly cà phê đá", "coffee", "talk", "One iced coffee. Sugar?", "Một cà phê đá. Có đường không?", ["I want an iced coffee.", "I'd like an iced coffee."]),
    S("No sugar, please.", "Nói không lấy đường", "sugar", "talk", "OK. Please wait a minute.", "Vâng. Bạn chờ một chút."),
    S("Can I have the bill?", "Xin tính tiền", "bill", "wave", "It is three dollars.", "Ba đô la ạ.")],
    traps: [{ say: "I would like a hot soup.", why: "Trời nóng, bạn đang thèm cà phê đá." }, { say: "Can I have the chair?", why: "Bạn cần tính tiền, không phải xin ghế." }], end: L("Thank you. Please come again!", "Cảm ơn. Lần sau lại ghé nhé!") },
];
export const streetById = (id: string): StreetScene | undefined => STREET.find((s) => s.id === id);

type Hit = { step: number } | { trap: number };
const made = new Map<string, { read: (text: string) => Match<Hit>; tiles: ReturnType<typeof tilesOf<{ say: string }>> }>();
function kit(s: StreetScene) {
  let k = made.get(s.id);
  if (!k) made.set(s.id, (k = { read: matcher<Hit>([...s.steps.flatMap((x, step) => [x.say, ...(x.also ?? [])].map((say) => [say, { step }] as const)), ...s.traps.map((x, trap) => [x.say, { trap }] as const)]), tiles: tilesOf([...s.steps, ...s.traps]) }));
  return k;
}
export type StreetReply = { kind: "OK"; mend: boolean } | { kind: "TRAP"; why: string } | { kind: "EARLY" | "PAST" | "HUH" | "EMPTY" };
/** Người chơi nói `text` ở bước thứ `at`. */
export function streetSay(s: StreetScene, at: number, text: string): StreetReply {
  const m = kit(s).read(text);
  if (m.kind !== "OK") return { kind: m.kind };
  // matcher bỏ "please" nên câu dạng "… , please" cũng khớp
  if ("trap" in m.hit) return { kind: "TRAP", why: s.traps[m.hit.trap]!.why };
  return m.hit.step === at ? { kind: "OK", mend: m.mend } : { kind: m.hit.step > at ? "EARLY" : "PAST" };
}
export const typingStreet = (s: StreetScene) => (text: string): Typing<{ say: string }> => typingLine(kit(s).tiles, text);
/** Tình huống kế tiếp: chưa gặp gần đây thì trước; `recent` xếp mới nhất trước. */
export const nextStreet = (recent: readonly string[]): StreetScene => STREET.find((s) => !recent.includes(s.id)) ?? [...STREET].sort((a, b) => recent.indexOf(b.id) - recent.indexOf(a.id))[0]!;
