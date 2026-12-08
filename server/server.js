const express = require('express');
const https = require('https');
const fs = require('fs');
const path = require('path');
const socketIO = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const winston = require('winston');

dotenv.config();

const logger = require('./utils/logger');

const app = express();

// Load SSL certificates
const sslOptions = {
    key: fs.readFileSync(path.join(__dirname, 'certs', 'key.pem')),
    cert: fs.readFileSync(path.join(__dirname, 'certs', 'cert.pem'))
};

const server = https.createServer(sslOptions, app);
const io = socketIO(server, {
    cors: {
        origin: 'https://localhost:5173',
        methods: ['GET', 'POST'],
        credentials: true
    }
});

// Make io accessible to routes
app.set('io', io);

// Middleware
app.use(helmet());
app.use(cors({
    origin: 'https://localhost:5173',
    credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
        logger.info('MongoDB connected successfully');
        console.log('✅ MongoDB connected');
    })
    .catch(err => {
        logger.error('MongoDB connection error', { error: err.message });
        console.error('❌ MongoDB connection failed:', err.message);
    });

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const messageRoutes = require('./routes/messages');
const fileRoutes = require('./routes/files');
const securityRoutes = require('./routes/security');

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/security', securityRoutes);

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Socket.IO for real-time messaging
io.on('connection', (socket) => {
    logger.info('Client connected', { socketId: socket.id });
    console.log('🔌 Client connected:', socket.id);

    socket.on('join', (userId) => {
        socket.join(userId);
        logger.info('User joined room', { userId, socketId: socket.id });
    });

    socket.on('encrypted-message', async (data) => {
        try {
            logger.info('Encrypted message received', {
                from: data.senderId,
                to: data.receiverId,
                timestamp: data.timestamp
            });

            // Relay encrypted message to receiver
            io.to(data.receiverId).emit('encrypted-message', data);

            // Store encrypted message in database
            const Message = require('./models/Message');
            await Message.create({
                senderId: data.senderId,
                receiverId: data.receiverId,
                ciphertext: data.ciphertext,
                iv: data.iv,
                timestamp: data.timestamp,
                sequenceNumber: data.sequenceNumber,
                nonce: data.nonce
            });
        } catch (error) {
            logger.error('Message relay error', { error: error.message });
        }
    });

    socket.on('key-exchange', (data) => {
        logger.info('Key exchange message', {
            from: data.senderId,
            to: data.receiverId,
            step: data.step
        });
        io.to(data.receiverId).emit('key-exchange', data);
    });

    socket.on('disconnect', () => {
        logger.info('Client disconnected', { socketId: socket.id });
        console.log('🔌 Client disconnected:', socket.id);
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    logger.error('Server error', {
        error: err.message,
        stack: err.stack,
        path: req.path
    });
    res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    logger.info(`Server started on port ${PORT} with HTTPS`);
    console.log(`🚀 Server running on https://localhost:${PORT}`);
    console.log(`⚠️  Using self-signed certificate - browsers will show security warning`);
});

module.exports = { app, io };
