import { AsyncResource } from "node:async_hooks";
import multer from "multer";
import HttpError from "../utils/HttpError.js";
import { FOOD_BOUNDS } from "../models/FoodIntelligenceSettings.js";

// AI-010: one menu photo in the "image" field, kept in memory. The hard ceiling is the highest limit an admin can set;
// the limit in force and the real file type are checked by the service.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: FOOD_BOUNDS.maxImageMb[1] * 1024 * 1024, files: 1, fields: 3, fieldSize: 200 },
}).single("image");

export const uploadMenuImage = (req, res, next) => {
    // multer calls back outside the request's async context, which would lose the person's language (see requestLanguage)
    const done = (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return next(new HttpError(413, `Image is larger than ${FOOD_BOUNDS.maxImageMb[1]} MB`, { code: "IMAGE_TOO_LARGE", maxImageMb: FOOD_BOUNDS.maxImageMb[1] }));
            }
            return next(new HttpError(400, `Upload error: ${err.code}`, { code: "UPLOAD_ERROR" }));
        }
        next(err);
    };
    upload(req, res, AsyncResource.bind(done));
};
