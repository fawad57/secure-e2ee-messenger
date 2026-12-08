const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema({
    senderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    receiverId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    filename: {
        type: String,
        required: true
    },
    encryptedData: {
        type: String, // Base64 encoded encrypted file
        required: true
    },
    iv: {
        type: String,
        required: true
    },
    size: {
        type: Number,
        required: true
    },
    mimeType: {
        type: String
    },
    timestamp: {
        type: Number,
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

fileSchema.index({ senderId: 1, receiverId: 1, timestamp: -1 });

module.exports = mongoose.model('File', fileSchema);
