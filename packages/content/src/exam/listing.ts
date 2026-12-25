import type { ExamItem } from "@lucy/schemas";
import { SGD_SOURCE, type SgdDialogue } from "./dialog";
import { placeOptions, shuffleBy } from "./text";

/**
 * Part 7 dạng bảng biểu (lịch tàu xe, khách sạn, nhà thuê, sự kiện…): số liệu là kết quả tra cứu trong bộ hội thoại,
 * đáp án được TÍNH từ bảng. Câu hỏi chỉ được ra khi bảng cho đúng một đáp án.
 */
type Row = Readonly<Record<string, string>>;
type Kindy = "BUS" | "TRAIN" | "FLIGHT" | "HOTEL" | "HOME" | "EVENT" | "FOOD" | "CAR" | "SIGHT";
/** Dịch vụ trong bộ dữ liệu → loại bảng, và tên ô của dịch vụ đó → tên ô chung. */
const SERVICES: Record<string, { kind: Kindy; slots: Record<string, string>; only?: Row }> = {
  Buses_1: { kind: "BUS", slots: { from: "from_location", to: "to_location", date: "leaving_date", time: "leaving_time", price: "fare", stops: "transfers", people: "travelers" } },
  Buses_2: { kind: "BUS", slots: { from: "origin", to: "destination", date: "departure_date", time: "departure_time", price: "price", station: "destination_station_name", people: "group_size" }, only: { fare_type: "Economy" } },
  Buses_3: { kind: "BUS", slots: { from: "from_city", to: "to_city", date: "departure_date", time: "departure_time", price: "price", station: "to_station", people: "num_passengers" } },
  Trains_1: { kind: "TRAIN", slots: { from: "from", to: "to", date: "date_of_journey", time: "journey_start_time", price: "total", station: "to_station", people: "number_of_adults" } },
  Flights_1: { kind: "FLIGHT", slots: { from: "origin_city", to: "destination_city", date: "departure_date", time: "outbound_departure_time", arrive: "outbound_arrival_time", price: "price", stops: "number_stops", airline: "airlines", people: "passengers" } },
  Flights_2: { kind: "FLIGHT", slots: { from: "origin", to: "destination", date: "departure_date", time: "outbound_departure_time", arrive: "outbound_arrival_time", price: "fare", stops: "number_stops", airline: "airlines", people: "passengers" } },
  Flights_3: { kind: "FLIGHT", slots: { from: "origin_city", to: "destination_city", date: "departure_date", time: "outbound_departure_time", arrive: "outbound_arrival_time", price: "price", stops: "number_stops", airline: "airlines", people: "passengers" } },
  Hotels_1: { kind: "HOTEL", slots: { city: "destination", name: "hotel_name", address: "street_address", price: "price_per_night", wifi: "has_wifi" } },
  Hotels_3: { kind: "HOTEL", slots: { city: "location", name: "hotel_name", address: "street_address", price: "price", pets: "pets_welcome" } },
  Hotels_4: { kind: "HOTEL", slots: { city: "location", name: "place_name", address: "street_address", price: "price_per_night", smoking: "smoking_allowed" } },
  Homes_1: { kind: "HOME", slots: { city: "area", name: "property_name", beds: "number_of_beds", price: "rent", pets: "pets_allowed", furnished: "furnished" } },
  Homes_2: { kind: "HOME", slots: { city: "area", name: "property_name", beds: "number_of_beds", price: "price", garage: "has_garage", laundry: "in_unit_laundry" }, only: { intent: "rent" } },
  Events_3: { kind: "EVENT", slots: { city: "city", date: "date", name: "event_name", venue: "venue", time: "time", price: "price_per_ticket" } },
  Restaurants_1: { kind: "FOOD", slots: { city: "city", name: "restaurant_name", address: "street_address", range: "price_range", music: "has_live_music", alcohol: "serves_alcohol" } },
  Restaurants_2: { kind: "FOOD", slots: { city: "location", name: "restaurant_name", address: "address", range: "price_range", outdoor: "has_seating_outdoors", veggie: "has_vegetarian_options" } },
  RentalCars_3: { kind: "CAR", slots: { city: "city", name: "car_name", type: "car_type", place: "pickup_location", price: "price_per_day" } },
  Travel_1: { kind: "SIGHT", slots: { city: "location", name: "attraction_name", type: "category", free: "free_entry", kids: "good_for_kids" } },
};

const num = (v: string | undefined) => Number(v);
const usd = (n: number) => `$${(n % 1 ? n.toFixed(2) : String(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
const clock = (v: string) => { const [h, m] = v.split(":").map(Number); return `${h! % 12 || 12}:${String(m).padStart(2, "0")} ${h! < 12 ? "A.M." : "P.M."}`; };
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const yes = (v: string | undefined) => v === "True";
const show = (slot: string, v: string) => (slot === "price" ? usd(num(v)) : slot === "time" || slot === "arrive" ? clock(v) : v === "True" ? "Yes" : v === "False" ? "No" : v[0]!.toUpperCase() + v.slice(1));

/** Cột có/không: các cách hỏi và cách nêu nhu cầu trong câu hai điều kiện. */
interface Flag { slot: string; which: string; not: string; many: string; need: string; vi: [string, string, string, string]; on?: (r: Row) => boolean; off?: string }
const flag = (slot: string, noun: string, nouns: string, viNoun: string, does: string, doesNot: string, manyDo: string, need: string, vi: string, viNeed: string): Flag => ({
  slot, which: `Which ${noun} ${does}?`, not: `Which ${noun} ${doesNot}?`, many: `How many of the ${nouns} ${manyDo}?`, need,
  vi: [`${viNoun} nào ${vi}?`, `${viNoun} nào KHÔNG ${vi}?`, `Có bao nhiêu ${viNoun.toLowerCase()} ${vi}?`, viNeed],
});
interface Kind {
  title: (r: Row) => string; heads: Record<string, string>; noun: string; nouns: string; vi: string; who: string; whoVi: string;
  /** cách gọi một dòng: tên riêng, hoặc giờ khởi hành ("7:20 A.M. bus") */
  timed?: boolean; flags: Flag[]; one?: [string, string]; low?: [string, string, string, string]; many?: { n: number[]; q: (x: string, n: number) => [string, string]; unit: string }; per?: string; step?: number;
}
const ride = (noun: string, nouns: string, vi: string, Title: string): Kind => ({
  title: (r) => `${Title} from ${r.from!} to ${r.to!} – ${day(r.date!)}`, noun, nouns, vi, who: "A passenger", whoVi: "Một hành khách", timed: true, step: 10,
  heads: { time: "Departure", arrive: "Arrival", airline: "Airline", station: "Arrives at", stops: noun === "flight" ? "Stops" : "Transfers", price: "Fare" },
  flags: [{ ...flag("stops", noun, nouns, vi, noun === "flight" ? "is nonstop" : "requires no transfer", noun === "flight" ? "is NOT nonstop" : "requires a transfer", noun === "flight" ? "are nonstop" : "require no transfer", noun === "flight" ? "wants a nonstop flight" : "does not want to change buses", noun === "flight" ? "bay thẳng" : "đi thẳng, không phải đổi xe", noun === "flight" ? "muốn bay thẳng" : "không muốn đổi xe"), on: (r) => r.stops === "0" }],
  one: ["How much is a ticket for {x}?", "Vé của {x} giá bao nhiêu?"], low: [`Which ${noun} has the lowest fare?`, `${vi} nào rẻ nhất?`, `Which ${noun} has the highest fare?`, `${vi} nào đắt nhất?`],
  many: { n: [2, 3], q: (x, n) => [`How much would ${n === 2 ? "two" : "three"} tickets for ${x} cost in total?`, `${n} vé của ${x} hết tổng cộng bao nhiêu?`], unit: "vé" },
});
const KINDS: Record<Kindy, Kind> = {
  BUS: ride("bus", "buses", "Chuyến xe", "Buses"), TRAIN: ride("train", "trains", "Chuyến tàu", "Trains"), FLIGHT: ride("flight", "flights", "Chuyến bay", "Flights"),
  HOTEL: {
    title: (r) => `Hotels in ${r.city!}`, noun: "hotel", nouns: "hotels", vi: "Khách sạn", who: "A guest", whoVi: "Một khách", per: " a night", step: 10,
    heads: { name: "Hotel", address: "Address", price: "Price per night", wifi: "Wi-Fi", pets: "Pets allowed", smoking: "Smoking allowed" },
    flags: [flag("wifi", "hotel", "hotels", "Khách sạn", "has Wi-Fi", "does NOT have Wi-Fi", "have Wi-Fi", "needs Wi-Fi", "có Wi-Fi", "cần Wi-Fi"), flag("pets", "hotel", "hotels", "Khách sạn", "allows pets", "does NOT allow pets", "allow pets", "is traveling with a dog", "cho mang thú cưng", "đi cùng một con chó"), flag("smoking", "hotel", "hotels", "Khách sạn", "allows smoking", "does NOT allow smoking", "allow smoking", "wants a hotel that allows smoking", "cho hút thuốc", "muốn khách sạn cho hút thuốc")],
    one: ["How much does one night at {x} cost?", "Một đêm ở {x} giá bao nhiêu?"], low: ["Which hotel is the least expensive?", "Khách sạn nào rẻ nhất?", "Which hotel is the most expensive?", "Khách sạn nào đắt nhất?"],
    many: { n: [2, 3, 4], q: (x, n) => [`How much would a guest pay for ${["", "", "two", "three", "four"][n]!} nights at ${x}?`, `Ở ${x} ${n} đêm hết bao nhiêu?`], unit: "đêm" },
  },
  HOME: {
    title: (r) => `Apartments for rent in ${r.city!}`, noun: "property", nouns: "properties", vi: "Chỗ thuê", who: "A tenant", whoVi: "Một người thuê", per: " a month", step: 100,
    heads: { name: "Property", beds: "Bedrooms", price: "Monthly rent", pets: "Pets allowed", furnished: "Furnished", garage: "Garage", laundry: "In-unit laundry" },
    flags: [flag("pets", "property", "properties", "Chỗ thuê", "allows pets", "does NOT allow pets", "allow pets", "has a cat", "cho nuôi thú cưng", "có nuôi mèo"), flag("furnished", "property", "properties", "Chỗ thuê", "is furnished", "is NOT furnished", "are furnished", "wants a furnished place", "có sẵn đồ đạc", "muốn chỗ có sẵn đồ đạc"), flag("garage", "property", "properties", "Chỗ thuê", "has a garage", "does NOT have a garage", "have a garage", "needs a garage", "có chỗ để xe", "cần chỗ để xe"), flag("laundry", "property", "properties", "Chỗ thuê", "has in-unit laundry", "does NOT have in-unit laundry", "have in-unit laundry", "wants in-unit laundry", "có máy giặt riêng", "muốn có máy giặt riêng")],
    one: ["What is the monthly rent at {x}?", "Tiền thuê mỗi tháng ở {x} là bao nhiêu?"], low: ["Which property has the lowest rent?", "Chỗ nào có tiền thuê thấp nhất?", "Which property has the highest rent?", "Chỗ nào có tiền thuê cao nhất?"],
    many: { n: [2, 3], q: (x, n) => [`How much would a tenant pay for ${n === 2 ? "two" : "three"} months at ${x}?`, `Thuê ${x} ${n} tháng hết bao nhiêu?`], unit: "tháng" },
  },
  EVENT: {
    title: (r) => `Events in ${r.city!} – ${day(r.date!)}`, noun: "event", nouns: "events", vi: "Sự kiện", who: "A visitor", whoVi: "Một du khách", step: 10, flags: [],
    heads: { name: "Event", venue: "Venue", time: "Starts at", price: "Ticket price" },
    one: ["How much is one ticket for {x}?", "Một vé xem {x} giá bao nhiêu?"], low: ["Which event has the cheapest tickets?", "Sự kiện nào có vé rẻ nhất?", "Which event has the most expensive tickets?", "Sự kiện nào có vé đắt nhất?"],
    many: { n: [2, 3, 4], q: (x, n) => [`How much would ${["", "", "two", "three", "four"][n]!} tickets for ${x} cost in total?`, `${n} vé xem ${x} hết tổng cộng bao nhiêu?`], unit: "vé" },
  },
  FOOD: {
    title: (r) => `Restaurants in ${r.city!}`, noun: "restaurant", nouns: "restaurants", vi: "Nhà hàng", who: "A customer", whoVi: "Một khách",
    heads: { name: "Restaurant", address: "Address", range: "Prices", music: "Live music", alcohol: "Serves alcohol", outdoor: "Outdoor seating", veggie: "Vegetarian options" },
    flags: [flag("music", "restaurant", "restaurants", "Nhà hàng", "has live music", "does NOT have live music", "have live music", "wants to hear live music", "có nhạc sống", "muốn nghe nhạc sống"), flag("alcohol", "restaurant", "restaurants", "Nhà hàng", "serves alcohol", "does NOT serve alcohol", "serve alcohol", "would like some wine", "có phục vụ rượu bia", "muốn uống rượu vang"), flag("outdoor", "restaurant", "restaurants", "Nhà hàng", "has outdoor seating", "does NOT have outdoor seating", "have outdoor seating", "wants to sit outside", "có chỗ ngồi ngoài trời", "muốn ngồi ngoài trời"), flag("veggie", "restaurant", "restaurants", "Nhà hàng", "has vegetarian options", "does NOT have vegetarian options", "have vegetarian options", "does not eat meat", "có món chay", "không ăn thịt")],
  },
  CAR: {
    title: (r) => `Rental cars in ${r.city!}`, noun: "car", nouns: "cars", vi: "Xe", who: "A driver", whoVi: "Một người thuê xe", per: " a day", step: 5, flags: [],
    heads: { name: "Car", type: "Type", place: "Pickup location", price: "Price per day" },
    one: ["How much does it cost to rent {x} for one day?", "Thuê {x} một ngày giá bao nhiêu?"], low: ["Which car is the least expensive to rent?", "Thuê xe nào rẻ nhất?", "Which car is the most expensive to rent?", "Thuê xe nào đắt nhất?"],
    many: { n: [3, 4, 5], q: (x, n) => [`How much would it cost to rent ${x} for ${["", "", "", "three", "four", "five"][n]!} days?`, `Thuê ${x} ${n} ngày hết bao nhiêu?`], unit: "ngày" },
  },
  SIGHT: {
    title: (r) => `Places to visit in ${r.city!}`, noun: "place", nouns: "places", vi: "Địa điểm", who: "A visitor", whoVi: "Một du khách",
    heads: { name: "Place", type: "Category", free: "Free entry", kids: "Good for children" },
    flags: [flag("free", "place", "places", "Địa điểm", "has free entry", "does NOT have free entry", "have free entry", "does not want to buy a ticket", "vào cửa miễn phí", "không muốn mua vé"), flag("kids", "place", "places", "Địa điểm", "is good for children", "is NOT good for children", "are good for children", "is traveling with young children", "hợp với trẻ em", "đi cùng trẻ nhỏ")],
  },
};
/** Nhãn cột → cách gọi trong câu "thông tin nào KHÔNG có"; và những thứ chắc chắn không có trong bảng. */
const INFO: Record<string, string> = { time: "Departure times", arrive: "Arrival times", airline: "Names of airlines", station: "Names of stations", stops: "The number of stops", price: "Prices", name: "Names", address: "Addresses", wifi: "Internet access", pets: "Rules about pets", smoking: "Rules about smoking", beds: "The number of bedrooms", furnished: "Whether furniture is included", garage: "Parking space", laundry: "Laundry facilities", venue: "Locations", range: "Price levels", music: "Live music", alcohol: "Whether alcohol is served", outdoor: "Outdoor seating", veggie: "Vegetarian dishes", type: "Categories", place: "Pickup locations", free: "Whether entry is free", kids: "Whether children would enjoy it" };
const ABSENT: Record<Kindy, string[]> = { BUS: ["Seat numbers", "The driver’s name", "Rules about luggage"], TRAIN: ["Seat numbers", "Meals on board", "Rules about luggage"], FLIGHT: ["Seat numbers", "Meals on board", "Rules about luggage"], HOTEL: ["Breakfast hours", "Check-in times", "The number of rooms"], HOME: ["The size of the kitchen", "The owner’s name", "The year of construction"], EVENT: ["The number of seats", "Discounts for students", "Parking fees"], FOOD: ["Opening hours", "The name of the chef", "The size of the dining room"], CAR: ["The color of the car", "The number of seats", "The cost of insurance"], SIGHT: ["Opening hours", "Ticket prices", "The nearest station"] };
const NUMBERS = ["None", "One", "Two", "Three", "Four", "Five"];

export interface Listing { kind: Kindy; title: string; slots: string[]; rows: Row[]; id: string }
interface Ask { group: string; /** cột đang hỏi: một bộ không hỏi hai lần cùng một cột có/không */ slot?: string; q: string; q_vi: string; right: string; wrong: { t: string; why: string }[]; note: string; evidence?: string }

/** Mọi câu hỏi có đúng một đáp án mà bảng này cho phép. */
export function asksOf(l: Listing): Ask[] {
  const K = KINDS[l.kind], R = l.rows, out: Ask[] = [], has = (s: string) => l.slots.includes(s);
  const name = (r: Row) => (K.timed ? `the ${clock(r.time!)} ${K.noun}` : l.kind === "CAR" ? `the ${r.name!}` : r.name!), label = (r: Row) => { const x = l.kind === "CAR" ? r.name! : name(r); return x[0]!.toUpperCase() + x.slice(1); }, cell = (r: Row) => (K.timed ? clock(r.time!) : r.name!);
  const stop = (x: string) => x.replace(/([AP]\.M\.)\.$/, "$1"); // "8:30 A.M.." → "8:30 A.M."
  const add = (group: string, [q, q_vi]: readonly [string, string], right: string, wrong: { t: string; why: string }[], note: string, evidence?: string, slot?: string) => {
    const seen = new Set([right.toLowerCase()]), w = shuffleBy(wrong, l.id + q, (x) => x.t).filter((x) => !seen.has(x.t.toLowerCase()) && seen.add(x.t.toLowerCase())).slice(0, 3).map((x) => ({ t: x.t, why: stop(x.why) }));
    if (w.length === 3) out.push({ group, ...(slot ? { slot } : {}), q, q_vi, right, wrong: w, note: stop(note), ...(evidence ? { evidence } : {}) });
  };
  const others = (r: Row, why: (x: Row) => string) => R.filter((x) => x !== r).map((x) => ({ t: label(x), why: why(x) }));
  const pickRow = (salt: string) => shuffleBy(R, l.id + salt, cell)[0]!;
  const count = (group: string, q: readonly [string, string], hit: Row[], note: string, slot?: string) => {
    if (hit.length < 1 || hit.length === R.length) return;
    const from = Math.max(0, Math.min(R.length - 3, hit.length - 1 - (l.id.length % 2)));
    add(group, q, NUMBERS[hit.length]!, [0, 1, 2, 3].map((k) => from + k).filter((n) => n !== hit.length).map((n) => ({ t: NUMBERS[n]!, why: "" })), `${note} ${hit.map(cell).join("; ")}.`, undefined, slot);
  };
  if (has("price")) {
    const price = (r: Row) => num(r.price), by = [...R].sort((a, b) => price(a) - price(b)), [a, b] = by, [z, y] = [by.at(-1)!, by.at(-2)!], costs = (x: Row) => `Giá ${usd(price(x))}.`;
    if (price(a!) < price(b!)) add("price", [K.low![0], K.low![1]], label(a!), others(a!, costs), `Giá thấp nhất trong bảng là ${usd(price(a!))}.`, cell(a!));
    if (price(z) > price(y)) add("price", [K.low![2], K.low![3]], label(z), others(z, costs), `Giá cao nhất trong bảng là ${usd(price(z))}.`, cell(z));
    const r = pickRow("one"), fill = (s: string, vi = false) => s.replace("{x}", vi && K.timed ? `chuyến ${clock(r.time!)}` : name(r));
    add("lookup", [fill(K.one![0]), fill(K.one![1], true)], usd(price(r)), R.filter((x) => x !== r).map((x) => ({ t: usd(price(x)), why: `Đây là giá của dòng “${cell(x)}”.` })), `Xem dòng “${cell(r)}”, cột “${K.heads.price!}”.`, cell(r));
    const m = shuffleBy(R.filter((x) => x !== r), `${l.id}many`, cell)[0]!, n = shuffleBy(K.many!.n, l.id, String)[0]!, total = price(m) * n, mq = K.many!.q(name(m), n);
    add("math", [mq[0], K.timed ? mq[1].replace(name(m), `chuyến ${clock(m.time!)}`) : mq[1]], usd(total), [{ t: usd(price(m)), why: `Đây mới là giá một ${K.many!.unit}.` }, { t: usd(price(m) * (n + 1)), why: `Đây là tiền của ${n + 1} ${K.many!.unit}.` }, { t: usd(price(m) * (n - 1)), why: n > 2 ? `Đây là tiền của ${n - 1} ${K.many!.unit}.` : `Đây mới là giá một ${K.many!.unit}.` }, ...R.filter((x) => x !== m).map((x) => ({ t: usd(price(x) * n), why: `Đây là tiền nếu chọn dòng “${cell(x)}”.` }))], `${usd(price(m))} × ${n} = ${usd(total)}.`, cell(m));
  }
  const flags = K.flags.filter((f) => has(f.slot)).map((f) => { const on = f.on ?? ((r: Row) => yes(r[f.slot])); return { f, on, yes: R.filter(on), no: R.filter((r) => !on(r)), says: (r: Row) => `Cột “${K.heads[f.slot]!}” ghi “${show(f.slot, r[f.slot]!)}”` }; });
  for (const { f, yes: Y, no: N, says } of flags) {
    if (Y.length === 1) add("flag", [f.which, f.vi[0]], label(Y[0]!), others(Y[0]!, (x) => `${says(x)}.`), `Chỉ dòng này đúng: ${says(Y[0]!).toLowerCase()}.`, cell(Y[0]!), f.slot);
    if (N.length === 1) add("flag", [f.not, f.vi[1]], label(N[0]!), others(N[0]!, (x) => `${says(x)}.`), `Chỉ dòng này đúng: ${says(N[0]!).toLowerCase()}.`, cell(N[0]!), f.slot);
    count("count", [f.many, f.vi[2]], Y, `Đếm theo cột “${K.heads[f.slot]!}”:`, f.slot);
  }
  if (has("time")) {
    const by = [...R].sort((a, b) => a.time!.localeCompare(b.time!)), first = by[0]!, last = by.at(-1)!;
    if (K.timed) {
      add("time", [`What time does the last ${K.noun} leave?`, `${K.vi} cuối cùng khởi hành lúc mấy giờ?`], clock(last.time!), R.filter((x) => x !== last).map((x) => ({ t: clock(x.time!), why: "Sau giờ này vẫn còn chuyến khác." })), `Giờ khởi hành muộn nhất là ${clock(last.time!)}.`, clock(last.time!));
      count("count", [`How many ${K.nouns} leave before noon?`, `Có bao nhiêu ${K.vi.toLowerCase()} khởi hành trước 12 giờ trưa?`], R.filter((r) => r.time! < "12:00"), "Các giờ khởi hành trước 12:00 trưa:");
      if (has("arrive")) { const r = pickRow("arrive"); add("lookup", [`What time does ${name(r)} arrive?`, `Chuyến ${clock(r.time!)} đến nơi lúc mấy giờ?`], clock(r.arrive!), R.filter((x) => x !== r).map((x) => ({ t: clock(x.arrive!), why: `Đây là giờ đến của chuyến ${clock(x.time!)}.` })), `Xem dòng “${clock(r.time!)}”, cột “${K.heads.arrive!}”.`, clock(r.time!)); }
    } else {
      if (last.time !== by.at(-2)!.time) add("time", ["Which event starts the latest?", "Sự kiện nào bắt đầu muộn nhất?"], label(last), others(last, (x) => `Bắt đầu lúc ${clock(x.time!)}.`), `Giờ bắt đầu muộn nhất là ${clock(last.time!)}.`, cell(last));
      if (first.time !== by[1]!.time) add("time", ["Which event starts first?", "Sự kiện nào bắt đầu sớm nhất?"], label(first), others(first, (x) => `Bắt đầu lúc ${clock(x.time!)}.`), `Giờ bắt đầu sớm nhất là ${clock(first.time!)}.`, cell(first));
      const v = pickRow("venue"); add("lookup", [`Where will ${name(v)} take place?`, `${name(v)} diễn ra ở đâu?`], v.venue!, R.filter((x) => x.venue !== v.venue).map((x) => ({ t: x.venue!, why: `Nơi này tổ chức ${cell(x)}.` })), `Xem dòng “${cell(v)}”, cột “${K.heads.venue!}”.`, cell(v));
    }
  }
  // hai điều kiện cùng lúc: đúng một dòng thỏa cả hai, và mỗi điều kiện đứng riêng thì chưa đủ để chọn
  const both = (q: readonly [string, string], A: (r: Row) => boolean, B: (r: Row) => boolean, why: (r: Row) => string, note: string, slot?: string) => {
    const ok = R.filter((r) => A(r) && B(r));
    if (ok.length === 1 && R.filter(A).length >= 2 && R.filter(B).length >= 2) add("both", q, label(ok[0]!), others(ok[0]!, why), `${note} Chỉ dòng “${cell(ok[0]!)}” thỏa cả hai.`, cell(ok[0]!), slot);
    return ok.length === 1;
  };
  const caps = has("price") ? shuffleBy([...new Set(R.map((r) => Math.ceil(num(r.price) / K.step!) * K.step!))], l.id, String) : [], choose = `Which ${K.noun} is the best choice?`, chooseVi = `Nên chọn ${K.vi.toLowerCase()} nào?`;
  for (const { f, on, says } of flags) for (const p of caps) if (both([`${K.who} ${f.need} and wants to pay no more than ${usd(p)}${K.per ?? ""}. ${choose}`, `${K.whoVi} ${f.vi[3]} và chỉ muốn trả tối đa ${usd(p)}. ${chooseVi}`], on, (r) => num(r.price) <= p, (r) => (on(r) ? `Giá ${usd(num(r.price))}, vượt ${usd(p)}.` : `${says(r)}.`), `Hai điều kiện: ${f.vi[3]}, và giá không quá ${usd(p)}.`, f.slot)) break;
  if (has("time") && has("price")) for (const h of shuffleBy([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19], l.id, String)) {
    const T = `${String(h).padStart(2, "0")}:00`, verb = K.timed ? "can only leave after" : "is free only after", verbVi = K.timed ? "chỉ đi được sau" : "chỉ rảnh sau";
    const hit = caps.some((p) => both([`${K.who} ${verb} ${h === 12 ? "noon" : clock(T)} and wants to pay no more than ${usd(p)}. ${choose}`, `${K.whoVi} ${verbVi} ${clock(T)} và chỉ muốn trả tối đa ${usd(p)}. ${chooseVi}`], (r) => r.time! > T, (r) => num(r.price) <= p, (r) => (r.time! > T ? `Giá ${usd(num(r.price))}, vượt ${usd(p)}.` : `Bắt đầu lúc ${clock(r.time!)}, chưa quá ${clock(T)}.`), `Hai điều kiện: sau ${clock(T)}, và giá không quá ${usd(p)}.`));
    if (hit) break;
  }
  if (flags.length >= 2) { const [a, b] = flags as [typeof flags[number], typeof flags[number]]; both([`${K.who} ${a.f.need} and ${b.f.need}. ${choose}`, `${K.whoVi} ${a.f.vi[3]} và ${b.f.vi[3]}. ${chooseVi}`], a.on, b.on, (r) => `${(a.on(r) ? b : a).says(r)}.`, `Hai điều kiện: ${a.f.vi[3]}, và ${b.f.vi[3]}.`); }
  const present = l.slots.filter((s) => INFO[s]).map((s) => (s === "name" ? `Names of ${K.nouns}` : INFO[s]!));
  add("absent", ["What information is NOT given in the table?", "Bảng KHÔNG cho biết thông tin nào?"], shuffleBy(ABSENT[l.kind], l.id, String)[0]!, present.map((t) => ({ t, why: "Bảng có thông tin này." })), "Đối chiếu từng lựa chọn với tên các cột trong bảng.");
  return out;
}

/** Kết quả tra cứu có từ 4 dòng khác nhau trở lên → bảng tối đa 5 dòng. */
export function listingsOf(d: SgdDialogue): Listing[] {
  return d.turns.flatMap((t, i) => t.frames.flatMap((f): Listing[] => {
    const S = SERVICES[f.service], raw = f.service_results ?? [];
    if (!S || raw.length < 4) return [];
    const K = KINDS[S.kind], seen = new Set<string>(), rows: Row[] = [];
    for (const r of raw) {
      if (Object.entries(S.only ?? {}).some(([k, v]) => r[k] !== v)) continue;
      const x = Object.fromEntries(Object.entries(S.slots).map(([k, from]) => [k, (r[from] ?? "").trim()])), key = (K.timed ? x.time! : x.name!).toLowerCase();
      // giá phải là giá cho một người; chuyến đến nơi sang ngày hôm sau dễ gây hiểu lầm nên bỏ
      if (Object.values(x).some((v) => !v || v.length > 44) || (x.people && x.people !== "1") || (x.arrive && x.arrive <= x.time!) || seen.has(key)) continue;
      seen.add(key); rows.push(x);
    }
    if (rows.length < 4 || new Set(rows.map((r) => `${r.from ?? ""}${r.to ?? ""}${r.city ?? ""}${r.date ?? ""}`)).size !== 1) return [];
    const id = `${d.dialogue_id}-${i}`, some = shuffleBy(rows, id, (r) => Object.values(r).join("|")).slice(0, 5).sort((a, b) => (K.timed ? a.time!.localeCompare(b.time!) : a.name!.localeCompare(b.name!)));
    return [{ kind: S.kind, id, title: K.title(some[0]!), rows: some, slots: Object.keys(K.heads).filter((h) => some[0]![h] !== undefined) }];
  }));
}

/** Mỗi bảng 3 câu thuộc 3 kiểu hỏi khác nhau, ưu tiên câu phải ghép hai điều kiện; các loại bảng chia đều. */
export function buildListings(ds: readonly SgdDialogue[], limit: number): ExamItem[] {
  const byKind = new Map<Kindy, Listing[]>(), titles = new Set<string>(), out: ExamItem[] = [];
  for (const l of shuffleBy(ds, "table", (d) => d.dialogue_id).flatMap(listingsOf)) {
    if (titles.has(l.title)) continue;
    titles.add(l.title); byKind.set(l.kind, [...(byKind.get(l.kind) ?? []), l]);
  }
  const most = Math.max(0, ...[...byKind.values()].map((x) => x.length)), order = ["absent", "lookup", "price", "time", "flag", "count", "math", "both"];
  for (let i = 0; i < most && out.length < limit; i++) for (const list of byKind.values()) {
    const l = list[i];
    if (!l || out.length >= limit) continue;
    const asks = asksOf(l);
    let chosen: Ask[] = [];
    // chọn lần lượt có thể kẹt (hai câu cùng một cột): thử vài thứ tự cho tới khi đủ 3
    for (let k = 0; k < 8 && chosen.length < 3; k++) {
      chosen = [];
      for (const a of shuffleBy(asks, `${l.id}${k}`, (x) => x.q).sort((a, b) => Number(b.group === "both") - Number(a.group === "both") || Number(a.group === "absent") - Number(b.group === "absent"))) if (chosen.length < 3 && !chosen.some((c) => c.group === a.group || (a.slot && c.slot === a.slot))) chosen.push(a);
    }
    if (chosen.length < 3) continue;
    const K = KINDS[l.kind], id = `P7-T-${l.id}`;
    out.push({
      id, part: 7, table: { title: l.title, head: l.slots.map((s) => K.heads[s]!), rows: l.rows.map((r) => l.slots.map((s) => show(s, r[s]!))) }, source: { ...SGD_SOURCE, id: l.id },
      questions: chosen.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group)).map((a, k) => ({ q: a.q, q_vi: a.q_vi, ...placeOptions(`${id}-${k}`, a.right, a.wrong), note: a.note, ...(a.evidence ? { evidence: a.evidence } : {}) })),
    });
  }
  return out;
}
