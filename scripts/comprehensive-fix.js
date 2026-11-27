#!/usr/bin/env node

// Comprehensive fix for Expo startup issues
const fs = require('fs');
const path = require('path');

console.log('🔧 Applying comprehensive Expo startup fixes...');

// Create all required directories recursively
const createAllDirectories = () => {
  const directories = [
    '.expo',
    '.expo/metro',
    '.expo/metro/externals',
    '.expo/metro/externals/node',
    '.expo/metro/externals/node/sea',
    '.expo/metro/externals/node:sea',  // Alternative path format
    '.expo/shared',
    '.expo/shared/assets',
    'node_modules/.cache',
  ];

  directories.forEach(dir => {
    const dirPath = path.join(__dirname, '..', dir);
    if (!fs.existsSync(dirPath)) {
      try {
        fs.mkdirSync(dirPath, { recursive: true });
        console.log(`✅ Created directory: ${dir}`);
      } catch (error) {
        console.log(`⚠️  Could not create ${dir}: ${error.message}`);
      }
    } else {
      console.log(`ℹ️  Directory already exists: ${dir}`);
    }
  });
};

// Create empty mock files for problematic modules
const createMockFiles = () => {
  const mockFiles = [
    {
      path: '.expo/metro/externals/node/sea/index.js',
      content: '// Mock file for node:sea module\nmodule.exports = {};'
    },
    {
      path: '.expo/metro/externals/node:sea/index.js', 
      content: '// Mock file for node:sea module (alternative path)\nmodule.exports = {};'
    },
    {
      path: '.expo/metro/externals/node/sea/package.json',
      content: '{"name": "node:sea", "type": "commonjs", "main": "index.js"}'
    },
    {
      path: '.expo/metro/externals/node:sea/package.json',
      content: '{"name": "node:sea", "type": "commonjs", "main": "index.js"}'
    }
  ];

  mockFiles.forEach(file => {
    const filePath = path.join(__dirname, '..', file.path);
    if (!fs.existsSync(filePath)) {
      try {
        fs.writeFileSync(filePath, file.content);
        console.log(`✅ Created mock file: ${file.path}`);
      } catch (error) {
        console.log(`⚠️  Could not create ${file.path}: ${error.message}`);
      }
    } else {
      console.log(`ℹ️  Mock file already exists: ${file.path}`);
    }
  });
};

// Update metro config with comprehensive fixes
const updateMetroConfig = () => {
  const metroConfig = `const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Comprehensive fix for Metro externals issues
config.resolver.alias = {
  'node:sea': 'node-libs-browser/mock/empty.js',
  'node:sea/': 'node-libs-browser/mock/empty.js',
  'node:sea/index': 'node-libs-browser/mock/empty.js',
  'sea': 'node-libs-browser/mock/empty.js',
};

// Configure transformer for Monaco Editor and other complex packages
config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: true,
    },
  }),
  minifierConfig: {
    keep_fnames: true,
    mangle: {
      keep_fnames: true,
    },
  },
};

// Configure resolver for Monaco Editor fonts and assets
config.resolver.assetExts = [
  ...config.resolver.assetExts, 
  'ttf', 
  'woff', 
  'woff2', 
  'eot',
  'svg',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp'
];

// Configure resolver for source files
config.resolver.sourceExts = [
  ...config.resolver.sourceExts,
  'jsx',
  'js',
  'ts',
  'tsx',
  'json',
];

// Disable metro server externals to prevent node:sea issues
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware) => {
    return (req, res, next) => {
      // Skip problematic externals
      if (req.url && req.url.includes('node:sea')) {
        res.writeHead(404);
        res.end();
        return;
      }
      return middleware(req, res, next);
    };
  },
};

module.exports = config;`;

  const configPath = path.join(__dirname, '..', 'metro.config.js');
  fs.writeFileSync(configPath, metroConfig);
  console.log('✅ Updated metro.config.js with comprehensive fixes');
};

// Update babel config for better compatibility
const updateBabelConfig = () => {
  const babelConfig = `module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      'react-native-reanimated/plugin',
    ],
    env: {
      production: {
        plugins: ['transform-remove-console'],
      },
    },
  };
};`;

  const configPath = path.join(__dirname, '..', 'babel.config.js');
  fs.writeFileSync(configPath, babelConfig);
  console.log('✅ Updated babel.config.js');
};

// Clear all caches
const clearAllCaches = () => {
  const cacheDirs = [
    'node_modules/.cache',
    '.expo/cache',
    '.expo/metro/cache',
    'metro-cache',
    'tmp',
    'temp',
  ];

  cacheDirs.forEach(dir => {
    const dirPath = path.join(__dirname, '..', dir);
    if (fs.existsSync(dirPath)) {
      try {
        fs.rmSync(dirPath, { recursive: true, force: true });
        console.log(`🗑️  Cleared cache: ${dir}`);
      } catch (error) {
        console.log(`⚠️  Could not clear cache ${dir}: ${error.message}`);
      }
    }
  });
};

// Create a startup script
const createStartupScript = () => {
  const startupScript = `@echo off
echo 🚀 Starting CodeSurfer MobileIDE...
echo.

REM Clear any existing processes
taskkill /F /IM node.exe 2>nul

REM Clear caches
if exist ".expo" rmdir /S /Q ".expo"
if exist "node_modules\\.cache" rmdir /S /Q "node_modules\\.cache"

REM Create required directories
mkdir ".expo\\metro\\externals\\node\\sea" 2>nul

REM Start the development server
echo 📱 Starting Expo development server...
npx expo start --clear --web

pause`;

  const scriptPath = path.join(__dirname, '..', 'start-dev.bat');
  fs.writeFileSync(scriptPath, startupScript);
  console.log('✅ Created start-dev.bat script');
};

// Main fix function
const applyComprehensiveFix = () => {
  console.log('🚀 Applying comprehensive Expo startup fixes...');
  
  try {
    createAllDirectories();
    createMockFiles();
    updateMetroConfig();
    updateBabelConfig();
    clearAllCaches();
    createStartupScript();
    
    console.log('✅ Comprehensive fixes applied!');
    console.log('📝 Try running: start-dev.bat or npx expo start --clear --web');
    console.log('🌐 For web testing: npx expo start --web');
    console.log('📱 For Android: npx expo start --android (after emulator is running)');
    
  } catch (error) {
    console.error('❌ Error applying fixes:', error);
  }
};

// Run the comprehensive fix
applyComprehensiveFix();
