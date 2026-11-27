#!/usr/bin/env node

// Native Android build script to bypass Metro issues
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔧 Building CodeSurfer MobileIDE for Android (Native)...');

// Check if Android environment is set up
const checkAndroidEnv = () => {
  const androidHome = process.env.ANDROID_HOME;
  if (!androidHome) {
    console.log('❌ ANDROID_HOME not set');
    console.log('📝 Please set ANDROID_HOME to your Android SDK path');
    return false;
  }
  
  console.log(`✅ ANDROID_HOME: ${androidHome}`);
  return true;
};

// Create Android project structure
const createAndroidProject = () => {
  console.log('📱 Creating Android project structure...');
  
  const androidDir = path.join(__dirname, '..', 'android');
  if (!fs.existsSync(androidDir)) {
    fs.mkdirSync(androidDir, { recursive: true });
    console.log('✅ Created android directory');
  } else {
    console.log('ℹ️  Android directory already exists');
  }
  
  return androidDir;
};

// Generate basic Android manifest
const generateAndroidManifest = (androidDir) => {
  const manifestContent = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.codesurfer.mobileide">

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="CodeSurfer MobileIDE"
        android:theme="@style/AppTheme">
        
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="portrait">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
        
    </application>

</manifest>`;

  const manifestPath = path.join(androidDir, 'app', 'src', 'main');
  if (!fs.existsSync(manifestPath)) {
    fs.mkdirSync(manifestPath, { recursive: true });
  }
  
  fs.writeFileSync(path.join(manifestPath, 'AndroidManifest.xml'), manifestContent);
  console.log('✅ Generated AndroidManifest.xml');
};

// Build using Gradle
const buildWithGradle = (androidDir) => {
  return new Promise((resolve, reject) => {
    console.log('🔨 Building with Gradle...');
    
    const gradle = spawn('./gradlew', ['assembleDebug'], {
      cwd: androidDir,
      stdio: 'inherit'
    });
    
    gradle.on('close', (code) => {
      if (code === 0) {
        console.log('✅ Gradle build successful');
        resolve();
      } else {
        console.log('❌ Gradle build failed');
        reject(new Error('Gradle build failed'));
      }
    });
    
    gradle.on('error', (error) => {
      console.log('❌ Gradle error:', error.message);
      reject(error);
    });
  });
};

// Install APK on connected device
const installApk = (androidDir) => {
  return new Promise((resolve, reject) => {
    console.log('📲 Installing APK on device...');
    
    const apkPath = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
    
    const adb = spawn('adb', ['install', apkPath], {
      stdio: 'inherit'
    });
    
    adb.on('close', (code) => {
      if (code === 0) {
        console.log('✅ APK installed successfully');
        resolve();
      } else {
        console.log('❌ APK installation failed');
        reject(new Error('APK installation failed'));
      }
    });
    
    adb.on('error', (error) => {
      console.log('❌ ADB error:', error.message);
      reject(error);
    });
  });
};

// Main build function
const buildNative = async () => {
  try {
    // Check Android environment
    if (!checkAndroidEnv()) {
      return;
    }
    
    // Create Android project
    const androidDir = createAndroidProject();
    
    // Generate manifest
    generateAndroidManifest(androidDir);
    
    // Build with Gradle
    await buildWithGradle(androidDir);
    
    // Install APK
    await installApk(androidDir);
    
    console.log('🎉 CodeSurfer MobileIDE built and installed successfully!');
    
  } catch (error) {
    console.error('❌ Build failed:', error.message);
  }
};

// Run the build
buildNative();
