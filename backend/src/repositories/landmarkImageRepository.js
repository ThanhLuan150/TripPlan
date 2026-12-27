import createImageBucket from "./imageBucket.js";

// AI-014: landmark photos, in their own GridFS bucket: GET /files/:id cannot reach them.
export default createImageBucket("landmarkImages");
