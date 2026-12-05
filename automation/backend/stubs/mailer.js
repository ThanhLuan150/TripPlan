import { external } from "./state.js";

// Instead of sending a Gmail message, remember it.
export const sendPasswordResetEmail = (email, link) => {
    external.mails.push({ email, link });
};
