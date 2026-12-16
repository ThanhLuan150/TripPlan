// Thin HTTP controller of TRIP-005: reads go straight to the weather service, and the AI suggestion first checks the
// day has a forecast, then asks the day regeneration for a PROPOSAL (nothing is saved).
import { beforeEach, describe, expect, it, vi } from "vitest";
import controller from "../../../src/controllers/tripWeatherController.js";
import weatherService from "../../../src/services/weatherService.js";
import tripDayRegenerateService from "../../../src/services/tripDayRegenerateService.js";
import HttpError from "../../../src/utils/HttpError.js";
import { callController, mockReq } from "../../helpers/http.js";

vi.mock("../../../src/services/weatherService.js", () => ({ default: { getTripWeather: vi.fn(), getDayWeather: vi.fn(), adjustmentFor: vi.fn() } }));
vi.mock("../../../src/services/tripDayRegenerateService.js", () => ({ default: { proposeDay: vi.fn(), applyDay: vi.fn(), discardDay: vi.fn() } }));

const trip = { _id: "t1" };
const req = (extra = {}) => mockReq({ trip, user: { _id: "u1" }, ...extra });

beforeEach(() => vi.resetAllMocks());

describe("tripWeatherController", () => {
    it("answers with the weather of the trip and of one day", async () => {
        weatherService.getTripWeather.mockResolvedValue({ available: true });
        weatherService.getDayWeather.mockResolvedValue({ available: true, places: [] });

        const whole = await callController(controller.getTrip, req());
        const day = await callController(controller.getDay, req({ params: { dayId: "d1" } }));

        expect(whole.res.status).toHaveBeenCalledWith(200);
        expect(whole.res.json).toHaveBeenCalledWith({ message: "Get weather successfully", weather: { available: true } });
        expect(weatherService.getTripWeather).toHaveBeenCalledWith(trip);
        expect(weatherService.getDayWeather).toHaveBeenCalledWith(trip, "d1");
        expect(day.res.json).toHaveBeenCalledWith({ message: "Get weather successfully", weather: { available: true, places: [] } });
    });

    it("proposes a change of the day because of its weather: indoor / outdoor, never saved here", async () => {
        const adjustment = { mode: "indoor", day: { dayId: "d1" }, provider: { name: "Open-Meteo" } };
        weatherService.adjustmentFor.mockResolvedValue(adjustment);
        tripDayRegenerateService.proposeDay.mockResolvedValue({ message: "Proposal created, nothing is saved yet", proposal: { id: "p1" }, current: {} });

        const { res } = await callController(controller.suggest, req({ body: { dayId: "d1" } }));

        expect(weatherService.adjustmentFor).toHaveBeenCalledWith(trip, "d1");
        expect(tripDayRegenerateService.proposeDay).toHaveBeenCalledWith(trip, "u1", "d1", "", { mode: "indoor" });
        expect(tripDayRegenerateService.applyDay).not.toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({ message: "Proposal created, nothing is saved yet", proposal: { id: "p1" }, current: {}, weather: { mode: "indoor", day: { dayId: "d1" }, provider: { name: "Open-Meteo" } } });
    });

    it("a balanced day gets no weather instruction", async () => {
        weatherService.adjustmentFor.mockResolvedValue({ mode: "balanced", day: {}, provider: {} });
        tripDayRegenerateService.proposeDay.mockResolvedValue({ proposal: {} });
        await callController(controller.suggest, req({ body: { dayId: "d1" } }));
        expect(tripDayRegenerateService.proposeDay).toHaveBeenCalledWith(trip, "u1", "d1", "", { mode: null });
    });

    it("does not call the AI when the day has no forecast, and passes errors on", async () => {
        weatherService.adjustmentFor.mockRejectedValue(new HttpError(409, "none", { code: "WEATHER_NOT_AVAILABLE" }));
        const { err } = await callController(controller.suggest, req({ body: { dayId: "d1" } }));
        expect(err).toMatchObject({ status: 409 });
        expect(tripDayRegenerateService.proposeDay).not.toHaveBeenCalled();

        weatherService.getTripWeather.mockRejectedValue(new HttpError(503, "busy", { code: "WEATHER_RATE_LIMITED" }));
        expect((await callController(controller.getTrip, req())).err).toMatchObject({ status: 503 });
    });

    it("works without a body", async () => {
        weatherService.adjustmentFor.mockRejectedValue(new HttpError(404, "x"));
        const { err } = await callController(controller.suggest, req({ body: undefined }));
        expect(weatherService.adjustmentFor).toHaveBeenCalledWith(trip, undefined);
        expect(err.status).toBe(404);
    });
});
