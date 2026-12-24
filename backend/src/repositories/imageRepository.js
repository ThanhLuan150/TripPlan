import createImageBucket from "./imageBucket.js";

// The public pictures (GET /files/:id). Private ones have their own bucket (see menuImageRepository).
export default createImageBucket("images");
