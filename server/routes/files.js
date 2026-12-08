const express = require('express');
const router = express.Router();
const File = require('../models/File');
const { authMiddleware } = require('../middleware/auth');
const logger = require('../utils/logger');

// Upload encrypted file
router.post('/upload', authMiddleware, async (req, res) => {
    try {
        const { receiverId, filename, encryptedData, iv, size, mimeType } = req.body;

        if (!receiverId || !filename || !encryptedData || !iv) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        // Check document size (MongoDB has 16MB limit, base64 adds ~33% overhead)
        // Estimate total document size
        const estimatedSize = encryptedData.length + filename.length + 1000; // +1000 for other fields
        const MAX_DOC_SIZE = 10 * 1024 * 1024; // 10MB to be safe

        if (estimatedSize > MAX_DOC_SIZE) {
            logger.warn('File too large for storage', {
                size: estimatedSize,
                maxSize: MAX_DOC_SIZE
            });
            return res.status(413).json({
                error: 'File too large',
                message: 'Encrypted file exceeds maximum storage size. Please use a smaller file.'
            });
        }

        const file = new File({
            senderId: req.userId,
            receiverId,
            filename,
            encryptedData,
            iv,
            size,
            mimeType,
            timestamp: Date.now()
        });

        await file.save();

        logger.info('Encrypted file uploaded', {
            fileId: file._id,
            senderId: req.userId,
            receiverId,
            filename,
            size
        });

        // Emit real-time event to receiver
        const io = req.app.get('io');
        if (io) {
            io.to(receiverId).emit('encrypted-file', {
                _id: file._id,
                senderId: req.userId,
                receiverId,
                filename,
                encryptedData,
                iv,
                size,
                mimeType,
                timestamp: file.timestamp
            });
        }

        res.status(201).json({
            message: 'File uploaded successfully',
            fileId: file._id
        });
    } catch (error) {
        logger.error('File upload error', {
            error: error.message,
            stack: error.stack,
            name: error.name
        });
        console.error('❌ File upload failed:', error);
        res.status(500).json({ error: 'File upload failed', details: error.message });
    }
});

// Download encrypted file
router.get('/:fileId', authMiddleware, async (req, res) => {
    try {
        const file = await File.findById(req.params.fileId);

        if (!file) {
            return res.status(404).json({ error: 'File not found' });
        }

        // Check authorization
        if (file.senderId.toString() !== req.userId && file.receiverId.toString() !== req.userId) {
            logger.warn('Unauthorized file access attempt', {
                fileId: file._id,
                userId: req.userId
            });
            return res.status(403).json({ error: 'Unauthorized' });
        }

        logger.info('File downloaded', {
            fileId: file._id,
            userId: req.userId
        });

        res.json({ file });
    } catch (error) {
        logger.error('File download error', { error: error.message });
        res.status(500).json({ error: 'File download failed' });
    }
});

// Get files for a conversation
router.get('/conversation/:otherUserId', authMiddleware, async (req, res) => {
    try {
        const { otherUserId } = req.params;
        const userId = req.userId;

        const files = await File.find({
            $or: [
                { senderId: userId, receiverId: otherUserId },
                { senderId: otherUserId, receiverId: userId }
            ]
        })
            .select('-encryptedData') // Don't send file data in list
            .sort({ timestamp: -1 })
            .limit(50);

        res.json({ files });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch files' });
    }
});

module.exports = router;
