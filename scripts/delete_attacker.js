const mongoose = require('mongoose');
require('dotenv').config({ path: '../server/.env' });

async function deleteAttacker() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        const User = mongoose.model('User', new mongoose.Schema({
            username: String,
            email: String,
            publicKey: String
        }));

        const result = await User.deleteOne({ email: 'attacker@evil.com' });

        if (result.deletedCount > 0) {
            console.log('✅ Deleted old Attacker account');
        } else {
            console.log('ℹ️  No Attacker account found (already deleted or never existed)');
        }

        await mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

deleteAttacker();
