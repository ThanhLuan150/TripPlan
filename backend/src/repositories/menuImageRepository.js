import createImageBucket from "./imageBucket.js";

// AI-010: menu photos, in their own GridFS bucket: GET /files/:id cannot reach them.
export default createImageBucket("menuImages");
