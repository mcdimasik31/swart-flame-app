#!/usr/bin/env bash
# GitHub-hosted Linux runner. Keep the NDK version required by the current Expo/RN build.
set -euo pipefail
version=27.1.12297006
sdk="${ANDROID_HOME:?ANDROID_HOME is required}"
ndk="$sdk/ndk/$version"
valid() {
  test -f "$ndk/source.properties" &&
  grep -Eq '^Pkg\.Revision[[:space:]]*=[[:space:]]*27\.1\.12297006[[:space:]]*$' "$ndk/source.properties" &&
  test -x "$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/clang" &&
  test -f "$ndk/build/cmake/android.toolchain.cmake"
}
if valid; then
  echo "Android NDK $version is already available."
  exit 0
fi
manager="$(command -v sdkmanager)"
for attempt in 1 2 3; do
  echo "Installing Android NDK $version (attempt $attempt/3)"
  # Remove only this incomplete SDK package and the SDK manager's temporary downloads.
  rm -rf -- "$ndk" "$sdk/.temp"
  if timeout 270 "$manager" --sdk_root="$sdk" "ndk;$version" && valid; then
    echo "Verified Android NDK $version"
    exit 0
  fi
  df -h "$sdk"
  if [ "$attempt" -lt 3 ]; then sleep "$((attempt * 10))"; fi
done
echo "::error::NDK $version could not be installed or its files are incomplete."
exit 1
