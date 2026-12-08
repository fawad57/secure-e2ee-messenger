const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');

// Report security event
router.post('/event', (req, res) => {
    const { type, details, userId } = req.body;

    logger.warn(`Client Security Event: ${type}`, {
        userId,
        ...details,
        source: 'client'
    });

    res.status(200).json({ status: 'logged' });
});

module.exports = router;
