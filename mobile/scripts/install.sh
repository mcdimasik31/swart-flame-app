#!/usr/bin/env bash
set -euo pipefail
# Resolve the native module matrix from the exact Expo release before npm resolves peers.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
expo_version="$(node -p "require('./package.json').dependencies.expo")"
npm pack "expo@$expo_version" --pack-destination "$tmp" --silent
tar -xzf "$tmp/expo-$expo_version.tgz" -C "$tmp" package/bundledNativeModules.json
node scripts/resolve-deps.cjs "$tmp/package/bundledNativeModules.json"
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
npm ci --no-audit --no-fund
node -p "'TypeScript installed: '+require('typescript/package.json').version"
npx expo install --check
npm ls react react-native react-native-svg expo-asset expo-constants lucide-react-native
