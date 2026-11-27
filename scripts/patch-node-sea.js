#!/usr/bin/env node

// Patch the Metro CLI to handle node:sea externals properly on Windows
const fs = require('fs');
const path = require('path');

console.log('🔧 Patching Metro CLI to handle node:sea externals...');

// Find the Metro externals file
const metroExternalsPath = path.join(
  __dirname, 
  '../node_modules/@expo/cli/src/start/server/metro/externals.ts'
);

if (!fs.existsSync(metroExternalsPath)) {
  console.log('❌ Metro externals file not found');
  process.exit(1);
}

// Read the original file
let content = fs.readFileSync(metroExternalsPath, 'utf8');

// Create a patched version that handles Windows path issues
const patchedContent = content.replace(
  /tapNodeShims\(externalsDir: string\): void \{[\s\S]*?const seaPath = path\.join\(externalsDir, 'node:sea'\);[\s\S]*?fs\.mkdirSync\(seaPath, \{ recursive: true \}\);[\s\S]*?\}/,
  `tapNodeShims(externalsDir: string): void {
    // Fix for Windows - replace colon with underscore
    const seaPath = path.join(externalsDir, 'node_sea');
    try {
      fs.mkdirSync(seaPath, { recursive: true });
      
      // Create the actual files
      const indexPath = path.join(seaPath, 'index.js');
      const packagePath = path.join(seaPath, 'package.json');
      
      if (!fs.existsSync(indexPath)) {
        fs.writeFileSync(indexPath, 'module.exports = {};');
      }
      
      if (!fs.existsSync(packagePath)) {
        fs.writeFileSync(packagePath, JSON.stringify({
          name: 'node:sea',
          main: 'index.js',
          type: 'commonjs'
        }));
      }
    } catch (error) {
      console.warn('Warning: Could not create node:sea externals:', error.message);
    }
  }`
);

// Write the patched file
fs.writeFileSync(metroExternalsPath, patchedContent);

console.log('✅ Metro CLI patched successfully');

// Also create the directory structure manually
const externalsDir = path.join(__dirname, '../.expo/metro/externals');
const seaDir = path.join(externalsDir, 'node_sea');

try {
  fs.mkdirSync(seaDir, { recursive: true });
  
  const indexPath = path.join(seaDir, 'index.js');
  const packagePath = path.join(seaDir, 'package.json');
  
  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(indexPath, 'module.exports = {};');
  }
  
  if (!fs.existsSync(packagePath)) {
    fs.writeFileSync(packagePath, JSON.stringify({
      name: 'node:sea',
      main: 'index.js',
      type: 'commonjs'
    }));
  }
  
  console.log('✅ Created node:sea externals directory structure');
} catch (error) {
  console.log('⚠️  Could not create directory structure:', error.message);
}
