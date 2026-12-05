module.exports = ({ config }) => ({
  ...config,
  name: "Swart Flame",
  slug: "swart-flame",
  version: "1.0.0",
  orientation: "default",
  userInterfaceStyle: "dark",
  icon: "./assets/icon.png",
  platforms: ["android"],
  android: {
    package: process.env.SF_PRODUCTION === "1" ? "com.swartflame.app" : "com.swartflame.app.debug",
    versionCode: 5,
    ...(process.env.SF_GOOGLE_SERVICES_JSON ? {googleServicesFile:'./google-services.json'} : {}),
    adaptiveIcon: {foregroundImage:"./assets/adaptive-icon.png",backgroundColor:"#1A1A1A"},
    allowBackup: false,
    blockedPermissions: ["android.permission.RECORD_AUDIO"]
  },
  plugins: [
    ["expo-build-properties", {android:{minSdkVersion:26,compileSdkVersion:36,targetSdkVersion:36,buildToolsVersion:"36.0.0"}}],
    ["expo-splash-screen",{image:"./assets/adaptive-icon.png",imageWidth:80,backgroundColor:"#1A1A1A"}],
    ["expo-audio",{enableBackgroundPlayback:true,enableBackgroundRecording:false,recordAudioAndroid:false,microphonePermission:false}],
    ["expo-notifications",{color:"#FFC107",icon:"./assets/notification-icon.png",defaultChannel:"news"}],
    "expo-secure-store"
  ],
  extra:{catalogUrl:process.env.SF_CATALOG_URL || "",supabaseUrl:process.env.SF_SUPABASE_URL || "",supabaseKey:process.env.SF_SUPABASE_PUBLISHABLE_KEY || "",eas:{projectId:process.env.SF_EXPO_PROJECT_ID || ""}}
});
