// AI-013 AI Language Roleplay Coach: the fixed vocabulary shared by the models, the services and the AI prompts.

export const LEVELS = ["beginner", "intermediate", "advanced"];
export const SCENARIO_CATEGORIES = ["airport", "hotel", "dining", "shopping", "directions", "transport", "emergency", "social"];
export const SESSION_STATUSES = ["active", "completed"];
export const MESSAGE_ROLES = ["assistant", "user"];
export const DEFAULT_TARGET_LANGUAGES = ["en", "vi", "zh", "ja", "ko", "fr", "es", "de", "th", "it"];

export const MAX_MESSAGE = 500;
export const MAX_NAME = 80;
export const MAX_DESCRIPTION = 300;
export const MAX_PROMPT = 2000;
export const MAX_INSTRUCTION = 500;
export const MAX_VOCABULARY = 200; // words kept per session

export const DEFAULT_LEVEL_INSTRUCTIONS = {
    beginner: "Use very short, simple sentences and common words. Speak slowly, one question at a time. Accept imperfect answers and only correct what blocks understanding or is clearly wrong.",
    intermediate: "Use natural everyday sentences with some common expressions. Ask follow-up questions and introduce small complications.",
    advanced: "Speak as a native speaker would, with idioms and nuance. Add unexpected turns and expect precise, polite and natural answers.",
};

const builtIn = (key, category, difficulty, name, nameVi, description, descriptionVi, promptTemplate) =>
    ({ key, category, difficulty, name, nameVi, description, descriptionVi, promptTemplate });

export const DEFAULT_SCENARIOS = [
    builtIn("airport_checkin", "airport", "beginner", "Airport check-in", "Làm thủ tục ở sân bay",
        "Check in for your flight: passport, luggage, seat and boarding time.", "Làm thủ tục chuyến bay: hộ chiếu, hành lý, chỗ ngồi và giờ lên máy bay.",
        "You are a check-in agent at an airport counter. The traveler wants to check in for an international flight. Ask for the passport, luggage and seat preference, then give the gate and boarding time."),
    builtIn("hotel_checkin", "hotel", "beginner", "Hotel check-in", "Nhận phòng khách sạn",
        "Arrive at a hotel, confirm your booking and ask about services.", "Đến khách sạn, xác nhận đặt phòng và hỏi về dịch vụ.",
        "You are a hotel receptionist. The guest arrives with a booking. Confirm their name and nights, explain breakfast and Wi-Fi, and help with one request."),
    builtIn("restaurant", "dining", "beginner", "Restaurant ordering", "Gọi món ở nhà hàng",
        "Get a table, order food, mention allergies and pay the bill.", "Xin bàn, gọi món, báo dị ứng và thanh toán.",
        "You are a waiter in a local restaurant. Seat the guest, take the order, suggest a dish, ask about allergies and bring the bill."),
    builtIn("shopping", "shopping", "beginner", "Shopping", "Mua sắm",
        "Ask about sizes, prices and payment in a shop.", "Hỏi cỡ, giá và cách thanh toán trong cửa hàng.",
        "You are a shop assistant. Help the customer find an item, discuss size, colour and price, and complete the payment."),
    builtIn("directions", "directions", "beginner", "Asking for directions", "Hỏi đường",
        "Ask a passer-by how to get somewhere and confirm you understood.", "Hỏi người đi đường cách đến một nơi và xác nhận lại.",
        "You are a friendly passer-by on a city street. The traveler is looking for a place. Give directions step by step and check that they understood."),
    builtIn("transport", "transport", "intermediate", "Taxi and transportation", "Taxi và đi lại",
        "Take a taxi or a bus: destination, fare and stops.", "Đi taxi hoặc xe buýt: điểm đến, giá cước và điểm dừng.",
        "You are a taxi driver. Ask where the passenger is going, discuss the route, traffic and fare, and drop them off."),
    builtIn("emergency", "emergency", "intermediate", "Emergency communication", "Giao tiếp khi khẩn cấp",
        "Explain what happened and ask for help, calmly and clearly.", "Trình bày sự việc và nhờ giúp đỡ một cách rõ ràng.",
        "You are an emergency helper (at a pharmacy, police desk or information point). The traveler has a problem such as feeling ill or losing a bag. Ask short questions about what happened and where, and explain the next step. This is practice only."),
    builtIn("locals", "social", "intermediate", "Meeting local residents", "Trò chuyện với người bản địa",
        "Introduce yourself and make small talk with someone local.", "Giới thiệu bản thân và bắt chuyện với người địa phương.",
        "You are a friendly local resident meeting a traveler. Make small talk about where they come from, their trip, food and places to visit."),
];
