import { AsyncResource } from "node:async_hooks";
import multer from "multer";
import HttpError from "../utils/HttpError.js";
import { LANDMARK_BOUNDS } from "../models/LandmarkSettings.js";

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: LANDMARK_BOUNDS.maxImageMb[1] * 1024 * 1024, files: 1, fields: 3, fieldSize: 200 },
}).single("image");

export const uploadLandmarkImage = (req, res, next) => {
    // multer calls back outside the request's async context, which would lose the person's language (see requestLanguage)
    const done = (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return next(new HttpError(413, `Image is larger than ${LANDMARK_BOUNDS.maxImageMb[1]} MB`, { code: "IMAGE_TOO_LARGE", maxImageMb: LANDMARK_BOUNDS.maxImageMb[1] }));
            }
            return next(new HttpError(400, `Upload error: ${err.code}`, { code: "UPLOAD_ERROR" }));
        }
        next(err);
    };
    upload(req, res, AsyncResource.bind(done));
};
