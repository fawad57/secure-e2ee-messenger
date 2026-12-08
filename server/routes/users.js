const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');

// Get all users (for contact list)
router.get('/', authMiddleware, async (req, res) => {
    try {
        const users = await User.find({ _id: { $ne: req.userId } })
            .select('username email publicKey createdAt')
            .limit(100);

        res.json({ users });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// Get user by ID
router.get('/:userId', authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.params.userId)
            .select('username email publicKey');

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({ user });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch user' });
    }
});

// Update public key
router.put('/public-key', authMiddleware, async (req, res) => {
    try {
        const { publicKey } = req.body;

        await User.findByIdAndUpdate(req.userId, { publicKey });

        res.json({ message: 'Public key updated successfully' });
    } catch (error) {
        res.status(500).json({ error: 'Failed to update public key' });
    }
});

module.exports = router;
