// -------------------------------------------------------------
// 🚀 01. Raw Node.js Script (No Web Server / No Frameworks)
// -------------------------------------------------------------

const fs = require('fs');
const os = require('os');
const path = require('path');

// 1. Basic Console Output (Node.js runtime execution)
console.log('==============================================');
console.log('👋 Hello World! Welcome to Node.js Backend!');
console.log('==============================================\n');

// 2. Built-in OS Module (Getting server environment info)
console.log('💻 --- System Info ---');
console.log('OS Platform:', os.platform());
console.log('CPU Architecture:', os.arch());
console.log('Total Memory:', (os.totalmem() / (1024 ** 3)).toFixed(2), 'GB');
console.log('Free Memory:', (os.freemem() / (1024 ** 3)).toFixed(2), 'GB');

// 3. Built-in Path Module (Handling file paths cleanly)
console.log('\n📁 --- File Paths ---');
const currentDirectory = process.cwd();
const sampleFilePath = path.join(currentDirectory, 'demo.txt');
console.log('Current Directory:', currentDirectory);
console.log('Sample File Path:', sampleFilePath);

// 4. Built-in File System (fs) Module (Reading/Writing files on server)
console.log('\n📝 --- File System Operations ---');
const message = 'Hello! This file was written directly by your Node.js backend script.';

// Write text to a file
fs.writeFileSync(sampleFilePath, message, 'utf8');
console.log('✅ Written file:', sampleFilePath);

// Read text from the file
const fileContent = fs.readFileSync(sampleFilePath, 'utf8');
console.log('📖 Read from file:', fileContent);

console.log('\n==============================================');
console.log('🎉 You just ran your first raw Node.js backend script!');
console.log('==============================================');

// =============================================================================
// 📖 LINE-BY-LINE FULL DETAILED EXPLANATION OF THIS ENTIRE FILE
// =============================================================================
/*
 * LINE 5: const fs = require('fs');
 * -----------------------------------------------------------------------------
 * • What it does: Imports Node.js's built-in File System ('fs') module.
 * • Why: In backend development, servers constantly interact with files (storing
 *   logs, reading configs, saving uploaded files). 'fs' provides synchronous and
 *   asynchronous methods to interact with the server's hard drive.
 *
 * LINE 6: const os = require('os');
 * -----------------------------------------------------------------------------
 * • What it does: Imports the built-in Operating System ('os') module.
 * • Why: Allows your server script to query hardware and operating system details
 *   (e.g., available RAM, CPU architecture, platform). Critical for performance
 *   monitoring and scaling decisions.
 *
 * LINE 7: const path = require('path');
 * -----------------------------------------------------------------------------
 * • What it does: Imports the built-in 'path' module.
 * • Why: Different operating systems use different path separators (Windows uses '\',
 *   while Linux/macOS use '/'). The 'path' module handles these differences
 *   cross-platform automatically, preventing path-related bugs.
 *
 * LINE 10-12: console.log('👋 Hello World! Welcome to Node.js Backend!');
 * -----------------------------------------------------------------------------
 * • What it does: Prints text headers and welcome banners directly to your terminal.
 * • Node.js note: Unlike in browser JavaScript where console.log writes to the
 *   browser's DevTools console, in Node.js it writes to standard output (process.stdout)
 *   in the terminal.
 *
 * LINE 16: console.log('OS Platform:', os.platform());
 * -----------------------------------------------------------------------------
 * • What it does: Calls os.platform() which returns a string identifying the operating
 *   system (e.g., 'win32' for Windows, 'linux' for Linux, 'darwin' for macOS).
 *
 * LINE 17: console.log('CPU Architecture:', os.arch());
 * -----------------------------------------------------------------------------
 * • What it does: Calls os.arch() to determine the processor architecture (e.g., 'x64', 'arm64').
 *
 * LINE 18: console.log('Total Memory:', (os.totalmem() / (1024 ** 3)).toFixed(2), 'GB');
 * -----------------------------------------------------------------------------
 * • What it does: Calculates and prints total system RAM in Gigabytes.
 * • Explanation of math: os.totalmem() returns bytes. Dividing by (1024 * 1024 * 1024)
 *   converts bytes to Gigabytes. .toFixed(2) rounds the float to 2 decimal places.
 *
 * LINE 19: console.log('Free Memory:', (os.freemem() / (1024 ** 3)).toFixed(2), 'GB');
 * -----------------------------------------------------------------------------
 * • What it does: Calculates and displays remaining available (unallocated) RAM in GB.
 *
 * LINE 23: const currentDirectory = process.cwd();
 * -----------------------------------------------------------------------------
 * • What it does: Retrieves the "Current Working Directory" (the folder from which you
 *   ran the 'node' command in your terminal).
 *
 * LINE 24: const sampleFilePath = path.join(currentDirectory, 'demo.txt');
 * -----------------------------------------------------------------------------
 * • What it does: Safely combines directory and filename into an absolute file path.
 * • Why path.join() is better than string concatenation ('/' + 'demo.txt'):
 *   It normalizes slashes for the host OS and handles relative dot segments (../).
 *
 * LINE 30: const message = 'Hello! This file was written directly by your Node.js backend script.';
 * -----------------------------------------------------------------------------
 * • What it does: Defines the text string that will be written to the disk file.
 *
 * LINE 33: fs.writeFileSync(sampleFilePath, message, 'utf8');
 * -----------------------------------------------------------------------------
 * • What it does: Synchronously creates and writes content to 'demo.txt'.
 * • Arguments:
 *     1. sampleFilePath: Where to create/save the file.
 *     2. message: The string payload to write.
 *     3. 'utf8': The character encoding used to convert the string into bytes.
 * • Note: If 'demo.txt' already exists, it is overwritten; if not, it is created.
 *
 * LINE 37: const fileContent = fs.readFileSync(sampleFilePath, 'utf8');
 * -----------------------------------------------------------------------------
 * • What it does: Reads the file back from disk into memory.
 * • Why 'utf8' is passed: Without 'utf8', fs.readFileSync returns a raw Buffer (binary bytes).
 *   Passing 'utf8' converts the binary buffer back into a human-readable JavaScript string.
 *
 * LINE 38: console.log('📖 Read from file:', fileContent);
 * -----------------------------------------------------------------------------
 * • What it does: Prints the read file contents to verify successful write and read.
 * =============================================================================
 */

