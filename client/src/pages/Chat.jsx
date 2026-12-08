import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../utils/api';
import crypto from '../utils/crypto';
import keyStorage from '../utils/keyStorage';
import toast from 'react-hot-toast';

const Chat = () => {
    const { user, socket, logout } = useAuth();
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [messages, setMessages] = useState([]);
    const [messageInput, setMessageInput] = useState('');
    const [sessionKey, setSessionKey] = useState(null);
    const [outboundSeq, setOutboundSeq] = useState(0);
    const [isUploading, setIsUploading] = useState(false);
    const [usedNonces, setUsedNonces] = useState(new Set());
    const messagesEndRef = useRef(null);
    const fileInputRef = useRef(null);
    const selectedUserRef = useRef(null);

    useEffect(() => {
        loadUsers();
    }, []);

    // Socket listeners are set up after handlers are defined below

    useEffect(() => {
        selectedUserRef.current = selectedUser;
        if (selectedUser) {
            loadMessages();
            initializeSession();
        }
    }, [selectedUser]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const loadUsers = async () => {
        try {
            const response = await api.getUsers();
            setUsers(response.users);
        } catch (error) {
            console.error('Failed to load users:', error);
        }
    };

    const loadMessages = async () => {
        try {
            const [msgsResponse, filesResponse] = await Promise.all([
                api.getMessages(selectedUser._id),
                api.getConversationFiles(selectedUser._id)
            ]);

            let allItems = [];

            // Process files
            const files = filesResponse.files.map(f => ({
                ...f,
                type: 'file',
                decrypted: false // Files are decrypted on demand
            }));

            // Decrypt messages
            const sessionData = await keyStorage.getSessionKey(selectedUser._id);
            if (sessionData && sessionData.key) {
                const decryptedMessages = await Promise.all(
                    msgsResponse.messages.map(async (msg) => {
                        try {
                            const plaintext = await crypto.decryptMessage(
                                sessionData.key,
                                msg.ciphertext,
                                msg.iv
                            );
                            return { ...msg, plaintext, decrypted: true, type: 'text' };
                        } catch (error) {
                            // Filter out messages that failed decryption
                            return null;
                        }
                    })
                );

                // Remove nulls (failed decryptions)
                const validMessages = decryptedMessages.filter(msg => msg !== null);

                allItems = [...validMessages, ...files].sort((a, b) => a.timestamp - b.timestamp);
                setMessages(allItems);
                setOutboundSeq(sessionData.outboundSeq || 0);
            } else {
                // If no session key, just show files (encrypted) and undecrypted messages
                const undecryptedMessages = msgsResponse.messages.map(msg => ({
                    ...msg,
                    plaintext: '🔒 Encrypted message',
                    decrypted: false,
                    type: 'text'
                }));
                allItems = [...undecryptedMessages, ...files].sort((a, b) => a.timestamp - b.timestamp);
                setMessages(allItems);
            }
        } catch (error) {
            console.error('Failed to load messages:', error);
        }
    };

    const initializeSession = async () => {
        try {
            await keyStorage.init();

            // Check if session key exists and is valid
            const sessionData = await keyStorage.getSessionKey(selectedUser._id);

            if (sessionData && sessionData.key) {
                // Check expiry
                if (sessionData.expiresAt && Date.now() > sessionData.expiresAt) {
                    console.log('Session expired, re-initiating key exchange');
                    toast('Session expired. Re-establishing secure connection...', { icon: '🔄' });
                    await initiateKeyExchange();
                } else {
                    setSessionKey(sessionData.key);
                    setOutboundSeq(sessionData.outboundSeq || 0);
                }
            } else {
                // Initiate key exchange
                await initiateKeyExchange();
            }
        } catch (error) {
            console.error('Session initialization failed:', error);
        }
    };

    const initiateKeyExchange = async () => {
        try {
            // Generate ephemeral key pair
            const ephemeralKeyPair = await crypto.generateECDHKeyPair();

            // Get identity keys
            const identityKeys = await keyStorage.getIdentityKeys();

            // Check if keys exist
            if (!identityKeys.ecdsa.privateKey) {
                console.error('ECDSA private key not found. Keys may not have been generated during registration.');
                console.log('Regenerating identity keys...');

                // Regenerate keys
                const ecdhKeyPair = await crypto.generateECDHKeyPair();
                const ecdsaKeyPair = await crypto.generateECDSAKeyPair();
                await keyStorage.storeIdentityKeys(ecdhKeyPair, ecdsaKeyPair);

                // Get them again
                const newIdentityKeys = await keyStorage.getIdentityKeys();

                // Export ephemeral public key
                const ephemeralPublicJWK = await crypto.exportPublicKey(ephemeralKeyPair.publicKey);

                // Sign ephemeral public key
                const signature = await crypto.sign(newIdentityKeys.ecdsa.privateKey, ephemeralPublicJWK);

                // Send to peer
                socket.emit('key-exchange', {
                    step: 'initiate',
                    senderId: user.id,
                    receiverId: selectedUser._id,
                    ephemeralPublicKey: ephemeralPublicJWK,
                    signature: crypto.arrayBufferToBase64(signature)
                });

                // Store ephemeral private key temporarily
                await keyStorage.storeMetadata(`ephemeral-${selectedUser._id}`, ephemeralKeyPair.privateKey);
                return;
            }

            // Export ephemeral public key
            const ephemeralPublicJWK = await crypto.exportPublicKey(ephemeralKeyPair.publicKey);

            // Sign ephemeral public key
            const signature = await crypto.sign(identityKeys.ecdsa.privateKey, ephemeralPublicJWK);

            // Send to peer
            socket.emit('key-exchange', {
                step: 'initiate',
                senderId: user.id,
                receiverId: selectedUser._id,
                ephemeralPublicKey: ephemeralPublicJWK,
                signature: crypto.arrayBufferToBase64(signature)
            });

            // Store ephemeral private key temporarily
            await keyStorage.storeMetadata(`ephemeral-${selectedUser._id}`, ephemeralKeyPair.privateKey);
        } catch (error) {
            console.error('Key exchange initiation failed:', error);
        }
    };

    const handleKeyExchange = async (data) => {
        try {
            if (data.step === 'initiate') {
                // Verify signature
                let peerPublicKeyString = data.senderPublicKey;

                if (!peerPublicKeyString) {
                    if (selectedUser && selectedUser._id === data.senderId) {
                        peerPublicKeyString = selectedUser.publicKey;
                    } else {
                        // Fetch user to get public key
                        try {
                            console.log('Fetching public key for sender:', data.senderId);
                            const senderUser = await api.getUser(data.senderId);
                            console.log('Fetched user:', senderUser);
                            peerPublicKeyString = senderUser.user.publicKey;
                        } catch (error) {
                            console.error('Failed to fetch sender user:', error);
                        }
                    }
                }

                if (!peerPublicKeyString) {
                    console.error('Could not obtain sender public key');
                    console.error('Data received:', data);
                    return;
                }

                // Handle both string and object formats (socket.io might auto-parse)
                console.log('peerPublicKeyString type:', typeof peerPublicKeyString);
                console.log('peerPublicKeyString value:', peerPublicKeyString);

                const peerPublicKeys = typeof peerPublicKeyString === 'string'
                    ? JSON.parse(peerPublicKeyString)
                    : peerPublicKeyString;

                // importPublicKey expects a JSON string, not an object
                const ecdsaKeyString = typeof peerPublicKeys.ecdsa === 'string'
                    ? peerPublicKeys.ecdsa
                    : JSON.stringify(peerPublicKeys.ecdsa);

                const peerECDSAPublicKey = await crypto.importPublicKey(
                    ecdsaKeyString,
                    { name: 'ECDSA', namedCurve: 'P-256' }
                );

                const isValid = await crypto.verify(
                    peerECDSAPublicKey,
                    crypto.base64ToArrayBuffer(data.signature),
                    data.ephemeralPublicKey
                );

                if (!isValid) {
                    console.error('Invalid signature in key exchange');
                    return;
                }

                // Generate ephemeral key pair
                const ephemeralKeyPair = await crypto.generateECDHKeyPair();

                // Import peer's ephemeral public key
                const peerEphemeralPublicKey = await crypto.importPublicKey(
                    data.ephemeralPublicKey,
                    { name: 'ECDH', namedCurve: 'P-256' }
                );

                // Derive shared secret
                const sharedSecret = await crypto.deriveSharedSecret(
                    ephemeralKeyPair.privateKey,
                    peerEphemeralPublicKey
                );

                // Derive session key
                const newSessionKey = await crypto.deriveAESKey(sharedSecret);

                // Store session key
                await keyStorage.storeSessionKey(data.senderId, newSessionKey, 0, 0);
                setSessionKey(newSessionKey);
                setOutboundSeq(0);

                // Send response
                const identityKeys = await keyStorage.getIdentityKeys();
                const ephemeralPublicJWK = await crypto.exportPublicKey(ephemeralKeyPair.publicKey);
                const signature = await crypto.sign(identityKeys.ecdsa.privateKey, ephemeralPublicJWK);

                socket.emit('key-exchange', {
                    step: 'response',
                    senderId: user.id,
                    receiverId: data.senderId,
                    ephemeralPublicKey: ephemeralPublicJWK,
                    signature: crypto.arrayBufferToBase64(signature)
                });
            } else if (data.step === 'response') {
                // Complete key exchange
                const ephemeralPrivateKey = await keyStorage.getMetadata(`ephemeral-${data.senderId}`);

                const peerEphemeralPublicKey = await crypto.importPublicKey(
                    data.ephemeralPublicKey,
                    { name: 'ECDH', namedCurve: 'P-256' }
                );

                const sharedSecret = await crypto.deriveSharedSecret(
                    ephemeralPrivateKey,
                    peerEphemeralPublicKey
                );

                const newSessionKey = await crypto.deriveAESKey(sharedSecret);

                await keyStorage.storeSessionKey(data.senderId, newSessionKey, 0, 0);
                setSessionKey(newSessionKey);
                setOutboundSeq(0);

                // Send confirmation
                socket.emit('key-exchange', {
                    step: 'confirm',
                    senderId: user.id,
                    receiverId: data.senderId
                });
            } else if (data.step === 'confirm') {
                console.log('Key exchange confirmed with user:', data.senderId);
                // Session is now fully established
            }
        } catch (error) {
            console.error('Key exchange handling failed:', error);
        }
    };

    const handleIncomingFile = (fileData) => {
        if (fileData.senderId === selectedUserRef.current?._id) {
            setMessages(prev => [...prev, { ...fileData, type: 'file' }].sort((a, b) => a.timestamp - b.timestamp));
        }
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file || !sessionKey) return;

        // Limit to 7MB to account for encryption + base64 overhead
        const MAX_FILE_SIZE = 7 * 1024 * 1024; // 7MB
        if (file.size > MAX_FILE_SIZE) {
            toast.error(`File size exceeds ${(MAX_FILE_SIZE / 1024 / 1024).toFixed(0)}MB limit`);
            return;
        }

        try {
            setIsUploading(true);
            toast.loading('Encrypting and uploading file...');

            const arrayBuffer = await file.arrayBuffer();
            const { ciphertext, iv } = await crypto.encryptFile(sessionKey, arrayBuffer);

            const response = await api.uploadFile(
                selectedUser._id,
                file.name,
                ciphertext,
                iv,
                file.size,
                file.type
            );

            // Add to messages
            const fileMsg = {
                _id: response.fileId,
                senderId: user.id,
                receiverId: selectedUser._id,
                filename: file.name,
                size: file.size,
                timestamp: Date.now(),
                type: 'file',
                mimeType: file.type
            };

            setMessages(prev => [...prev, fileMsg].sort((a, b) => a.timestamp - b.timestamp));
            toast.dismiss();
            toast.success('File uploaded successfully');
        } catch (error) {
            console.error('File upload failed:', error);
            toast.dismiss();

            // Show specific error message if available
            if (error.response?.data?.message) {
                toast.error(error.response.data.message);
            } else if (error.response?.status === 413) {
                toast.error('File too large for encrypted storage');
            } else {
                toast.error('File upload failed. Please try again.');
            }
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleFileDownload = async (fileId, filename, mimeType) => {
        try {
            if (!sessionKey) {
                alert('No session key available to decrypt file');
                return;
            }

            const response = await api.downloadFile(fileId);
            const { encryptedData, iv } = response.file;

            const decryptedBuffer = await crypto.decryptFile(sessionKey, encryptedData, iv);

            // Create blob and download
            const blob = new Blob([decryptedBuffer], { type: mimeType });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.click();
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error('File download failed:', error);
            alert('File download failed');
        }
    };

    const handleIncomingMessage = useCallback(async (data) => {
        try {
            const sessionData = await keyStorage.getSessionKey(data.senderId);

            if (!sessionData || !sessionData.key) {
                console.warn('No session key found for sender:', data.senderId);
                return;
            }

            // Timestamp validation (reject messages older than 5 minutes or from future)
            const now = Date.now();
            const messageAge = now - data.timestamp;
            const MAX_AGE = 5 * 60 * 1000; // 5 minutes
            const CLOCK_SKEW_TOLERANCE = 30 * 1000; // 30 seconds

            if (messageAge > MAX_AGE) {
                console.warn('Message too old - possible replay attack!', {
                    age: messageAge / 1000,
                    maxAge: MAX_AGE / 1000
                });
                api.reportSecurityEvent('REPLAY_ATTACK_OLD_TIMESTAMP', {
                    senderId: data.senderId,
                    age: messageAge
                });
                return;
            }

            if (messageAge < -CLOCK_SKEW_TOLERANCE) {
                console.warn('Message from future - clock skew detected!', {
                    skew: -messageAge / 1000
                });
                api.reportSecurityEvent('CLOCK_SKEW', {
                    senderId: data.senderId,
                    skew: -messageAge
                });
                return;
            }

            // Nonce validation (prevent replay)
            if (data.nonce && usedNonces.has(data.nonce)) {
                console.warn('Duplicate nonce detected - replay attack!', {
                    nonce: data.nonce
                });
                api.reportSecurityEvent('REPLAY_ATTACK_DUPLICATE_NONCE', {
                    senderId: data.senderId,
                    nonce: data.nonce
                });
                return;
            }

            // Sequence number validation (check against INBOUND sequence)
            if (data.sequenceNumber <= sessionData.inboundSeq) {
                console.warn('Invalid sequence number - replay attack!', {
                    received: data.sequenceNumber,
                    expected: sessionData.inboundSeq + 1
                });
                api.reportSecurityEvent('REPLAY_ATTACK_INVALID_SEQUENCE', {
                    senderId: data.senderId,
                    received: data.sequenceNumber,
                    expected: sessionData.inboundSeq + 1
                });
                return;
            }

            const plaintext = await crypto.decryptMessage(
                sessionData.key,
                data.ciphertext,
                data.iv
            );

            // Mark nonce as used
            if (data.nonce) {
                setUsedNonces(prev => new Set([...prev, data.nonce]));
            }

            // Only update messages if this is the currently selected conversation
            if (selectedUserRef.current?._id === data.senderId) {
                setMessages(prev => [...prev, {
                    ...data,
                    plaintext,
                    decrypted: true,
                    type: 'text'
                }]);
            }

            // Always update INBOUND sequence regardless of selected user
            await keyStorage.storeSessionKey(
                data.senderId,
                sessionData.key,
                sessionData.outboundSeq,
                data.sequenceNumber
            );
        } catch (error) {
            console.error('Message decryption failed:', error);
            api.reportSecurityEvent('DECRYPTION_FAILURE', {
                senderId: data.senderId,
                error: error.message
            });
        }
    }, [usedNonces]);

    const sendMessage = async () => {
        if (!messageInput.trim() || !sessionKey) return;

        try {
            const newSeq = outboundSeq + 1;

            const { ciphertext, iv } = await crypto.encryptMessage(sessionKey, messageInput);

            const messageData = {
                senderId: user.id,
                receiverId: selectedUser._id,
                ciphertext,
                iv,
                timestamp: Date.now(),
                sequenceNumber: newSeq,
                nonce: crypto.generateNonce()
            };

            socket.emit('encrypted-message', messageData);

            setMessages(prev => [...prev, {
                ...messageData,
                plaintext: messageInput,
                decrypted: true,
                type: 'text'
            }]);

            setOutboundSeq(newSeq);
            // Get current session to preserve inbound seq
            const currentSession = await keyStorage.getSessionKey(selectedUser._id);
            await keyStorage.storeSessionKey(
                selectedUser._id,
                sessionKey,
                newSeq,
                currentSession?.inboundSeq || 0
            );

            setMessageInput('');
        } catch (error) {
            console.error('Failed to send message:', error);
            toast.error('Failed to send message');
        }
    };

    // Set up socket listeners after handlers are defined
    useEffect(() => {
        if (socket) {
            socket.on('encrypted-message', handleIncomingMessage);
            socket.on('encrypted-file', handleIncomingFile);
            socket.on('key-exchange', handleKeyExchange);
        }

        return () => {
            if (socket) {
                socket.off('encrypted-message', handleIncomingMessage);
                socket.off('encrypted-file', handleIncomingFile);
                socket.off('key-exchange', handleKeyExchange);
            }
        };
    }, [socket, handleIncomingMessage, handleIncomingFile, handleKeyExchange]);

    return (
        <div className="flex h-screen bg-gray-100 dark:bg-gray-900">
            {/* Sidebar */}
            <div className="w-80 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700">
                <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
                    <h2 className="text-xl font-bold">Contacts</h2>
                    <button onClick={logout} className="text-sm text-red-600 hover:text-red-700">
                        Logout
                    </button>
                </div>
                <div className="overflow-y-auto">
                    {users.map((u) => (
                        <div
                            key={u._id}
                            onClick={() => setSelectedUser(u)}
                            className={`p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-gray-700 ${selectedUser?._id === u._id ? 'bg-primary-50 dark:bg-primary-900/20' : ''
                                }`}
                        >
                            <div className="font-medium">{u.username}</div>
                            <div className="text-sm text-gray-500">{u.email}</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Chat Area */}
            <div className="flex-1 flex flex-col">
                {selectedUser ? (
                    <>
                        <div className="p-4 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                            <h3 className="text-lg font-semibold">{selectedUser.username}</h3>
                            <div className="flex items-center gap-4">
                                <p className="text-sm text-gray-500">
                                    {sessionKey ? '🔒 End-to-End Encrypted' : '⚠️ Establishing secure connection...'}
                                </p>
                                <button
                                    onClick={async () => {
                                        if (window.confirm('Are you sure you want to clear this chat? This cannot be undone.')) {
                                            try {
                                                await api.clearConversation(selectedUser._id);
                                                setMessages([]);
                                                toast.success('Chat cleared');
                                            } catch (error) {
                                                toast.error('Failed to clear chat');
                                            }
                                        }
                                    }}
                                    className="text-xs text-red-500 hover:text-red-700 border border-red-200 rounded px-2 py-1"
                                >
                                    Clear Chat
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-4">
                            {messages.map((msg, idx) => (
                                <div
                                    key={idx}
                                    className={`flex ${msg.senderId === user.id ? 'justify-end' : 'justify-start'}`}
                                >
                                    <div
                                        className={`max-w-md px-4 py-2 rounded-lg ${msg.senderId === user.id
                                            ? 'bg-primary-600 text-white'
                                            : 'bg-gray-200 dark:bg-gray-700'
                                            }`}
                                    >
                                        {msg.type === 'file' ? (
                                            <div className="flex items-center gap-2">
                                                <div className="text-2xl">📄</div>
                                                <div>
                                                    <div className="font-semibold">{msg.filename}</div>
                                                    <div className="text-xs opacity-70">{(msg.size / 1024).toFixed(1)} KB</div>
                                                    <button
                                                        onClick={() => handleFileDownload(msg._id, msg.filename, msg.mimeType)}
                                                        className="text-xs underline mt-1 hover:text-blue-300"
                                                    >
                                                        Download
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <p>{msg.plaintext}</p>
                                        )}
                                        <p className="text-xs opacity-70 mt-1">
                                            {new Date(msg.timestamp).toLocaleTimeString()}
                                        </p>
                                    </div>
                                </div>
                            ))}
                            <div ref={messagesEndRef} />
                        </div>

                        <div className="p-4 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={messageInput}
                                    onChange={(e) => setMessageInput(e.target.value)}
                                    onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                                    placeholder="Type a message..."
                                    className="input-field"
                                    disabled={!sessionKey}
                                />
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileUpload}
                                    className="hidden"
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={!sessionKey || isUploading}
                                    className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                                    title="Send File"
                                >
                                    {isUploading ? '⏳' : '📎'}
                                </button>
                                <button
                                    onClick={sendMessage}
                                    disabled={!sessionKey}
                                    className="btn-primary disabled:opacity-50"
                                >
                                    Send
                                </button>
                            </div>
                        </div>
                    </>
                ) : (
                    <div className="flex-1 flex items-center justify-center text-gray-500">
                        Select a contact to start chatting
                    </div>
                )}
            </div>
        </div>
    );
};

export default Chat;
