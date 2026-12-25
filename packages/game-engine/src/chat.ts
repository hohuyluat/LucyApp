import { gameClock, npcById, npcSlot, weatherAt } from "./life";
import { editDistance, timeWords, typeAhead as typingLine, weatherWords, type Typing } from "./home";

/**
 * Hỏi chuyện cư dân theo ý mình: người chơi ghép từ (hoặc gõ) thành câu hỏi, cư dân trả lời theo hồ sơ riêng, giờ giấc và thời tiết trong game.
 * Tất cả là luật và câu viết sẵn, không có AI. Không có điểm hay Xu nên chạy hẳn ở máy người chơi.
 */
export interface Line { en: string; vi: string }
export interface Ask { id: string; x: string | null; /** câu chuẩn, có dấu câu */ say: string; vi: string }
interface Who {
  job: Line; place: Line; duty: Line; why: Line; from: Line; go: Line; free: Line; last: Line; tonight: Line; tip: Line;
  /** thích; còn lại là không thích lắm */ likes: string; can: string; have: string; fav: Record<string, string>;
}
const L = (en: string, vi: string): Line => ({ en, vi }), list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
/** Từ ghép vào câu → nghĩa. */
const LIKE: Record<string, string> = { coffee: "cà phê", tea: "trà", cake: "bánh ngọt", fish: "cá", soup: "xúp", fruit: "trái cây", music: "âm nhạc", football: "bóng đá", books: "sách", movies: "phim", animals: "động vật", rain: "mưa", shopping: "mua sắm", "your job": "công việc của mình" };
const FAV: Record<string, string> = { food: "món ăn", drink: "đồ uống", color: "màu", season: "mùa", animal: "con vật", sport: "môn thể thao", day: "ngày" };
const CAN: Record<string, string> = { cook: "nấu ăn", swim: "bơi", sing: "hát", dance: "nhảy", drive: "lái xe", "play the guitar": "chơi đàn ghita", "speak Vietnamese": "nói tiếng Việt" };
const ARE: Record<string, string> = { hungry: "đói", tired: "mệt", busy: "bận", happy: "vui" };
const HAVE: Record<string, string> = { "a pet": "thú cưng", "a car": "ô tô", "a brother": "anh em trai", "a sister": "chị em gái", "a bike": "xe đạp" };
const WANT: Record<string, string> = { "a cup of coffee": "một tách cà phê", "a cup of tea": "một tách trà", "a piece of cake": "một miếng bánh", "a glass of water": "một ly nước" };
const FAV_VI: Record<string, string> = { pizza: "pizza", noodles: "mì", rice: "cơm", salad: "xa lát", soup: "xúp", steak: "bít tết", tea: "trà", coffee: "cà phê", milk: "sữa", "orange juice": "nước cam", water: "nước lọc", blue: "xanh dương", green: "xanh lá", yellow: "vàng", red: "đỏ", purple: "tím", orange: "cam", white: "trắng", spring: "mùa xuân", summer: "mùa hè", autumn: "mùa thu", winter: "mùa đông", dogs: "chó", cats: "mèo", birds: "chim", rabbits: "thỏ", horses: "ngựa", tennis: "quần vợt", football: "bóng đá", swimming: "bơi lội", running: "chạy bộ", basketball: "bóng rổ", badminton: "cầu lông", Monday: "thứ Hai", Friday: "thứ Sáu", Saturday: "thứ Bảy", Sunday: "Chủ nhật" };
const fav = (food: string, drink: string, color: string, season: string, animal: string, sport: string, day: string) => ({ food, drink, color, season, animal, sport, day });

const WHO: Record<string, Who> = {
  MIA: { job: L("I'm a hotel receptionist.", "Mình là lễ tân khách sạn."), place: L("at the hotel", "ở khách sạn"), duty: L("I welcome guests and give them their room keys.", "Mình đón khách và đưa chìa khóa phòng cho họ."), why: L("I like meeting people from different countries.", "Mình thích gặp người từ nhiều nước."), from: L("I'm from a small town near the sea.", "Mình đến từ một thị trấn nhỏ gần biển."), go: L("I walk to work.", "Mình đi bộ đi làm."), free: L("I take photos and visit my friends.", "Mình chụp ảnh và đi thăm bạn bè."), last: L("I cleaned my room and baked a cake.", "Mình dọn phòng và nướng một cái bánh."), tonight: L("I'm going to watch a movie.", "Mình định xem một bộ phim."), tip: L("Talk to people every day. Don't be shy!", "Hãy nói chuyện với mọi người mỗi ngày. Đừng ngại!"), likes: "tea,cake,fruit,music,movies,animals,shopping,your job", can: "swim,sing,dance", have: "a pet,a sister", fav: fav("pizza", "tea", "purple", "spring", "rabbits", "swimming", "Saturday") },
  ZOE: { job: L("I'm a pilot.", "Mình là phi công."), place: L("at the airport", "ở sân bay"), duty: L("I fly planes to many cities.", "Mình lái máy bay tới nhiều thành phố."), why: L("The sky is beautiful, and every flight is different.", "Bầu trời rất đẹp, và chuyến bay nào cũng khác."), from: L("I'm from a big city in the north.", "Mình đến từ một thành phố lớn ở miền bắc."), go: L("I take the bus to the airport.", "Mình đi xe buýt tới sân bay."), free: L("I read travel books and go running.", "Mình đọc sách du lịch và chạy bộ."), last: L("I flew to Singapore and came back at night.", "Mình bay tới Singapore và về lúc đêm."), tonight: L("I'm going to pack my suitcase.", "Mình định xếp va li."), tip: L("Listen to announcements and repeat them.", "Hãy nghe các thông báo rồi nhắc lại."), likes: "coffee,fish,fruit,music,books,your job", can: "swim,drive,play the guitar", have: "a brother,a bike", fav: fav("noodles", "coffee", "blue", "summer", "birds", "running", "Friday") },
  LEO: { job: L("I'm a chef.", "Mình là đầu bếp."), place: L("at the restaurant", "ở nhà hàng"), duty: L("I cook meals and plan the menu.", "Mình nấu ăn và lên thực đơn."), why: L("I'm happy when people enjoy my food.", "Mình vui khi mọi người thích món mình nấu."), from: L("I'm from a village with many farms.", "Mình đến từ một ngôi làng có nhiều nông trại."), go: L("I ride my bike to work.", "Mình đạp xe đi làm."), free: L("I try new recipes at home.", "Mình thử công thức mới ở nhà."), last: L("I went to the market and bought fresh fish.", "Mình đi chợ và mua cá tươi."), tonight: L("I'm going to cook dinner for my family.", "Mình định nấu bữa tối cho gia đình."), tip: L("Learn words by topic, like food first.", "Hãy học từ theo chủ đề, ví dụ đồ ăn trước."), likes: "coffee,cake,fish,soup,fruit,football,your job", can: "cook,drive,sing", have: "a bike,a brother,a sister", fav: fav("steak", "orange juice", "yellow", "autumn", "cats", "football", "Sunday") },
  NORA: { job: L("I'm a shop assistant.", "Mình là nhân viên bán hàng."), place: L("at the shopping center", "ở trung tâm mua sắm"), duty: L("I help customers find the right size.", "Mình giúp khách tìm đúng cỡ."), why: L("I love clothes and bright colors.", "Mình mê quần áo và màu sắc tươi."), from: L("I'm from this town.", "Mình là người ở thị trấn này."), go: L("I go to work by train.", "Mình đi làm bằng tàu."), free: L("I draw clothes and listen to music.", "Mình vẽ mẫu áo quần và nghe nhạc."), last: L("I met my friends and we had lunch together.", "Mình gặp bạn và cùng ăn trưa."), tonight: L("I'm going to call my sister.", "Mình định gọi cho chị gái."), tip: L("Write three new sentences every day.", "Mỗi ngày hãy viết ba câu mới."), likes: "tea,cake,fruit,music,movies,animals,shopping,your job", can: "sing,dance,drive", have: "a sister,a car", fav: fav("salad", "milk", "red", "spring", "cats", "badminton", "Saturday") },
  PAM: { job: L("I'm a nurse.", "Mình là y tá."), place: L("at the hospital", "ở bệnh viện"), duty: L("I take care of patients and help the doctors.", "Mình chăm sóc bệnh nhân và giúp bác sĩ."), why: L("I want to help sick people feel better.", "Mình muốn giúp người bệnh khỏe hơn."), from: L("I'm from a town in the mountains.", "Mình đến từ một thị trấn trên núi."), go: L("I drive to the hospital.", "Mình lái xe tới bệnh viện."), free: L("I do yoga and grow flowers.", "Mình tập yoga và trồng hoa."), last: L("I worked in the morning and slept in the afternoon.", "Buổi sáng mình làm việc, buổi chiều mình ngủ."), tonight: L("I'm going to go to bed early.", "Mình định đi ngủ sớm."), tip: L("Sleep well. A rested brain remembers more.", "Hãy ngủ đủ. Đầu óc khỏe thì nhớ lâu hơn."), likes: "tea,fish,soup,fruit,books,animals,your job", can: "cook,swim,drive", have: "a car,a pet,a brother", fav: fav("soup", "water", "green", "winter", "dogs", "swimming", "Sunday") },
  FINN: { job: L("I'm a manager. I interview new workers.", "Mình là quản lý. Mình phỏng vấn nhân viên mới."), place: L("at the career center", "ở trung tâm việc làm"), duty: L("I read resumes and ask questions.", "Mình đọc hồ sơ và đặt câu hỏi."), why: L("I like helping people find a good job.", "Mình thích giúp mọi người tìm được việc tốt."), from: L("I'm from an island in the south.", "Mình đến từ một hòn đảo ở phía nam."), go: L("I take a taxi to work.", "Mình đi taxi đi làm."), free: L("I play tennis with my brother.", "Mình chơi quần vợt với em trai."), last: L("I read twenty resumes. It was a long day!", "Mình đọc hai mươi bộ hồ sơ. Một ngày thật dài!"), tonight: L("I'm going to have dinner with a friend.", "Mình định ăn tối với một người bạn."), tip: L("Practice your answers out loud.", "Hãy tập trả lời thành tiếng."), likes: "coffee,fish,soup,football,books,movies,your job", can: "swim,dance,drive", have: "a car,a brother", fav: fav("rice", "coffee", "orange", "summer", "horses", "tennis", "Friday") },
  MAX: { job: L("I'm an office worker.", "Mình là nhân viên văn phòng."), place: L("at the office", "ở văn phòng"), duty: L("I write reports and answer emails.", "Mình viết báo cáo và trả lời thư điện tử."), why: L("My team is friendly, and I learn a lot.", "Nhóm mình thân thiện, và mình học được nhiều."), from: L("I'm from the city next to this one.", "Mình đến từ thành phố bên cạnh."), go: L("I take the train to the office.", "Mình đi tàu tới văn phòng."), free: L("I play basketball and the guitar.", "Mình chơi bóng rổ và đàn ghita."), last: L("I had three meetings and finished a report.", "Mình họp ba cuộc và làm xong một báo cáo."), tonight: L("I'm going to play the guitar.", "Mình định chơi đàn ghita."), tip: L("Read short emails in English every morning.", "Mỗi sáng hãy đọc vài thư ngắn bằng tiếng Anh."), likes: "coffee,cake,music,football,movies,animals", can: "drive,play the guitar,sing", have: "a pet,a sister", fav: fav("noodles", "coffee", "blue", "autumn", "dogs", "basketball", "Friday") },
  BEN: { job: L("I work in a warehouse.", "Mình làm ở kho hàng."), place: L("at the warehouse", "ở kho hàng"), duty: L("I check boxes and load the trucks.", "Mình kiểm hàng và xếp hàng lên xe tải."), why: L("The work is active, and my coworkers are fun.", "Việc này được vận động, và đồng nghiệp rất vui."), from: L("I'm from a town by the river.", "Mình đến từ một thị trấn bên sông."), go: L("I drive my truck to work.", "Mình lái xe tải đi làm."), free: L("I go fishing and fix old bikes.", "Mình đi câu và sửa xe đạp cũ."), last: L("I moved fifty boxes. My arms are strong!", "Mình chuyển năm mươi thùng hàng. Tay mình khỏe lắm!"), tonight: L("I'm going to watch a football game.", "Mình định xem một trận bóng đá."), tip: L("Learn a little every day. Small steps are OK.", "Mỗi ngày học một ít. Bước nhỏ cũng tốt."), likes: "coffee,cake,fish,soup,football,animals,rain,your job", can: "cook,swim,drive", have: "a car,a bike,a pet", fav: fav("steak", "milk", "green", "winter", "dogs", "football", "Sunday") },
  KIKI: { job: L("I'm an English teacher.", "Mình là giáo viên tiếng Anh."), place: L("at the TOEIC center", "ở trung tâm TOEIC"), duty: L("I teach listening and reading for the TOEIC test.", "Mình dạy nghe và đọc cho kỳ thi TOEIC."), why: L("I'm happy when my students understand a new word.", "Mình vui khi học viên hiểu một từ mới."), from: L("I'm from a university town.", "Mình đến từ một thành phố đại học."), go: L("I walk to school with my students.", "Mình đi bộ tới lớp cùng học viên."), free: L("I read books and drink tea.", "Mình đọc sách và uống trà."), last: L("I checked tests and wrote new lessons.", "Mình chấm bài và soạn bài mới."), tonight: L("I'm going to read a new book.", "Mình định đọc một cuốn sách mới."), tip: L("Review old words first, then learn new ones.", "Hãy ôn từ cũ trước rồi mới học từ mới."), likes: "tea,cake,fruit,music,books,movies,rain,your job", can: "sing,play the guitar,speak Vietnamese", have: "a pet,a bike", fav: fav("salad", "tea", "purple", "autumn", "cats", "badminton", "Monday") },
  MOM: { job: L("I take care of our home.", "Mẹ chăm sóc nhà mình."), place: L("at home", "ở nhà"), duty: L("I cook, clean, and water the plants.", "Mẹ nấu ăn, dọn dẹp và tưới cây."), why: L("I love my family very much.", "Mẹ yêu gia đình mình lắm."), from: L("I'm from a quiet village.", "Mẹ đến từ một ngôi làng yên bình."), go: L("I work at home, so I don't travel.", "Mẹ làm việc ở nhà nên không phải đi lại."), free: L("I work in the garden and listen to music.", "Mẹ làm vườn và nghe nhạc."), last: L("I made soup and cleaned the kitchen.", "Mẹ nấu xúp và dọn bếp."), tonight: L("I'm going to make your favorite soup.", "Mẹ định nấu món xúp con thích."), tip: L("Study a little, rest a little, and eat well.", "Học một chút, nghỉ một chút, và ăn uống đầy đủ nhé."), likes: "tea,cake,fish,soup,fruit,music,books,animals,your job", can: "cook,sing,drive,speak Vietnamese", have: "a car,a sister", fav: fav("rice", "tea", "red", "spring", "birds", "swimming", "Sunday") },
};

interface Ctx { me: Who; id: string; name: string; now: number }
interface Rule { id: string; say: string; vi: string; x?: Record<string, string>; also?: string[]; reply: (c: Ctx, x: string, vx: string) => Line }
const has = (s: string, x: string) => list(s).includes(x), up = (s: string) => s[0]!.toUpperCase() + s.slice(1), body = (s: string) => s.replace(/^It's /, "").replace(/\.$/, "");
/** Mốc trong lịch của cư dân đổi ra giờ của game. */
const clockOf = (c: Ctx, h: number) => (h - npcById(c.id)!.shift + 24) % 24;
const at = (h: number): Line => L(`${body(timeWords(h))} in the ${h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"}`, `${h % 12 || 12} giờ ${h < 12 ? "sáng" : h < 18 ? "chiều" : "tối"}`);
const timed = (en: string, vi: string, hour: number) => (c: Ctx): Line => { const w = at(clockOf(c, hour)); return L(`${en} at ${w.en}.`, `${vi} lúc ${w.vi}.`); };
const NOW: Record<string, Line> = { PLAZA: L("I'm taking a walk in the square.", "Mình đang đi dạo ở quảng trường."), "@HOUSE": L("I'm resting at home.", "Mình đang nghỉ ở nhà."), "@ARCADE": L("I'm playing games at the arcade.", "Mình đang chơi ở khu trò chơi."), RESTAURANT: L("I'm having lunch.", "Mình đang ăn trưa.") };
const NIGHT = (now: number) => gameClock(now).part === "NIGHT";
const mood = (c: Ctx, x: string) => { const h = (gameClock(c.now).hour + npcById(c.id)!.shift) % 24; return x === "happy" || (x === "hungry" ? (h >= 11 && h < 13) || (h >= 17 && h < 19) : x === "tired" ? h >= 21 || h < 6 : npcSlot(npcById(c.id)!, c.now).place === npcById(c.id)!.work && c.id !== "MOM"); };

const RULES: Rule[] = [
  { id: "HOW", say: "How are you?", vi: "Bạn khỏe không?", also: ["how are you doing", "how are you today", "how is it going"], reply: (c) => (mood(c, "tired") ? L("I'm a little tired, but I'm OK. And you?", "Mình hơi mệt nhưng vẫn ổn. Còn bạn?") : L("I'm great, thanks! And you?", "Mình rất khỏe, cảm ơn! Còn bạn?")) },
  { id: "FINE", say: "I am fine, thank you.", vi: "Mình khỏe, cảm ơn.", also: ["i am fine", "i am good", "i am ok", "i am great"], reply: () => L("I'm glad to hear that!", "Mình vui khi nghe vậy!") },
  { id: "MEET", say: "Nice to meet you.", vi: "Rất vui được gặp bạn.", also: ["glad to meet you", "pleased to meet you"], reply: () => L("Nice to meet you, too!", "Mình cũng rất vui được gặp bạn!") },
  { id: "NAME", say: "What is your name?", vi: "Bạn tên gì?", also: ["who are you"], reply: (c) => (c.id === "MOM" ? L("You can call me Mom!", "Cứ gọi mẹ là Mẹ!") : L(`My name is ${c.name}.`, `Mình tên là ${c.name}.`)) },
  { id: "FROM", say: "Where are you from?", vi: "Bạn đến từ đâu?", also: ["where do you come from"], reply: (c) => c.me.from },
  { id: "LIVE", say: "Where do you live?", vi: "Bạn sống ở đâu?", reply: () => L("I live in this town, near the square.", "Mình sống ở thị trấn này, gần quảng trường.") },
  { id: "JOB", say: "What do you do?", vi: "Bạn làm nghề gì?", also: ["what is your job"], reply: (c) => c.me.job },
  { id: "PLACE", say: "Where do you work?", vi: "Bạn làm việc ở đâu?", reply: (c) => L(`I work ${c.me.place.en}.`, `Mình làm việc ${c.me.place.vi}.`) },
  { id: "DUTY", say: "What do you do at work?", vi: "Ở chỗ làm bạn làm những gì?", reply: (c) => c.me.duty },
  { id: "WHY", say: "Why do you like your job?", vi: "Vì sao bạn thích công việc của mình?", reply: (c) => c.me.why },
  { id: "TRAVEL", say: "How do you go to work?", vi: "Bạn đi làm bằng gì?", also: ["how do you get to work"], reply: (c) => c.me.go },
  { id: "START", say: "When do you start work?", vi: "Mấy giờ bạn bắt đầu làm?", also: ["what time do you start work"], reply: timed("I start work", "Mình bắt đầu làm", 9) },
  { id: "FINISH", say: "When do you finish work?", vi: "Mấy giờ bạn tan làm?", also: ["what time do you finish work"], reply: timed("I finish work", "Mình tan làm", 18) },
  { id: "LUNCH", say: "When do you have lunch?", vi: "Mấy giờ bạn ăn trưa?", also: ["what time do you have lunch"], reply: timed("I have lunch", "Mình ăn trưa", 12) },
  { id: "GETUP", say: "When do you get up?", vi: "Mấy giờ bạn dậy?", also: ["what time do you get up"], reply: timed("I get up", "Mình dậy", 6) },
  { id: "DOING", say: "What are you doing now?", vi: "Bây giờ bạn đang làm gì?", also: ["what are you doing"], reply: (c) => { const p = npcSlot(npcById(c.id)!, c.now).place; return c.id !== "LEO" || p !== "RESTAURANT" ? NOW[p] ?? L("I'm working, but I can talk.", "Mình đang làm việc, nhưng nói chuyện được.") : L("I'm cooking in the kitchen.", "Mình đang nấu ăn trong bếp."); } },
  { id: "FREE", say: "What do you do in your free time?", vi: "Lúc rảnh bạn làm gì?", also: ["what are your hobbies"], reply: (c) => c.me.free },
  { id: "LAST", say: "What did you do yesterday?", vi: "Hôm qua bạn làm gì?", reply: (c) => c.me.last },
  { id: "TONIGHT", say: "What are you going to do tonight?", vi: "Tối nay bạn định làm gì?", also: ["what are you doing tonight"], reply: (c) => c.me.tonight },
  { id: "TIP", say: "How can I learn English well?", vi: "Làm sao để học tốt tiếng Anh?", also: ["how can i learn english"], reply: (c) => c.me.tip },
  { id: "TIME", say: "What time is it?", vi: "Mấy giờ rồi?", reply: (c) => { const h = Math.floor(gameClock(c.now).hour * 6) / 6, m = Math.round((h % 1) * 60); return L(timeWords(h + 0.01), `Bây giờ là ${Math.floor(h)} giờ${m ? ` ${m} phút` : ""}.`); } },
  { id: "WEATHER", say: "How is the weather?", vi: "Thời tiết thế nào?", also: ["what is the weather like"], reply: (c) => { const w = weatherAt(c.now), night = w === "SUNNY" && NIGHT(c.now); return L(weatherWords(w, gameClock(c.now).hour), night ? "Đêm nay trời quang." : { SUNNY: "Trời nắng.", CLOUDY: "Trời nhiều mây.", RAINY: "Trời đang mưa.", WINDY: "Trời có gió." }[w]); } },
  { id: "LIKE", say: "Do you like {x}?", vi: "Bạn có thích {x} không?", x: LIKE, reply: (c, x, v) => { const en = x === "your job" ? "my job" : x; return has(c.me.likes, x) ? L(`Yes, I do. I really like ${en}.`, `Có. Mình rất thích ${v}.`) : L(`Not really. I don't like ${en} very much.`, `Không hẳn. Mình không thích ${v} lắm.`); } },
  { id: "FAV", say: "What is your favorite {x}?", vi: "Bạn thích {x} nào nhất?", x: FAV, reply: (c, x, v) => { const f = c.me.fav[x]!; return L(`My favorite ${x} is ${f}.`, `Mình thích nhất ${v} ${FAV_VI[f]}.`.replace(/(màu|mùa|ngày) (mùa |)/, (m, a: string) => (m === "mùa mùa " ? "mùa " : `${a} `))); } },
  { id: "CAN", say: "Can you {x}?", vi: "Bạn biết {x} không?", x: CAN, reply: (c, x, v) => (has(c.me.can, x) ? L(`Yes, I can ${x}.`, `Có, mình biết ${v}.`) : L(`No, I can't ${x}, but I want to learn.`, `Không, mình không biết ${v}, nhưng mình muốn học.`)) },
  { id: "HAVE", say: "Do you have {x}?", vi: "Bạn có {x} không?", x: HAVE, reply: (c, x, v) => (has(c.me.have, x) ? L(`Yes, I have ${x}.`, `Có, mình có ${v}.`) : L(`No, I don't have ${x}.`, `Không, mình không có ${v}.`)) },
  { id: "ARE", say: "Are you {x}?", vi: "Bạn có {x} không?", x: ARE, reply: (c, x, v) => (mood(c, x) ? L(`Yes, I'm ${x}${x === "happy" ? " to talk with you" : " now"}.`, x === "happy" ? "Có, mình vui vì được nói chuyện với bạn." : `Có, giờ mình đang ${v}.`) : L(`No, I'm not ${x}.`, `Không, mình không ${v}.`)) },
  { id: "WANT", say: "Would you like {x}?", vi: "Bạn dùng {x} nhé?", x: WANT, reply: (c, x, v) => (x.includes("water") || has(c.me.likes, x.split(" ").pop()!) ? L("Yes, please. That's very kind of you.", "Vâng, cho mình xin. Bạn tốt quá.") : L("No, thank you. Maybe later.", `Không, cảm ơn. Để lúc khác mình dùng ${v}.`)) },
  { id: "THANKS", say: "Thank you very much.", vi: "Cảm ơn bạn nhiều.", also: ["thank you", "thanks", "thanks a lot"], reply: () => L("You're welcome!", "Không có gì!") },
  { id: "BYE", say: "See you later.", vi: "Hẹn gặp lại.", also: ["goodbye", "bye", "see you", "bye bye"], reply: () => L("Goodbye! Have a nice day.", "Tạm biệt! Chúc bạn một ngày vui.") },
];
const key = (id: string, x: string | null) => (x ? `${id}:${x}` : id), ruleOf = new Map(RULES.map((r) => [r.id, r]));
/** Mọi câu hỏi được. */
export const ASKS: readonly Ask[] = RULES.flatMap((r) => (r.x ? Object.entries(r.x) : [[null, ""] as const]).map(([x, v]) => ({ id: r.id, x, say: r.say.replace("{x}", x ?? ""), vi: r.vi.replace("{x}", r.id === "LIKE" && x === "your job" ? "công việc của bạn" : v) })));
export const askKey = (a: Ask): string => key(a.id, a.x);

/** Cư dân trả lời. */
export function answerAsk(npc: string, a: Ask, now: number): Line {
  const r = ruleOf.get(a.id)!, me = WHO[npc] ?? WHO.MAX!, id = WHO[npc] ? npc : "MAX", l = r.reply({ me, id, name: npcById(id)!.name, now }, a.x ?? "", a.x ? r.x![a.x]! : "");
  // mẹ xưng "mẹ", gọi "con"
  return id === "MOM" ? L(l.en, up(l.vi.replace(/\bmình\b(?! làm nghề)/gi, "mẹ").replace(/nhà mẹ|gia đình mẹ/g, (s) => s.replace("mẹ", "mình")).replace(/\bbạn\b/gi, "con"))) : l;
}

const SHORT: [RegExp, string][] = [[/\bwhat's\b/g, "what is"], [/\bhow's\b/g, "how is"], [/\bwhere's\b/g, "where is"], [/\bi'm\b/g, "i am"], [/\bfavourite\b/g, "favorite"], [/\bcolour\b/g, "color"], [/\bwanna\b/g, "want to"]];
const tidy = (s: string) => { let t = s.normalize("NFKC").toLowerCase().replace(/[’‘`´]/g, "'"); for (const [a, b] of SHORT) t = t.replace(a, b); return t.replace(/[^a-z' ]+/g, " ").replace(/\s+/g, " ").trim(); };
const SMALL = new Set(list("a,an,the,do,does,did,are,is,am,to,of,at,in,on,for,you,your,i,it,please,very"));
export type Match<T> = { kind: "OK"; hit: T; /** câu gõ lệch câu chuẩn: nên xem lại câu đúng */ mend: boolean } | { kind: "HUH"; near: T[] } | { kind: "EMPTY" };
/** Hiểu câu người chơi viết trong một danh sách câu cho trước: đúng câu; sai chính tả nhẹ; hoặc thiếu/nhầm từ nhỏ (do, are, a…). Không chắc thì gợi ý câu gần nhất, không đoán bừa. */
export function matcher<T>(lines: readonly (readonly [say: string, hit: T])[]): (text: string, name?: string) => Match<T> {
  const exact = new Map<string, T>();
  for (const [say, hit] of lines) { const k = tidy(say); if (!exact.has(k)) exact.set(k, hit); }
  const vocab = [...new Set([...exact.keys()].flatMap((k) => k.split(" ")))], known = new Set(vocab), phrases = [...exact].map(([k, a]) => ({ a, big: k.split(" ").filter((w) => !SMALL.has(w)) }));
  return (text, name = "") => {
    const all = tidy(text), whole = exact.get(all); if (whole !== undefined) return { kind: "OK", hit: whole, mend: false };
    const s = all.replace(/^(?:hey|hi|hello|excuse me|so|and|ok)\b ?/, "").replace(new RegExp(`\\b(?:${name.toLowerCase() || "-"}|please)\\b`, "g"), " ").replace(/\s+/g, " ").trim();
    if (!s) return { kind: "EMPTY" };
    const hit = exact.get(s); if (hit !== undefined) return { kind: "OK", hit, mend: false };
    const words = s.split(" ").map((w) => { if (known.has(w) || w.length < 4) return w; const max = w.length >= 7 ? 2 : 1, near = vocab.map((v) => ({ v, d: v.length < 3 ? 9 : editDistance(w, v, max) })).filter((x) => x.d <= max).sort((p, q) => p.d - q.d); return near[0] && near[0].d !== near[1]?.d ? near[0].v : w; });
    const fixed = exact.get(words.join(" ")); if (fixed !== undefined) return { kind: "OK", hit: fixed, mend: true };
    const big = words.filter((w) => !SMALL.has(w)), same = new Set(phrases.filter((p) => big.length > 0 && p.big.join(" ") === big.join(" ")).map((p) => p.a));
    if (same.size === 1) return { kind: "OK", hit: [...same][0]!, mend: true };
    const score = phrases.map((p) => ({ a: p.a, n: p.big.filter((w) => big.includes(w)).length / Math.max(p.big.length, big.length, 1) })).filter((x) => x.n > 0).sort((p, q) => q.n - p.n);
    return { kind: "HUH", near: [...new Set(score.map((x) => x.a))].slice(0, 3) };
  };
}
/** Hiểu câu người chơi hỏi cư dân. */
export const parseAsk = matcher<Ask>([...ASKS.map((a) => [a.say, a] as const), ...RULES.flatMap((r) => (r.also ?? []).map((s) => [s, ASKS.find((a) => a.id === r.id)!] as const))]);

/** Câu → thẻ từ. */
export const tilesOf = <T extends { say: string }>(all: readonly T[]) => all.map((c) => ({ c, words: c.say.replace(/[.?!]$/, "").split(" ") }));
const TILES = tilesOf(ASKS);
/** Thẻ từ có thể đứng tiếp để ghép câu hỏi. */
export const typingAsk = (text: string): Typing<Ask> => typingLine(TILES, text);
/** Vài câu nên hỏi: chưa hỏi thì đưa trước, xoay vòng theo `turn`. */
export function suggestAsks(asked: ReadonlySet<string>, turn = 0, n = 4): Ask[] {
  const order = ["HOW", "JOB", "FROM", "LIKE", "FREE", "PLACE", "CAN", "DUTY", "FAV", "TONIGHT", "START", "HAVE", "WHY", "LAST", "WANT", "TRAVEL", "DOING", "TIP", "ARE", "LIVE", "WEATHER", "LUNCH", "FINISH", "GETUP", "TIME"];
  const pick = order.flatMap((id) => { const all = ASKS.filter((a) => a.id === id && !asked.has(askKey(a))); return all.length ? [all[turn % all.length]!] : []; });
  return pick.slice(0, n);
}
export { typingLine };
