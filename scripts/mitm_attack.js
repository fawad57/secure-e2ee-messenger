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
        console.log('😈 Starting MITM Attack Simulation...');

        // 1. Register/Login as Attacker
        const attackerUser = {
            username: 'Attacker',
            email: 'attacker@evil.com',
            password: 'password123'
        };

        let token;
        let attackerId;

        try {
            console.log('Logging in...');
            const loginRes = await axios.post(`${API_URL}/auth/login`, {
                email: attackerUser.email,
                password: attackerUser.password
            }, { httpsAgent });
            token = loginRes.data.token;
            attackerId = loginRes.data.user.id;
        } catch (e) {
            console.log('Registering...');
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
            console.error('No victim found. Run the client and register a user first.');
            return;
        }

        console.log(`Targeting victim: ${victim.username} (${victim._id})`);

        // 3. Get attacker's own public key
        const attackerInfo = await axios.get(`${API_URL}/users/${attackerId}`, {
            headers: { Authorization: `Bearer ${token}` },
            httpsAgent
        });
        console.log('Fetched attacker public key');

        // 4. Connect to Socket
        const socket = io(SOCKET_URL, {
            auth: { token },
            rejectUnauthorized: false
        });

        socket.on('connect', () => {
            console.log('Socket connected');

            // 5. Send Malicious Key Exchange with FAKE signature
            const maliciousPayload = {
                step: 'initiate',
                senderId: attackerId,
                receiverId: victim._id,
                senderPublicKey: attackerInfo.data.user.publicKey, // Real public key
                ephemeralPublicKey: '{"kty":"EC","crv":"P-256","x":"fake_x_value","y":"fake_y_value"}', // Fake ephemeral key
                signature: 'ZmFrZXNpZ25hdHVyZQ==' // Fake signature (just "fakesignature" in base64)
            };

            console.log('Sending malicious key exchange with FAKE signature...');
            socket.emit('key-exchange', maliciousPayload);

            console.log('✅ Malicious payload sent.');
            console.log('📋 Expected result: Victim should see "Invalid signature in key exchange" error');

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
