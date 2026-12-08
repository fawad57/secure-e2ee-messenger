const express = require('express');
const router = express.Router();
const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const logger = require('../utils/logger');

// Register
router.post('/register', async (req, res) => {
    try {
        const { username, email, password, publicKey } = req.body;

        // Validation
        if (!username || !email || !password) {
            logger.warn('Registration attempt with missing fields', { username, email });
            return res.status(400).json({ error: 'All fields are required' });
        }

        // Check if user exists
        const existingUser = await User.findOne({ $or: [{ email }, { username }] });
        if (existingUser) {
            logger.warn('Registration attempt with existing credentials', { username, email });
            return res.status(409).json({ error: 'User already exists' });
        }

        // Hash password with Argon2
        const passwordHash = await argon2.hash(password);

        // Create user
        const user = new User({
            username,
            email,
            passwordHash,
            publicKey: publicKey || null
        });

        await user.save();

        logger.info('User registered successfully', { userId: user._id, username });

        // Generate JWT
        const token = jwt.sign(
            { userId: user._id, username: user.username },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.status(201).json({
            message: 'User registered successfully',
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email
            }
        });
    } catch (error) {
        logger.error('Registration error', { error: error.message });
        res.status(500).json({ error: 'Registration failed' });
    }
});

// Login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            logger.warn('Login attempt with missing credentials');
            return res.status(400).json({ error: 'Email and password are required' });
        }

        // Find user
        const user = await User.findOne({ email });
        if (!user) {
            logger.warn('Login attempt with non-existent email', { email });
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Verify password
        const isValid = await argon2.verify(user.passwordHash, password);
        if (!isValid) {
            logger.warn('Login attempt with incorrect password', { userId: user._id });
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        logger.info('User logged in successfully', { userId: user._id, username: user.username });

        // Generate JWT
        const token = jwt.sign(
            { userId: user._id, username: user.username },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                publicKey: user.publicKey
            }
        });
    } catch (error) {
        logger.error('Login error', { error: error.message });
        res.status(500).json({ error: 'Login failed' });
    }
});

module.exports = router;
