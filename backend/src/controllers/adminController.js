import adminService from "../services/adminService.js";
import adminAnalyticsService from "../services/adminAnalyticsService.js";
import permissionService from "../services/permissionService.js";
import contentService from "../services/contentService.js";
import adminPdfService from "../services/adminPdfService.js";
import i18nService from "../services/i18nService.js";
import activityLogService from "../services/activityLogService.js";
import commentModerationService from "../services/commentModerationService.js";
import weatherService from "../services/weatherService.js";
import currencyService from "../services/currencyService.js";
import disruptionAssistantService from "../services/disruptionAssistantService.js";
import foodAssistantService from "../services/foodAssistantService.js";
import accessibilityAdminService from "../services/accessibilityAdminService.js";
import culturalAdminService from "../services/culturalAdminService.js";
import languageCoachAdminService from "../services/languageCoachAdminService.js";
import landmarkAdminService from "../services/landmarkAdminService.js";
import travelAssistantAdminService from "../services/travelAssistantAdminService.js";
import travelAssistantSettingsService from "../services/travelAssistantSettingsService.js";
import asyncHandler from "../utils/asyncHandler.js";

// Thin HTTP layer of the admin panel (every route needs the "admin" role).
const ok = (handler) => asyncHandler(async (req, res) => {
    res.status(200).json(await handler(req));
});

// PDF of a table the admin sees (users, activity log, report): the client sends the rows, the file matches the filters.
const exportPdf = asyncHandler(async (req, res) => {
    const { filename, buffer } = await adminPdfService.exportTable(req.body);
    res.attachment(filename); // also sets Content-Type: application/pdf from the extension
    res.send(buffer);
});

export default {
    exportPdf,
    dashboard: ok(() => adminService.dashboard()),
    alerts: ok(() => adminService.alerts()),
    analytics: ok((req) => adminAnalyticsService.analytics(req.query)),

    listUsers: ok(() => adminService.listUsers()),
    getUser: ok((req) => adminService.getUser(req.params.id)),
    createUser: ok((req) => adminService.createUser(req.user, req.body)),
    updateUser: ok((req) => adminService.updateUser(req.user, req.params.id, req.body)),
    suspendUser: ok((req) => adminService.suspendUser(req.user, req.params.id, req.body)),
    restoreUser: ok((req) => adminService.restoreUser(req.user, req.params.id, req.body)),
    userSuspensions: ok((req) => adminService.userSuspensions(req.params.id)),
    changeUserRole: ok((req) => adminService.changeUserRole(req.user, req.params.id, req.body?.role)),
    bulkUpdateUsers: ok((req) => adminService.bulkUpdateUsers(req.user, req.body)),
    deleteUser: ok((req) => adminService.updateUser(req.user, req.params.id, { status: "delete" })),

    listTrips: ok(() => adminService.listTrips()),
    getTrip: ok((req) => adminService.getTrip(req.params.id)),
    deleteTrip: ok((req) => adminService.deleteTrip(req.user, req.params.id)),
    listTranslations: ok(() => i18nService.listTranslations()),
    clearWeatherCache: ok(async (req) => {
        const result = await weatherService.adminClearCache();
        await activityLogService.record({ actor: req.user, action: "clearWeatherCache", target: `${result.removed} entries`, level: "warning" });
        return result;
    }),
    clearCurrencyCache: ok(async (req) => {
        const result = await currencyService.adminClearCache();
        await activityLogService.record({ actor: req.user, action: "clearCurrencyCache", target: `${result.removed} tables`, level: "warning" });
        return result;
    }),
    removeTranslation: ok(async (req) => {
        const result = await i18nService.removeTranslation(req.params.lang, req.params.platform);
        await activityLogService.record({ actor: req.user, action: "removeTranslation", target: `${req.params.lang} (${req.params.platform})`, level: "warning" });
        return result;
    }),
    listTripMembers: ok((req) => adminService.listTripMembers(req.params.id)),
    getTripHistory: ok((req) => adminService.getTripHistory(req.params.id, req.query)),
    invitationStats: ok(() => adminService.invitationStats()),
    listTripInvitations: ok((req) => adminService.listTripInvitations(req.params.id)),
    revokeTripInvitation: ok((req) => adminService.revokeTripInvitation(req.user, req.params.id, req.params.invitationId)),
    splitStats: ok(() => adminService.splitStats()),
    tripSplit: ok((req) => adminService.tripSplit(req.params.id)),
    removeGroupExpense: ok((req) => adminService.removeGroupExpense(req.user, req.params.id, req.params.expenseId)),
    voidSettlement: ok((req) => adminService.voidSettlement(req.user, req.params.id, req.params.settlementId)),
    removeTripMember: ok((req) => adminService.removeTripMember(req.user, req.params.id, req.params.userId)),
    revokeShare: ok((req) => adminService.revokeShare(req.user, req.params.id)),
    unpublishTrip: ok((req) => adminService.unpublishTrip(req.user, req.params.id)),

    listReviews: ok(() => adminService.listReviews()),
    deleteReview: ok((req) => adminService.deleteReview(req.user, req.params.id)),

    listChallenges: ok(() => adminService.listChallenges()),
    updateChallenge: ok((req) => adminService.updateChallenge(req.user, req.params.id, req.body)),

    deleteChallenge: ok((req) => adminService.deleteChallenge(req.user, req.params.id)),
    roles: ok(() => adminService.roles()),
    getRolePermissions: ok((req) => permissionService.ofRole(req.params.role)),
    updateRolePermissions: ok((req) => permissionService.update(req.user, req.params.role, req.body?.permissions, { confirm: req.body?.confirm })),
    aiOverview: ok(() => adminService.aiOverview()),
    languageOverview: ok((req) => languageCoachAdminService.overview(req.query)),
    updateLanguageSettings: ok((req) => languageCoachAdminService.updateSettings(req.user, req.body)),
    languageScenarios: ok(() => languageCoachAdminService.listScenarios()),
    createLanguageScenario: ok((req) => languageCoachAdminService.createScenario(req.user, req.body)),
    updateLanguageScenario: ok((req) => languageCoachAdminService.updateScenario(req.user, req.params.id, req.body)),
    deleteLanguageScenario: ok((req) => languageCoachAdminService.removeScenario(req.user, req.params.id)),
    landmarkOverview: ok((req) => landmarkAdminService.overview(req.query)),
    updateLandmarkSettings: ok((req) => landmarkAdminService.updateSettings(req.user, req.body)),
    landmarkSources: ok(() => landmarkAdminService.listSources()),
    createLandmarkSource: ok((req) => landmarkAdminService.createSource(req.user, req.body)),
    updateLandmarkSource: ok((req) => landmarkAdminService.updateSource(req.user, req.params.id, req.body)),
    deleteLandmarkSource: ok((req) => landmarkAdminService.removeSource(req.user, req.params.id)),
    culturalOverview: ok((req) => culturalAdminService.overview(req.query)),
    updateCulturalSettings: ok((req) => culturalAdminService.updateSettings(req.user, req.body)),
    culturalSources: ok(() => culturalAdminService.listSources()),
    createCulturalSource: ok((req) => culturalAdminService.createSource(req.user, req.body)),
    updateCulturalSource: ok((req) => culturalAdminService.updateSource(req.user, req.params.id, req.body)),
    deleteCulturalSource: ok((req) => culturalAdminService.removeSource(req.user, req.params.id)),
    culturalContent: ok((req) => culturalAdminService.listContent(req.query)),
    culturalGuide: ok((req) => culturalAdminService.getGuide(req.params.id)),
    moderateCulturalGuide: ok((req) => culturalAdminService.setGuideStatus(req.user, req.params.id, req.body)),
    deleteCulturalGuide: ok((req) => culturalAdminService.removeGuide(req.user, req.params.id)),
    deleteCulturalAnswer: ok((req) => culturalAdminService.removeAnswer(req.user, req.params.id)),
    accessibilityOverview: ok((req) => accessibilityAdminService.overview(req.query)),
    updateAccessibilitySettings: ok((req) => accessibilityAdminService.updateSettings(req.user, req.body)),
    accessibilityCategories: ok(async () => ({ categories: await accessibilityAdminService.getCategories() })),
    createAccessibilityCategory: ok((req) => accessibilityAdminService.createCategory(req.user, req.body)),
    updateAccessibilityCategory: ok((req) => accessibilityAdminService.updateCategory(req.user, req.params.key, req.body)),
    deleteAccessibilityCategory: ok((req) => accessibilityAdminService.removeCategory(req.user, req.params.key)),
    accessibilitySources: ok(() => accessibilityAdminService.listSources()),
    createAccessibilitySource: ok((req) => accessibilityAdminService.createSource(req.user, req.body)),
    updateAccessibilitySource: ok((req) => accessibilityAdminService.updateSource(req.user, req.params.id, req.body)),
    deleteAccessibilitySource: ok((req) => accessibilityAdminService.removeSource(req.user, req.params.id)),
    accessibilityDestinations: ok((req) => accessibilityAdminService.listDestinations(req.query)),
    createAccessibilityDestination: ok((req) => accessibilityAdminService.createDestination(req.user, req.body)),
    saveAccessibilityFacts: ok((req) => accessibilityAdminService.saveFacts(req.user, req.params.id, req.body)),
    deleteAccessibilityDestination: ok((req) => accessibilityAdminService.removeDestination(req.user, req.params.id)),
    foodOverview: ok((req) => foodAssistantService.overview(req.query)),
    updateFoodSettings: ok((req) => foodAssistantService.updateSettings(req.user, req.body)),
    disruptionOverview: ok((req) => disruptionAssistantService.overview(req.query)),
    updateDisruptionSettings: ok((req) => disruptionAssistantService.updateSettings(req.user, req.body)),
    travelAssistantOverview: ok((req) => travelAssistantAdminService.overview(req.query)),
    updateTravelAssistantSettings: ok((req) => travelAssistantSettingsService.update(req.user, req.body)),
    reports: ok((req) => adminService.reports(req.query.period ?? "30d")),
    listLogs: ok(() => adminService.listLogs()),

    listReportedComments: ok((req) => commentModerationService.listReported(req.query)),
    hideComment: ok((req) => commentModerationService.hide(req.user, req.params.id, req.body)),
    restoreComment: ok((req) => commentModerationService.restore(req.user, req.params.id, req.body)),
    listModeration: ok(() => adminService.listReports()),
    listModerationHistory: ok((req) => adminService.listModerationHistory(req.query)),
    getModerationHistoryItem: ok((req) => adminService.getModerationHistoryItem(req.params.id)),
    decideModeration: ok((req) => adminService.decideReport(req.user, req.params.id, req.body?.status)),

    listVideos: ok(() => contentService.listVideos()),
    createVideo: ok((req) => contentService.createVideo(req.user, req.body)),
    updateVideo: ok((req) => contentService.updateVideo(req.user, req.params.id, req.body)),
    deleteVideo: ok((req) => contentService.deleteVideo(req.user, req.params.id)),

    listShowcase: ok(() => contentService.listShowcase()),
    createShowcase: ok((req) => contentService.createShowcase(req.user, req.body)),
    updateShowcase: ok((req) => contentService.updateShowcase(req.user, req.params.id, req.body)),
    deleteShowcase: ok((req) => contentService.deleteShowcase(req.user, req.params.id)),

    listAnnouncements: ok(() => contentService.listAnnouncements()),
    createAnnouncement: ok((req) => contentService.createAnnouncement(req.user, req.body)),
    updateAnnouncement: ok((req) => contentService.updateAnnouncement(req.user, req.params.id, req.body)),
    deleteAnnouncement: ok((req) => contentService.deleteAnnouncement(req.user, req.params.id)),

    getSettings: ok(() => contentService.getSettings()),
    saveSettings: ok((req) => contentService.saveSettings(req.user, req.body)),
};
