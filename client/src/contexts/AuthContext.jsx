import React, { createContext, useContext, useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import api from '../utils/api';
import keyStorage from '../utils/keyStorage';
import crypto from '../utils/crypto';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [socket, setSocket] = useState(null);

    useEffect(() => {
        // Check if user is logged in
        const token = localStorage.getItem('authToken');
        const userData = localStorage.getItem('userData');

        if (token && userData) {
            setUser(JSON.parse(userData));
            initializeSocket(JSON.parse(userData).id);
        }

        setLoading(false);
    }, []);

    const initializeSocket = (userId) => {
        const newSocket = io('https://localhost:5000', {
            rejectUnauthorized: false // Accept self-signed certificates
        });
        newSocket.on('connect', () => {
            console.log('Socket connected');
            newSocket.emit('join', userId);
        });
        setSocket(newSocket);
    };

    const register = async (username, email, password) => {
        try {
            // Initialize key storage
            await keyStorage.init();

            // Generate identity keys
            const ecdhKeyPair = await crypto.generateECDHKeyPair();
            const ecdsaKeyPair = await crypto.generateECDSAKeyPair();

            // Store private keys locally
            await keyStorage.storeIdentityKeys(ecdhKeyPair, ecdsaKeyPair);

            // Export public keys
            const ecdhPublicJWK = await crypto.exportPublicKey(ecdhKeyPair.publicKey);
            const ecdsaPublicJWK = await crypto.exportPublicKey(ecdsaKeyPair.publicKey);

            const publicKey = JSON.stringify({
                ecdh: ecdhPublicJWK,
                ecdsa: ecdsaPublicJWK
            });

            // Register with server
            const response = await api.register(username, email, password, publicKey);

            localStorage.setItem('authToken', response.token);
            localStorage.setItem('userData', JSON.stringify(response.user));

            setUser(response.user);
            initializeSocket(response.user.id);

            return { success: true };
        } catch (error) {
            return { success: false, error: error.response?.data?.error || 'Registration failed' };
        }
    };

    const login = async (email, password) => {
        try {
            await keyStorage.init();

            const response = await api.login(email, password);

            localStorage.setItem('authToken', response.token);
            localStorage.setItem('userData', JSON.stringify(response.user));

            setUser(response.user);
            initializeSocket(response.user.id);

            // Check if identity keys exist in IndexedDB
            const identityKeys = await keyStorage.getIdentityKeys();
            if (!identityKeys.ecdsa.privateKey || !identityKeys.ecdh.privateKey) {
                console.log('Identity keys not found in IndexedDB. Generating new keys...');

                // Generate new identity keys
                const ecdhKeyPair = await crypto.generateECDHKeyPair();
                const ecdsaKeyPair = await crypto.generateECDSAKeyPair();

                // Store private keys locally
                await keyStorage.storeIdentityKeys(ecdhKeyPair, ecdsaKeyPair);

                // Export and update public keys on server
                const ecdhPublicJWK = await crypto.exportPublicKey(ecdhKeyPair.publicKey);
                const ecdsaPublicJWK = await crypto.exportPublicKey(ecdsaKeyPair.publicKey);

                const publicKey = JSON.stringify({
                    ecdh: ecdhPublicJWK,
                    ecdsa: ecdsaPublicJWK
                });

                // Update public key on server
                await api.updatePublicKey(publicKey);
            }

            return { success: true };
        } catch (error) {
            return { success: false, error: error.response?.data?.error || 'Login failed' };
        }
    };

    const logout = async () => {
        localStorage.removeItem('authToken');
        localStorage.removeItem('userData');
        await keyStorage.clearAll();

        if (socket) {
            socket.disconnect();
        }

        setUser(null);
        setSocket(null);
    };

    return (
        <AuthContext.Provider value={{ user, loading, socket, register, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};
