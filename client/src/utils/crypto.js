// Crypto utilities using Web Crypto API

class CryptoManager {
    constructor() {
        this.crypto = window.crypto.subtle;
    }

    // Generate ECDH key pair for key exchange
    async generateECDHKeyPair() {
        const keyPair = await this.crypto.generateKey(
            {
                name: 'ECDH',
                namedCurve: 'P-256'
            },
            true, // extractable
            ['deriveKey', 'deriveBits']
        );
        return keyPair;
    }

    // Generate ECDSA key pair for signing
    async generateECDSAKeyPair() {
        const keyPair = await this.crypto.generateKey(
            {
                name: 'ECDSA',
                namedCurve: 'P-256'
            },
            true, // extractable for public key
            ['sign', 'verify']
        );
        return keyPair;
    }

    // Export public key to JWK format
    async exportPublicKey(publicKey) {
        const jwk = await this.crypto.exportKey('jwk', publicKey);
        return JSON.stringify(jwk);
    }

    // Import public key from JWK format
    async importPublicKey(jwkString, algorithm) {
        const jwk = JSON.parse(jwkString);
        const key = await this.crypto.importKey(
            'jwk',
            jwk,
            algorithm,
            true,
            algorithm.name === 'ECDH' ? [] : ['verify']
        );
        return key;
    }

    // Derive shared secret using ECDH
    async deriveSharedSecret(privateKey, publicKey) {
        const sharedSecret = await this.crypto.deriveBits(
            {
                name: 'ECDH',
                public: publicKey
            },
            privateKey,
            256
        );
        return sharedSecret;
    }

    // Derive AES-GCM key from shared secret using HKDF
    async deriveAESKey(sharedSecret, salt = new Uint8Array(16)) {
        // Import shared secret as raw key material
        const keyMaterial = await this.crypto.importKey(
            'raw',
            sharedSecret,
            'HKDF',
            false,
            ['deriveKey']
        );

        // Derive AES-GCM key
        const aesKey = await this.crypto.deriveKey(
            {
                name: 'HKDF',
                hash: 'SHA-256',
                salt: salt,
                info: new TextEncoder().encode('session-key')
            },
            keyMaterial,
            {
                name: 'AES-GCM',
                length: 256
            },
            false, // not extractable
            ['encrypt', 'decrypt']
        );

        return aesKey;
    }

    // Sign data with ECDSA
    async sign(privateKey, data) {
        const signature = await this.crypto.sign(
            {
                name: 'ECDSA',
                hash: 'SHA-256'
            },
            privateKey,
            typeof data === 'string' ? new TextEncoder().encode(data) : data
        );
        return signature;
    }

    // Verify signature with ECDSA
    async verify(publicKey, signature, data) {
        const isValid = await this.crypto.verify(
            {
                name: 'ECDSA',
                hash: 'SHA-256'
            },
            publicKey,
            signature,
            typeof data === 'string' ? new TextEncoder().encode(data) : data
        );
        return isValid;
    }

    // Encrypt message with AES-GCM
    async encryptMessage(aesKey, plaintext) {
        const iv = window.crypto.getRandomValues(new Uint8Array(12));
        const encodedText = new TextEncoder().encode(plaintext);

        const ciphertext = await this.crypto.encrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            aesKey,
            encodedText
        );

        return {
            ciphertext: this.arrayBufferToBase64(ciphertext),
            iv: this.arrayBufferToBase64(iv)
        };
    }

    // Decrypt message with AES-GCM
    async decryptMessage(aesKey, ciphertextBase64, ivBase64) {
        const ciphertext = this.base64ToArrayBuffer(ciphertextBase64);
        const iv = this.base64ToArrayBuffer(ivBase64);

        const decrypted = await this.crypto.decrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            aesKey,
            ciphertext
        );

        return new TextDecoder().decode(decrypted);
    }

    // Encrypt file with AES-GCM
    async encryptFile(aesKey, fileArrayBuffer) {
        const iv = window.crypto.getRandomValues(new Uint8Array(12));

        const ciphertext = await this.crypto.encrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            aesKey,
            fileArrayBuffer
        );

        return {
            ciphertext: this.arrayBufferToBase64(ciphertext),
            iv: this.arrayBufferToBase64(iv)
        };
    }

    // Decrypt file with AES-GCM
    async decryptFile(aesKey, ciphertextBase64, ivBase64) {
        const ciphertext = this.base64ToArrayBuffer(ciphertextBase64);
        const iv = this.base64ToArrayBuffer(ivBase64);

        const decrypted = await this.crypto.decrypt(
            {
                name: 'AES-GCM',
                iv: iv
            },
            aesKey,
            ciphertext
        );

        return decrypted;
    }

    // Utility: ArrayBuffer to Base64
    arrayBufferToBase64(buffer) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return window.btoa(binary);
    }

    // Utility: Base64 to ArrayBuffer
    base64ToArrayBuffer(base64) {
        const binary = window.atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes.buffer;
    }

    // Generate random nonce
    generateNonce() {
        return this.arrayBufferToBase64(window.crypto.getRandomValues(new Uint8Array(16)));
    }
}

export default new CryptoManager();
