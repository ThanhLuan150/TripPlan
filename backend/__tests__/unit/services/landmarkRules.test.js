// AI-014: confidence, certainty, unknown landmarks and which statements may be shown.
import { expect, it, vi } from "vitest";
import { confidenceLevel, isCertain, presentKnowledge, readAnswer, readCandidates, sameLandmark } from "../../../src/services/landmarkRules.js";

vi.mock("../../../src/services/landmarkService.js", () => ({ default: { purgeExpiredImages: vi.fn() } }));
const { default: service } = await import("../../../src/services/landmarkService.js");
const scheduler = await import("../../../src/services/landmarkImageRetentionScheduler.js");

it("rates confidence", () => {
    expect([0.8, 0.79, 0.5, 0.49].map(confidenceLevel)).toEqual(["high", "medium", "medium", "low"]);
});

it("is certain only of a clear, likely first candidate", () => {
    expect(isCertain([])).toBe(false);
    expect(isCertain([{ confidence: 0.79 }])).toBe(false);
    expect(isCertain([{ confidence: 0.8 }])).toBe(true);
    expect(isCertain([{ confidence: 0.9 }, { confidence: 0.7 }])).toBe(true);
    expect(isCertain([{ confidence: 0.9 }, { confidence: 0.75 }])).toBe(false);
});

it("treats an empty or unusable answer as an unknown landmark", () => {
    expect(readCandidates({}, 3)).toEqual([]);
    expect(readCandidates({ candidates: [{ name: "x", confidence: "high" }, { name: "??", confidence: 1 }, { name: "y", confidence: 0.1 }] }, 3)).toEqual([]);
});

it("matches an article to the landmark, not to something that mentions it", () => {
    expect(sameLandmark("Văn Miếu (Hà Nội)", ["Văn Miếu"])).toBe(true);
    expect(sameLandmark("Temple of Literature, Hanoi", ["Temple of Literature"])).toBe(true);
    expect(sameLandmark("Hanoi", ["Temple of Literature"])).toBe(false);
    expect(sameLandmark("", ["x"])).toBe(false);
});

it("hides statements and answers that lost their source", () => {
    const row = {
        confidence: 0.6,
        sourceReferences: [{ id: "s1", type: "curated", excerpt: "secret" }],
        metadata: { details: { architecture: [{ text: "t", sourceIds: ["s1"] }] } },
    };
    expect(presentKnowledge(row, new Set(["s1"]))).toMatchObject({ hasDetails: true, confidenceLevel: "medium", nearby: [] });
    expect(presentKnowledge(row, new Set())).toMatchObject({ hasDetails: false, sourceReferences: [] });
    expect(JSON.stringify(presentKnowledge(row, new Set(["s1"])))).not.toContain("secret");
    expect(readAnswer({ answer: "", sourceIds: ["s1"] }, new Set(["s1"]))).toEqual({ answer: "", grounded: false, sourceIds: [] });
});

it("purges expired photos every hour, one pass at a time", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    let finish;
    service.purgeExpiredImages.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const first = scheduler.tick();
    expect(await scheduler.tick()).toBe(0);
    finish(2);
    expect(await first).toBe(2);
    service.purgeExpiredImages.mockRejectedValueOnce(new Error("db"));
    expect(await scheduler.tick()).toBe(0);
    service.purgeExpiredImages.mockResolvedValue(0);
    expect(scheduler.startLandmarkImageRetentionScheduler()).toBe(true);
    expect(scheduler.startLandmarkImageRetentionScheduler()).toBe(false);
    service.purgeExpiredImages.mockClear();
    await vi.advanceTimersByTimeAsync(scheduler.PURGE_INTERVAL_MS);
    expect(service.purgeExpiredImages).toHaveBeenCalledTimes(1);
    scheduler.stopLandmarkImageRetentionScheduler();
    vi.useRealTimers();
});
