// Wording shared by the prompts that ask the AI for an itinerary (new plan, edit, one day), so
// a trip abroad is planned like a trip in Việt Nam: real places found on a map, costs in VND.

// What the AI writes in "name_location": the map must find it, so a place abroad keeps the name
// people (and the map) know it by.
export const PLACE_NAME_RULE = "tên địa điểm thật, dễ tìm trên bản đồ: tên tiếng Việt nếu ở Việt Nam; ở nước ngoài dùng tên gốc/quốc tế (ví dụ \"Tokyo Skytree\", \"Eiffel Tower\")";

// What the AI writes in "province".
export const PROVINCE_RULE = "tỉnh/thành phố nếu ở Việt Nam; ở nước ngoài ghi \"thành phố, quốc gia\" (ví dụ \"Tokyo, Nhật Bản\")";

// The destination can be a country or a city abroad (the plan is in VND for the budget the user
// chose, so a price in a foreign currency is converted).
export const ABROAD_RULE =
    "Điểm đến có thể ở trong nước hoặc ở NƯỚC NGOÀI (một quốc gia hay thành phố). Mọi chi phí tính bằng VND (quy đổi từ ngoại tệ nếu ở nước ngoài, gồm cả vé và đi lại giữa các địa điểm), không bịa địa điểm.";
