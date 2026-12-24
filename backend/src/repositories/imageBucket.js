import mongoose from "mongoose";

// One GridFS bucket of pictures, in the same Atlas database as the rest of the data.
const toId = (id) => (mongoose.isValidObjectId(id) ? new mongoose.Types.ObjectId(String(id)) : null);

const createImageBucket = (bucketName) => {
    const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName });

    const save = (buffer, { filename, contentType, metadata }) =>
        new Promise((resolve, reject) => {
            const stream = bucket().openUploadStream(filename, { contentType, metadata });
            stream.once("error", reject);
            stream.once("finish", () => resolve(stream.id));
            stream.end(buffer);
        });

    // File document ({ _id, length, contentType, metadata, ... }) or null
    const findById = async (id) => {
        const _id = toId(id);
        return _id ? (await bucket().find({ _id }).limit(1).toArray())[0] ?? null : null;
    };

    const openDownloadStream = (id) => bucket().openDownloadStream(toId(id));

    const remove = async (id) => {
        const _id = toId(id);
        if (_id) {
            await bucket().delete(_id);
        }
    };

    return { save, findById, openDownloadStream, remove };
};

export default createImageBucket;
