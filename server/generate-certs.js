const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('Generating self-signed SSL certificates...');

try {
    // Create certificates directory if it doesn't exist
    const certsDir = path.join(__dirname, 'certs');
    if (!fs.existsSync(certsDir)) {
        fs.mkdirSync(certsDir);
    }

    // Generate private key and certificate using Node.js crypto
    const forge = require('node-forge');
    const pki = forge.pki;

    // Generate a keypair
    console.log('Generating RSA key pair...');
    const keys = pki.rsa.generateKeyPair(2048);

    // Create a certificate
    console.log('Creating certificate...');
    const cert = pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01';
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 1);

    const attrs = [{
        name: 'commonName',
        value: 'localhost'
    }, {
        name: 'countryName',
        value: 'PK'
    }, {
        shortName: 'ST',
        value: 'Punjab'
    }, {
        name: 'localityName',
        value: 'Lahore'
    }, {
        name: 'organizationName',
        value: 'University'
    }];

    cert.setSubject(attrs);
    cert.setIssuer(attrs);
    cert.setExtensions([{
        name: 'basicConstraints',
        cA: true
    }, {
        name: 'keyUsage',
        keyCertSign: true,
        digitalSignature: true,
        nonRepudiation: true,
        keyEncipherment: true,
        dataEncipherment: true
    }, {
        name: 'extKeyUsage',
        serverAuth: true,
        clientAuth: true,
        codeSigning: true,
        emailProtection: true,
        timeStamping: true
    }, {
        name: 'nsCertType',
        server: true,
        client: true,
        email: true,
        objsign: true,
        sslCA: true,
        emailCA: true,
        objCA: true
    }, {
        name: 'subjectAltName',
        altNames: [{
            type: 2, // DNS
            value: 'localhost'
        }, {
            type: 7, // IP
            ip: '127.0.0.1'
        }]
    }]);

    // Self-sign certificate
    cert.sign(keys.privateKey, forge.md.sha256.create());

    // Convert to PEM format
    const pemCert = pki.certificateToPem(cert);
    const pemKey = pki.privateKeyToPem(keys.privateKey);

    // Write to files
    fs.writeFileSync(path.join(certsDir, 'cert.pem'), pemCert);
    fs.writeFileSync(path.join(certsDir, 'key.pem'), pemKey);

    console.log('✅ SSL certificates generated successfully!');
    console.log('   - Certificate: certs/cert.pem');
    console.log('   - Private Key: certs/key.pem');
    console.log('');
    console.log('⚠️  Note: These are self-signed certificates for development only.');
    console.log('   Browsers will show a security warning. This is expected.');

} catch (error) {
    console.error('❌ Error generating certificates:', error.message);
    console.log('');
    console.log('Installing node-forge...');
    execSync('npm install node-forge', { stdio: 'inherit' });
    console.log('Please run this script again.');
}
