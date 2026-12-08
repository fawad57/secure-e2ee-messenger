const mongoose = require('mongoose');
require('dotenv').config();

async function dropProblematicIndexes() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        const db = mongoose.connection.db;
        const filesCollection = db.collection('files');

        // Get all indexes
        const indexes = await filesCollection.indexes();
        console.log('Current indexes:', JSON.stringify(indexes, null, 2));

        // Drop any index that contains 'fileId'
        for (const index of indexes) {
            if (index.name.includes('fileId') && index.name !== '_id_') {
                console.log(`Dropping index: ${index.name}`);
                await filesCollection.dropIndex(index.name);
                console.log(`✅ Dropped index: ${index.name}`);
            }
        }

        console.log('✅ Done!');
        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

dropProblematicIndexes();
