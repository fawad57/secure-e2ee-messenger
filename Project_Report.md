# Secure End-to-End Encrypted Messaging & File-Sharing System
## Information Security Semester Project

**Date:** November 30, 2025

---

## 1. Abstract

This project implements a secure, real-time messaging and file-sharing application designed to ensure confidentiality, integrity, and authenticity of user communications. Built using the MERN stack (MongoDB, Express, React, Node.js) and the Web Crypto API, the system features a custom End-to-End Encryption (E2EE) protocol. Key security mechanisms include Elliptic Curve Diffie-Hellman (ECDH) for key exchange, AES-GCM for message encryption, and ECDSA for digital signatures. The system is fortified against common attacks such as Man-in-the-Middle (MITM) and Replay attacks through robust validation logic, including nonces and timestamp checks.

## 2. Introduction

### 2.1 Problem Statement
In an era of pervasive digital surveillance and data breaches, secure communication is paramount. Standard messaging platforms often rely on server-side encryption, leaving data vulnerable to server compromise or insider threats. There is a need for a system where only the communicating endpoints possess the keys to decrypt messages.

### 2.2 Objectives
*   Develop a web-based chat application with real-time capabilities.
*   Implement true End-to-End Encryption (E2EE) where the server acts only as a relay.
*   Secure file sharing with client-side encryption.
*   Demonstrate defense mechanisms against MITM and Replay attacks.
*   Provide a user-friendly interface with security status indicators.

## 3. System Design & Architecture

### 3.1 Technology Stack
*   **Frontend**: React.js (Vite), Tailwind CSS
*   **Backend**: Node.js, Express.js, Socket.IO (Secure WebSockets)
*   **Database**: MongoDB (Stores encrypted messages and user metadata)
*   **Cryptography**: Web Crypto API (Native browser standard)

### 3.2 Cryptographic Protocol
The system uses a hybrid encryption scheme:
1.  **Identity Keys**:
    *   **ECDH (P-256)**: For deriving shared secrets.
    *   **ECDSA (P-256)**: For signing public keys to prevent tampering.
2.  **Session Establishment (3-Way Handshake)**:
    *   **Initiate**: Sender generates ephemeral keys and signs them.
    *   **Response**: Receiver derives the shared secret and responds with their ephemeral key.
    *   **Confirm**: Sender verifies and confirms the session.
3.  **Message Encryption**:
    *   **Algorithm**: AES-GCM (256-bit).
    *   **Key Derivation**: HKDF (SHA-256) used to derive session keys from the ECDH shared secret.
    *   **Forward Secrecy**: Unique ephemeral keys are used for each session.

### 3.3 System Architecture Diagram

```mermaid
graph TD
    UserA[User A (Client)] <-->|Encrypted WebSocket (HTTPS)| Server[Node.js Server]
    UserB[User B (Client)] <-->|Encrypted WebSocket (HTTPS)| Server
    Server <--> DB[(MongoDB)]
    
    subgraph "Client A Device"
        UserA -- Generates --> KeyPairA[ECDH/ECDSA Keys]
        UserA -- Stores --> IDB_A[IndexedDB (Private Keys)]
    end

    subgraph "Client B Device"
        UserB -- Generates --> KeyPairB[ECDH/ECDSA Keys]
        UserB -- Stores --> IDB_B[IndexedDB (Private Keys)]
    end

    note[Server only sees Encrypted Blobs]
```

## 4. Implementation Details

### 4.1 Key Exchange Flow
The application implements a custom key exchange protocol to establish a secure session without sending private keys over the network.

1.  **Registration**: User generates Identity Keys (ECDH & ECDSA). Public keys are signed and uploaded to the server. Private keys remain in `IndexedDB`.
2.  **Session Start**: When User A selects User B, the client checks for an existing session. If none, it initiates a handshake.
3.  **Derivation**: Both parties use `window.crypto.subtle.deriveBits` to compute the same Shared Secret.

### 4.2 Secure Messaging
*   **Encryption**: Messages are encrypted using `AES-GCM` with a random 12-byte IV (Initialization Vector).
*   **Replay Protection**:
    *   **Sequence Numbers**: Each message has a strict sequence number.
    *   **Nonces**: A random unique identifier is checked against a "used" set.
    *   **Timestamps**: Messages older than 5 minutes are rejected.

### 4.3 Secure File Sharing
Files are treated as large binary messages.
1.  File is read as an `ArrayBuffer`.
2.  Encrypted client-side using the active Session Key.
3.  Encrypted blob is uploaded to the server.
4.  Receiver downloads and decrypts it locally.

## 5. Security Analysis & Defenses

### 5.1 Threat Model
| Threat | Description | Mitigation |
| :--- | :--- | :--- |
| **Eavesdropping** | Attacker intercepts network traffic. | **TLS/HTTPS** protects transport. **E2EE** ensures payload is unreadable even if TLS is broken. |
| **Man-in-the-Middle (MITM)** | Attacker injects their own keys during exchange. | **ECDSA Signatures**: Public keys are signed. Clients verify signatures before deriving secrets. |
| **Replay Attacks** | Attacker captures and resends a valid message. | **Nonces & Sequence Numbers**: Client tracks state and rejects duplicates or out-of-order messages. |
| **Server Compromise** | Attacker gains database access. | **Zero-Knowledge Architecture**: Server only holds encrypted data (ciphertext). No private keys are stored on the server. |

### 5.2 Attack Demonstrations
The project includes scripts to verify defenses:
*   `scripts/mitm_attack.js`: Attempts to inject a fake public key. **Result**: Blocked by signature verification failure.
*   `scripts/replay_attack.js`: Resends an old encrypted message. **Result**: Blocked by Timestamp/Nonce validation.

## 6. Results

The system successfully demonstrates:
*   **Real-time Communication**: Instant message delivery via Socket.IO.
*   **Confidentiality**: Database inspection confirms only ciphertext is stored.
*   **Usability**: Users receive visual feedback ("🔒 End-to-End Encrypted") when a secure channel is established.
*   **Resilience**: The system recovers from session expiry by automatically renegotiating keys.

## 7. Conclusion

This project delivers a robust proof-of-concept for a secure messaging platform. By leveraging modern web standards (Web Crypto API) and implementing a rigorous cryptographic protocol, it achieves a high level of security comparable to industry-standard applications. The successful implementation of defenses against MITM and Replay attacks validates the system's integrity.

## 8. Future Work
*   **Group Chat**: Extending the pairwise encryption protocol to support groups (e.g., Sender Keys).
*   **Media Optimization**: Chunked upload for large files.
*   **Offline Queuing**: Storing messages locally when offline and syncing later.

---
*Generated for Information Security Semester Project*
