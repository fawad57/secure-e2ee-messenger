# Secure Communication System (E2EE)

End-to-End Encrypted messaging and file sharing system built with React and Node.js.

## Features

- 🔐 End-to-End Encryption (E2EE)
- 🔑 Custom Key Exchange Protocol (Signed Ephemeral ECDH)
- 💬 Real-time Encrypted Messaging
- 📁 Encrypted File Sharing
- 🛡️ Replay Attack Protection
- 🔒 Secure Key Storage (IndexedDB)
- 📊 Security Logging

## Tech Stack

### Frontend
- React.js (Vite)
- Web Crypto API (SubtleCrypto)
- IndexedDB (via idb)
- Socket.IO Client
- TailwindCSS

### Backend
- Node.js + Express
- MongoDB
- Socket.IO
- Argon2 (Password Hashing)
- Winston (Logging)

## Cryptographic Algorithms

- **Asymmetric**: ECDH (P-256) for Key Exchange, ECDSA (P-256) for Signatures
- **Symmetric**: AES-GCM (256-bit) for Messages and Files
- **KDF**: HKDF-SHA256 for Session Key Derivation
- **Hashing**: SHA-256

## Setup Instructions

### Prerequisites
- Node.js (v18+)
- MongoDB (running locally or cloud)

### Backend Setup

1. Navigate to server directory:
```bash
cd server
```

2. Install dependencies (already done):
```bash
npm install
```

3. Configure environment variables:
Edit `.env` file and update MongoDB URI if needed.

4. Start the server:
```bash
npm start
```

Server will run on `http://localhost:5000`

### Frontend Setup

1. Navigate to client directory:
```bash
cd client
```

2. Install dependencies (already done):
```bash
npm install
```

3. Start the development server:
```bash
npm run dev
```

Client will run on `http://localhost:5173`

## Usage

1. Open `http://localhost:5173` in your browser
2. Register a new account (keys will be generated automatically)
3. Login with your credentials
4. Select a contact to start chatting
5. Messages are automatically encrypted end-to-end

## Security Features

### Key Exchange Protocol
1. Alice generates ephemeral ECDH key pair
2. Alice signs ephemeral public key with her identity ECDSA key
3. Bob verifies signature and generates his ephemeral key pair
4. Both derive shared secret using ECDH
5. Session key derived using HKDF

### Replay Protection
- Sequence numbers for each message
- Timestamp validation
- Nonce generation

### Secure Storage
- Private keys stored in IndexedDB (never sent to server)
- Session keys stored per conversation
- Automatic key cleanup on logout

## Project Structure

```
/client
  /src
    /components    - React components
    /contexts      - Auth context
    /pages         - Login, Chat pages
    /utils         - Crypto, API, Storage utilities
    
/server
  /models          - MongoDB models
  /routes          - API routes
  /middleware      - Auth middleware
  /logs            - Security logs
  server.js        - Main server file
```

## Security Logging

All security events are logged:
- Authentication attempts
- Key exchange events
- Message encryption/decryption
- Failed operations
- Replay attack detection

Logs are stored in `server/logs/`

## License

MIT
