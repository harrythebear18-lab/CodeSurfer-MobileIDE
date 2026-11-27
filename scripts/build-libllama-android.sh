#!/bin/bash
# Cross-compile libllama.so for Android arm64-v8a (S24 Ultra)
# Run this on a Linux/Mac/WSL host with Android NDK installed
#
# Usage:
#   export ANDROID_NDK=/path/to/android-sdk/ndk/26.x.x
#   ./build-libllama-android.sh
#
# Output:
#   libllama.so copied to android/app/src/main/jniLibs/arm64-v8a/

set -e

# === Configuration ===
ANDROID_NDK="${ANDROID_NDK:-$ANDROID_HOME/ndk/26.1.10909125}"
ANDROID_ABI="arm64-v8a"
ANDROID_PLATFORM="android-28"
LLAMA_CPP_DIR="${LLAMA_CPP_DIR:-../llama.cpp}"
OUTPUT_DIR="../android/app/src/main/jniLibs/${ANDROID_ABI}"

echo "============================================"
echo "  Building libllama.so for ${ANDROID_ABI}"
echo "============================================"
echo "NDK:       ${ANDROID_NDK}"
echo "ABI:       ${ANDROID_ABI}"
echo "Platform:  ${ANDROID_PLATFORM}"
echo "Source:    ${LLAMA_CPP_DIR}"
echo "Output:    ${OUTPUT_DIR}"
echo ""

# === Verify NDK ===
if [ ! -d "${ANDROID_NDK}" ]; then
    echo "ERROR: Android NDK not found at ${ANDROID_NDK}"
    echo "Set ANDROID_NDK environment variable to your NDK path"
    echo "Example: export ANDROID_NDK=/home/user/Android/Sdk/ndk/26.1.10909125"
    exit 1
fi

TOOLCHAIN="${ANDROID_NDK}/build/cmake/android.toolchain.cmake"
if [ ! -f "${TOOLCHAIN}" ]; then
    echo "ERROR: CMake toolchain not found at ${TOOLCHAIN}"
    exit 1
fi

# === Verify llama.cpp source ===
if [ ! -d "${LLAMA_CPP_DIR}" ]; then
    echo "ERROR: llama.cpp source not found at ${LLAMA_CPP_DIR}"
    echo "Clone it: git clone https://github.com/ggerganov/llama.cpp.git"
    exit 1
fi

# === Build ===
BUILD_DIR="${LLAMA_CPP_DIR}/build-android-${ANDROID_ABI}"

echo ">> Configuring CMake..."
cmake \
    -DCMAKE_TOOLCHAIN_FILE="${TOOLCHAIN}" \
    -DANDROID_ABI="${ANDROID_ABI}" \
    -DANDROID_PLATFORM="${ANDROID_PLATFORM}" \
    -DBUILD_SHARED_LIBS=ON \
    -DGGML_OPENMP=OFF \
    -DGGML_VULKAN=ON \
    -DLLAMA_CURL=OFF \
    -DCMAKE_BUILD_TYPE=Release \
    -B "${BUILD_DIR}" \
    -S "${LLAMA_CPP_DIR}"

echo ""
echo ">> Building (this may take a while)..."
cmake --build "${BUILD_DIR}" --config Release -j$(nproc)

# === Copy output ===
echo ""
echo ">> Copying shared libraries to jniLibs..."

mkdir -p "${OUTPUT_DIR}"

# Find and copy all .so files
SO_FILES=$(find "${BUILD_DIR}" -name "*.so" -type f)
if [ -z "${SO_FILES}" ]; then
    echo "ERROR: No .so files found in build output"
    exit 1
fi

for so_file in ${SO_FILES}; do
    filename=$(basename "${so_file}")
    echo "   Copying: ${filename}"
    cp "${so_file}" "${OUTPUT_DIR}/${filename}"
done

echo ""
echo "============================================"
echo "  BUILD COMPLETE"
echo "============================================"
echo ""
echo "Shared libraries installed to:"
ls -la "${OUTPUT_DIR}/"
echo ""
echo "Next steps:"
echo "  1. Run: ./gradlew assembleRelease"
echo "  2. Copy APK to USB drive /binaries/"
echo "  3. Plug USB into S24 Ultra"
echo "  4. Install APK via package installer"
echo ""
