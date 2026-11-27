#!/usr/bin/env node

// Fix TAR_BAD_ARCHIVE error and create native Android project
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

console.log('🔧 Fixing native Android build issues...');

// Clean up any existing native directories
const cleanupNativeDirs = () => {
  const dirsToClean = ['android', 'ios'];
  
  dirsToClean.forEach(dir => {
    const dirPath = path.join(__dirname, '..', dir);
    if (fs.existsSync(dirPath)) {
      try {
        fs.rmSync(dirPath, { recursive: true, force: true });
        console.log(`🗑️  Cleaned up ${dir} directory`);
      } catch (error) {
        console.log(`⚠️  Could not clean ${dir}: ${error.message}`);
      }
    }
  });
};

// Create minimal Android project structure manually
const createMinimalAndroidProject = () => {
  console.log('📱 Creating minimal Android project...');
  
  const androidDir = path.join(__dirname, '..', 'android');
  
  // Create directory structure
  const dirs = [
    'android',
    'android/app',
    'android/app/src',
    'android/app/src/main',
    'android/app/src/main/java',
    'android/app/src/main/java/com',
    'android/app/src/main/java/com/codesurfer',
    'android/app/src/main/java/com/codesurfer/mobileide',
    'android/app/src/main/res',
    'android/app/src/main/res/values',
    'android/gradle',
    'android/gradle/wrapper'
  ];
  
  dirs.forEach(dir => {
    const dirPath = path.join(__dirname, '..', dir);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  });
  
  // Create AndroidManifest.xml
  const manifestContent = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.codesurfer.mobileide">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="CodeSurfer MobileIDE"
        android:theme="@style/AppTheme"
        android:usesCleartextTraffic="true">
        
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="portrait"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
        
    </application>

</manifest>`;
  
  fs.writeFileSync(path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml'), manifestContent);
  
  // Create build.gradle (app level)
  const appBuildGradle = `apply plugin: 'com.android.application'
apply plugin: 'com.facebook.react'

def enableSeparateBuildPerCPUArchitecture = false
def enableProguardInReleaseBuilds = false
def jscFlavor = 'org.webkit:android-jsc:+'
def enableHermes = project.ext.react.get('enableHermes', false);

android {
    ndkVersion rootProject.ext.ndkVersion
    compileSdkVersion rootProject.ext.compileSdkVersion

    namespace "com.codesurfer.mobileide"
    defaultConfig {
        applicationId "com.codesurfer.mobileide"
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode 1
        versionName "1.0"
        multiDexEnabled true
    }

    splits {
        abi {
            reset()
            enable enableSeparateBuildPerCPUArchitecture
            universalApk false
            include "armeabi-v7a", "x86", "arm64-v8a", "x86_64"
        }
    }

    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }

    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
            minifyEnabled enableProguardInReleaseBuilds
            proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
        }
    }

    applicationVariants.all { variant ->
        variant.outputs.each { output ->
            def versionCodes = ["armeabi-v7a":1, "x86":2, "arm64-v8a":3, "x86_64":4]
            def abi = output.getFilter(OutputFile.ABI)
            if (abi != null) {
                output.versionCodeOverride =
                        defaultConfig.versionCode * 1000 + versionCodes.get(abi)
            }
        }
    }
}

dependencies {
    implementation fileTree(dir: "libs", include: ["*.jar"])
    implementation "com.facebook.react:react-native:+"
    implementation "androidx.swiperefreshlayout:swiperefreshlayout:1.0.0"
    debugImplementation("com.facebook.flipper:flipper:${FLIPPER_VERSION}") {
        exclude group:'com.facebook.fbjni'
    }
    debugImplementation("com.facebook.flipper:flipper-network-plugin:${FLIPPER_VERSION}") {
        exclude group:'com.facebook.flipper'
        exclude group:'com.squareup.okhttp3', module:'okhttp'
    }
    debugImplementation("com.facebook.flipper:flipper-fresco-plugin:${FLIPPER_VERSION}") {
        exclude group:'com.facebook.flipper'
    }
    if (enableHermes) {
        def hermesPath = "../../node_modules/hermes-engine/android/";
        debugImplementation files(hermesPath + "hermes-debug.aar")
        releaseImplementation files(hermesPath + "hermes-release.aar")
    } else {
        implementation jscFlavor
    }
}

apply from: file("../../node_modules/@react-native-community/cli-platform-android/native_modules.gradle"); applyNativeModulesAppBuildGradle(project)`;
  
  fs.writeFileSync(path.join(androidDir, 'app', 'build.gradle'), appBuildGradle);
  
  // Create MainActivity.java
  const mainActivityContent = `package com.codesurfer.mobileide;

import com.facebook.react.ReactActivity;
import com.facebook.react.ReactActivityDelegate;
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint;
import com.facebook.react.defaults.DefaultReactActivityDelegate;

public class MainActivity extends ReactActivity {

  @Override
  protected String getMainComponentName() {
    return "CodeSurfer MobileIDE";
  }

  @Override
  protected ReactActivityDelegate createReactActivityDelegate() {
    return new DefaultReactActivityDelegate(
        this,
        getMainComponentName(),
        DefaultNewArchitectureEntryPoint.getFabricEnabled());
  }
}`;
  
  fs.writeFileSync(path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'codesurfer', 'mobileide', 'MainActivity.java'), mainActivityContent);
  
  // Create MainApplication.java
  const mainApplicationContent = `package com.codesurfer.mobileide;

import android.app.Application;
import com.facebook.react.PackageList;
import com.facebook.react.ReactApplication;
import com.facebook.react.ReactNativeHost;
import com.facebook.react.ReactPackage;
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint;
import com.facebook.react.defaults.DefaultReactNativeHost;
import com.facebook.soloader.SoLoader;
import java.util.List;

public class MainApplication extends Application implements ReactApplication {

  private final ReactNativeHost mReactNativeHost =
      new DefaultReactNativeHost(this) {
        @Override
        public boolean getUseDeveloperSupport() {
          return BuildConfig.DEBUG;
        }

        @Override
        protected List<ReactPackage> getPackages() {
          @SuppressWarnings("UnnecessaryLocalVariable")
          List<ReactPackage> packages = new PackageList(this).getPackages();
          return packages;
        }

        @Override
        protected String getJSMainModuleName() {
          return "index";
        }

        @Override
        protected boolean getUseBundleLoader() {
          return !getUseDeveloperSupport();
        }

        @Override
        protected boolean getUseDeveloperSupport() {
          return BuildConfig.DEBUG;
        }

        @Override
        protected String getJSBundleFile() {
          return CodePush.getJSBundleFile();
        }
      };

  @Override
  public ReactNativeHost getReactNativeHost() {
    return mReactNativeHost;
  }

  @Override
  public void onCreate() {
    super.onCreate();
    SoLoader.init(this, /* native exopackage */ false);
    if (BuildConfig.IS_NEW_ARCHITECTURE_ENABLED) {
      DefaultNewArchitectureEntryPoint.load();
    }
    ReactNativeFlipper.initializeFlipper(this, getReactNativeHost().getReactInstanceManager());
  }
}`;
  
  fs.writeFileSync(path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'codesurfer', 'mobileide', 'MainApplication.java'), mainApplicationContent);
  
  console.log('✅ Created minimal Android project structure');
};

// Build and install the app
const buildAndInstall = () => {
  return new Promise((resolve, reject) => {
    console.log('🔨 Building and installing Android app...');
    
    const gradle = spawn('./gradlew', ['assembleDebug', 'installDebug'], {
      cwd: path.join(__dirname, '..', 'android'),
      stdio: 'inherit'
    });
    
    gradle.on('close', (code) => {
      if (code === 0) {
        console.log('✅ App built and installed successfully!');
        resolve();
      } else {
        console.log('❌ Build failed');
        reject(new Error('Build failed'));
      }
    });
    
    gradle.on('error', (error) => {
      console.log('❌ Gradle error:', error.message);
      reject(error);
    });
  });
};

// Main function
const fixAndBuild = async () => {
  try {
    cleanupNativeDirs();
    createMinimalAndroidProject();
    await buildAndInstall();
    
    console.log('🎉 CodeSurfer MobileIDE is ready on your Pixel 6 emulator!');
    
  } catch (error) {
    console.error('❌ Process failed:', error.message);
  }
};

// Run the fix
fixAndBuild();
