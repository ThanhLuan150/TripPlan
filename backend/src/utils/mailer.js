import nodemailer from "nodemailer";
import env from "../config/env.js";

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: env.mailUser,
        pass: env.mailPassword,
    },
});

// Fire-and-forget: a mail failure is logged but does not fail the request,
// same as before.
const sendPasswordResetEmail = (userEmail, resetLink) => {
    const mailOptions = {
        from: `ALOCA <${env.mailUser}>`,
        to: userEmail,
        subject: "[ALOCA] Reset your password",
        text: `Open this link to choose a new password (it works once and expires in 15 minutes):

${resetLink}

If you did not ask for it, ignore this email: your password stays the same.`,
    };

    transporter.sendMail(mailOptions, (err, info) => {
        if (err) {
            console.log(err);
        } else {
            console.log("Email sent " + info.response);
        }
    });
};

export { sendPasswordResetEmail };
