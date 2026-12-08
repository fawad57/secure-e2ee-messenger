# Quick Start Guide

## Prerequisites Check

Before starting, ensure you have:
- ✅ Node.js v18+ installed
- ✅ MongoDB installed and running (or MongoDB Atlas account)

## Step 1: Start MongoDB

### Option A: Local MongoDB
```bash
# Windows (if MongoDB is installed as a service)
net start MongoDB

# Or start manually
mongod --dbpath C:\data\db
```

### Option B: MongoDB Atlas
Update `server/.env` with your connection string:
```
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/secure-chat
```

## Step 2: Start Backend Server

Open a terminal in the project root:

```bash
cd server
npm start
```

You should see:
```
✅ MongoDB connected
🚀 Server running on http://localhost:5000
```

## Step 3: Start Frontend

Open a **NEW** terminal in the project root:

```bash
cd client
npm run dev
```

You should see:
```
  VITE v5.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173/
```

## Step 4: Test the Application

1. Open your browser to `http://localhost:5173`
2. Click "Register" tab
3. Create two accounts:
   - **User 1**: 
     - Username: `alice`
     - Email: `alice@test.com`
     - Password: `password123`
   - **User 2** (open in incognito/private window):
     - Username: `bob`
     - Email: `bob@test.com`
     - Password: `password123`

4. In Alice's window:
   - Click on "Bob" in the contacts list
   - Wait for "🔒 End-to-End Encrypted" to appear
   - Type a message and send

5. In Bob's window:
   - Click on "Alice" in the contacts list
   - You should see Alice's decrypted message

## Verification Checklist

- [ ] Both users can register successfully
- [ ] Both users can login
- [ ] Key exchange completes (shows "🔒 End-to-End Encrypted")
- [ ] Messages are sent and received
- [ ] Messages are decrypted correctly
- [ ] Sequence numbers increment (check browser console)

## Troubleshooting

### MongoDB Connection Failed
- Ensure MongoDB is running
- Check the connection string in `server/.env`
- Try: `mongodb://127.0.0.1:27017/secure-chat` instead of `localhost`

### Socket.IO Connection Failed
- Check if backend is running on port 5000
- Check browser console for CORS errors
- Ensure frontend is accessing `http://localhost:5173` (not 127.0.0.1)

### Keys Not Generating
- Check browser console for errors
- Ensure you're using a modern browser (Chrome, Firefox, Edge)
- IndexedDB must be enabled

### Messages Not Decrypting
- Ensure key exchange completed successfully
- Check browser console for crypto errors
- Try refreshing and re-establishing the session

## Next Steps

After basic functionality is verified, you can:

1. **Implement File Sharing** (Phase 6)
2. **Add Attack Demonstrations** (Phase 8)
3. **Create Threat Model Documentation** (Phase 7)
4. **Add Wireshark/BurpSuite Testing**

## Development Tips

### View Encrypted Data
Check MongoDB to see that messages are stored encrypted:
```bash
mongosh
use secure-chat
db.messages.find().pretty()
```

You should see `ciphertext` and `iv` fields with Base64 data.

### View Browser Storage
1. Open DevTools (F12)
2. Go to "Application" tab
3. Check "IndexedDB" → "SecureChatDB"
4. You should see stored keys

### View Security Logs
Check `server/logs/security.log` for all security events.
