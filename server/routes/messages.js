const express = require('express');
const router = express.Router();
const Message = require('../models/Message');
const { authMiddleware } = require('../middleware/auth');

// Get messages between two users
router.get('/:otherUserId', authMiddleware, async (req, res) => {
    try {
        const { otherUserId } = req.params;
        const userId = req.userId;

        const messages = await Message.find({
            $or: [
                { senderId: userId, receiverId: otherUserId },
                { senderId: otherUserId, receiverId: userId }
            ]
        })
            .sort({ timestamp: 1 })
            .limit(100);

        res.json({ messages });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch messages' });
    }
});

// Clear conversation
router.delete('/:otherUserId', authMiddleware, async (req, res) => {
    try {
        const { otherUserId } = req.params;
        const userId = req.userId;

        console.log(`🗑️ Clearing chat between ${userId} and ${otherUserId}`);

        const result = await Message.deleteMany({
            $or: [
                { senderId: userId, receiverId: otherUserId },
                { senderId: otherUserId, receiverId: userId }
            ]
        });

        console.log(`✅ Deleted ${result.deletedCount} messages`);

        res.json({ message: 'Conversation cleared', deletedCount: result.deletedCount });
    } catch (error) {
        console.error('❌ Error clearing chat:', error);
        res.status(500).json({ error: 'Failed to clear conversation' });
    }
});

module.exports = router;
