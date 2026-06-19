const fs = require('fs');
const path = require('path');

// Ensure upload folder exists
function ensureUploadDir(uploadDir) {
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
        console.log(`Created upload directory: ${uploadDir}`);
    }
}

// Check if string is numeric
function isNumericString(str) {
    return /^\d+$/.test(str);
}

// Simple email validation
function isValidEmail(email) {
    return /\S+@\S+\.\S+/.test(email);
}

// Download file from URL to local path
async function downloadToFile(url, localPath) {
    const axios = require('axios');
    const writer = require('fs').createWriteStream(localPath);
    const response = await axios.get(url, { responseType: 'stream' });
    response.data.pipe(writer);
    return new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
    });
}

module.exports = {
    ensureUploadDir,
    isNumericString,
    isValidEmail,
    downloadToFile
};
