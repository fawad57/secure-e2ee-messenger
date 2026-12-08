import axios from 'axios';

const API_BASE_URL = 'https://localhost:5000/api';

class ApiClient {
    constructor() {
        this.client = axios.create({
            baseURL: API_BASE_URL,
            headers: {
                'Content-Type': 'application/json'
            }
        });

        // Add auth token to requests
        this.client.interceptors.request.use(config => {
            const token = localStorage.getItem('authToken');
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
            return config;
        });
    }

    // Auth endpoints
    async register(username, email, password, publicKey) {
        const response = await this.client.post('/auth/register', {
            username,
            email,
            password,
            publicKey
        });
        return response.data;
    }

    async login(email, password) {
        const response = await this.client.post('/auth/login', {
            email,
            password
        });
        return response.data;
    }

    // User endpoints
    async getUsers() {
        const response = await this.client.get('/users');
        return response.data;
    }

    async getUser(userId) {
        const response = await this.client.get(`/users/${userId}`);
        return response.data;
    }

    async updatePublicKey(publicKey) {
        const response = await this.client.put('/users/public-key', { publicKey });
        return response.data;
    }

    // Message endpoints
    async getMessages(otherUserId) {
        const response = await this.client.get(`/messages/${otherUserId}`);
        return response.data;
    }

    async clearConversation(otherUserId) {
        const response = await this.client.delete(`/messages/${otherUserId}`);
        return response.data;
    }

    // File endpoints
    async uploadFile(receiverId, filename, encryptedData, iv, size, mimeType) {
        const response = await this.client.post('/files/upload', {
            receiverId,
            filename,
            encryptedData,
            iv,
            size,
            mimeType
        });
        return response.data;
    }

    async downloadFile(fileId) {
        const response = await this.client.get(`/files/${fileId}`);
        return response.data;
    }

    async getConversationFiles(otherUserId) {
        const response = await this.client.get(`/files/conversation/${otherUserId}`);
        return response.data;
    }

    // Security reporting
    async reportSecurityEvent(type, details) {
        try {
            await this.client.post('/security/event', { type, details });
        } catch (error) {
            console.error('Failed to report security event:', error);
        }
    }
}

export default new ApiClient();
