const io = require('socket.io-client');
const axios = require('axios');
const https = require('https');

// Use HTTPS URLs
const API_URL = 'https://localhost:5000/api';
const SOCKET_URL = 'https://localhost:5000';

// Bypass self-signed certificate verification
const httpsAgent = new https.Agent({
    rejectUnauthorized: false
});

async function runAttack() {
    try {
        console.log('🔁 Starting Replay Attack Simulation...');

        // 1. Register/Login as Attacker
        const attackerUser = {
            username: 'Attacker',
            email: 'attacker@evil.com',
            password: 'password123'
        };

        let token;
        let attackerId;

        try {
            const loginRes = await axios.post(`${API_URL}/auth/login`, {
                email: attackerUser.email,
                password: attackerUser.password
            }, { httpsAgent });
            token = loginRes.data.token;
            attackerId = loginRes.data.user.id;
        } catch (e) {
            const regRes = await axios.post(`${API_URL}/auth/register`, attackerUser, { httpsAgent });
            token = regRes.data.token;
            attackerId = regRes.data.user.id;
        }

        console.log(`Logged in as Attacker (${attackerId})`);

        // 2. Get Victim
        const usersRes = await axios.get(`${API_URL}/users`, {
            headers: { Authorization: `Bearer ${token}` },
            httpsAgent
        });
        const victim = usersRes.data.users.find(u => u._id !== attackerId);

        if (!victim) {
            console.error('No victim found.');
            return;
        }

        console.log(`Targeting victim: ${victim.username} (${victim._id})`);

        // 3. Connect to Socket
        const socket = io(SOCKET_URL, {
            auth: { token },
            rejectUnauthorized: false
        });

        socket.on('connect', () => {
            console.log('Socket connected');

            // 4. Send Replayed Message
            // We assume the victim has a session with us (or we are replaying a message from someone else if we could spoof senderId, but we can't easily spoof senderId without hacking server).
            // However, we can replay OUR OWN message with an old sequence number.

            const replayPayload = {
                senderId: attackerId,
                receiverId: victim._id,
                ciphertext: '...captured_ciphertext...',
                iv: '...captured_iv...',
                timestamp: Date.now() - 10000, // Old timestamp
                sequenceNumber: 0 // Force low sequence number
            };

            console.log('Sending replayed message (Seq: 0)...');
            socket.emit('encrypted-message', replayPayload);

            console.log('Replay payload sent. Check victim client console for "Replay attack detected!" warning.');

            setTimeout(() => {
                socket.disconnect();
                process.exit(0);
            }, 2000);
        });

    } catch (error) {
        console.error('Attack failed:', error.message);
    }
}

runAttack();
