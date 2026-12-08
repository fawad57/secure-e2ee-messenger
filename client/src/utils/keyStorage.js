// IndexedDB wrapper for secure key storage
import { openDB } from 'idb';

const DB_NAME = 'SecureChatDB';
const DB_VERSION = 1;

class KeyStorage {
    constructor() {
        this.db = null;
    }

    async init() {
        this.db = await openDB(DB_NAME, DB_VERSION, {
            upgrade(db) {
                // Store for identity keys (long-term)
                if (!db.objectStoreNames.contains('identityKeys')) {
                    db.createObjectStore('identityKeys');
                }

                // Store for session keys (ephemeral)
                if (!db.objectStoreNames.contains('sessionKeys')) {
                    db.createObjectStore('sessionKeys');
                }

                // Store for user metadata
                if (!db.objectStoreNames.contains('metadata')) {
                    db.createObjectStore('metadata');
                }
            }
        });
    }

    // Store identity key pair
    async storeIdentityKeys(ecdhKeyPair, ecdsaKeyPair) {
        await this.db.put('identityKeys', ecdhKeyPair.privateKey, 'ecdh-private');
        await this.db.put('identityKeys', ecdhKeyPair.publicKey, 'ecdh-public');
        await this.db.put('identityKeys', ecdsaKeyPair.privateKey, 'ecdsa-private');
        await this.db.put('identityKeys', ecdsaKeyPair.publicKey, 'ecdsa-public');
    }

    // Get identity keys
    async getIdentityKeys() {
        return {
            ecdh: {
                privateKey: await this.db.get('identityKeys', 'ecdh-private'),
                publicKey: await this.db.get('identityKeys', 'ecdh-public')
            },
            ecdsa: {
                privateKey: await this.db.get('identityKeys', 'ecdsa-private'),
                publicKey: await this.db.get('identityKeys', 'ecdsa-public')
            }
        };
    }

    // Store session key for a specific user
    async storeSessionKey(userId, sessionKey, outboundSeq = 0, inboundSeq = 0) {
        await this.db.put('sessionKeys', {
            key: sessionKey,
            outboundSeq,  // Sequence for messages YOU send
            inboundSeq,   // Sequence for messages YOU receive
            timestamp: Date.now(),
            expiresAt: Date.now() + (24 * 60 * 60 * 1000) // 24 hours
        }, userId);
    }

    // Get session key for a specific user
    async getSessionKey(userId) {
        return await this.db.get('sessionKeys', userId);
    }

    // Delete session key
    async deleteSessionKey(userId) {
        await this.db.delete('sessionKeys', userId);
    }

    // Store metadata
    async storeMetadata(key, value) {
        await this.db.put('metadata', value, key);
    }

    // Get metadata
    async getMetadata(key) {
        return await this.db.get('metadata', key);
    }

    // Clear all data (logout)
    async clearAll() {
        const tx = this.db.transaction(['identityKeys', 'sessionKeys', 'metadata'], 'readwrite');
        await Promise.all([
            tx.objectStore('identityKeys').clear(),
            tx.objectStore('sessionKeys').clear(),
            tx.objectStore('metadata').clear()
        ]);
    }
}

export default new KeyStorage();
