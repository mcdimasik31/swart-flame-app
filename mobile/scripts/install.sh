#!/usr/bin/env bash
set -euo pipefail
npm install
npx expo install react-native-reanimated react-native-worklets react-native-svg react-native-safe-area-context expo-font expo-audio expo-document-picker expo-notifications expo-haptics expo-image expo-splash-screen expo-build-properties expo-system-ui expo-constants expo-localization @react-native-async-storage/async-storage @react-native-community/slider
npx expo install --check
