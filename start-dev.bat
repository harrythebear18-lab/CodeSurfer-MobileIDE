@echo off
echo 🚀 Starting CodeSurfer MobileIDE...
echo.

REM Clear any existing processes
taskkill /F /IM node.exe 2>nul

REM Clear caches
if exist ".expo" rmdir /S /Q ".expo"
if exist "node_modules\.cache" rmdir /S /Q "node_modules\.cache"

REM Create required directories
mkdir ".expo\metro\externals\node\sea" 2>nul

REM Start the development server
echo 📱 Starting Expo development server...
npx expo start --clear --web

pause