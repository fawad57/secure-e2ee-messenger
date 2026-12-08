const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const Message = require('../models/Message');
const File = require('../models/File');

async function resetDb() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        // Clear messages
        const msgResult = await Message.deleteMany({});
        console.log(`Deleted ${msgResult.deletedCount} messages`);

        // Clear files
        const fileResult = await File.deleteMany({});
        console.log(`Deleted ${fileResult.deletedCount} files`);

        console.log('✅ Database reset successfully');
        process.exit(0);
    } catch (error) {
        console.error('Error resetting database:', error);
        process.exit(1);
    }
}

resetDb();
