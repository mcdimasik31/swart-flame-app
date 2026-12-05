#!/usr/bin/env bash
set -euo pipefail
# Resolve the native module matrix from the exact Expo release before npm resolves peers.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
expo_version="$(node -p "require('./package.json').dependencies.expo")"
npm pack "expo@$expo_version" --pack-destination "$tmp" --silent
tar -xzf "$tmp/expo-$expo_version.tgz" -C "$tmp" package/bundledNativeModules.json
node scripts/resolve-deps.cjs "$tmp/package/bundledNativeModules.json"
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi
npx expo install --check
npm ls react react-native react-native-svg expo-asset expo-constants lucide-react-native
