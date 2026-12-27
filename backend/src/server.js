import env from "./config/env.js";
import { connectDatabaseWithRetry } from "./config/db.js";
import app from "./app.js";
import { startReminderScheduler } from "./services/reminderScheduler.js";
import { startInvitationExpiryScheduler } from "./services/invitationExpiryScheduler.js";
import { startSuspensionExpiryScheduler } from "./services/suspensionExpiryScheduler.js";
import { startMenuImageRetentionScheduler } from "./services/menuImageRetentionScheduler.js";
import { startLandmarkImageRetentionScheduler } from "./services/landmarkImageRetentionScheduler.js";

app.listen(env.port, () => {
    console.log(`Listening at ${env.port}`);
});

connectDatabaseWithRetry();
startReminderScheduler();
startInvitationExpiryScheduler();
startSuspensionExpiryScheduler();
startMenuImageRetentionScheduler();
startLandmarkImageRetentionScheduler();
