// What the stubs answer, steered by the tests through POST /__test/external.
// (Shared through globalThis: the runner and the stubs are separate modules.)
export const external = (globalThis.__aloca ??= {
    // answer of the AI: { text } or {} (no answer) or { error: "message" } (the call fails)
    ai: { text: "OK" },
    // answers used one after the other before falling back to `ai`
    aiQueue: [],
    // every message sent to the AI
    prompts: [],
    // the options of every chat the backend opened with the AI (system instruction, history, model...): what the AI was given besides the message
    chats: [],
    // answer of the route service: an object, null (no route) or { error: "message" }
    route: null,
    // answer of the place-to-place table of a day: { distances, durations }, null (no road) or { error: "message" }
    routeMatrix: null,
    // answer of the province lookup
    province: null,
    // where every challenge is: the Han river bridge, Da Nang
    // answer of the weather provider: see stubs/weatherProvider.js (null = clear weather for 16 days)
    weather: null,
    weatherCalls: 0,
    // answer of the exchange-rate provider: see stubs/currencyProvider.js (null = the default table)
    currency: null,
    currencyCalls: 0,
    place: { latitude: 16.0611, longitude: 108.2278 },
    // reset links "e-mailed" to users: { email, link }
    mails: [],
});
