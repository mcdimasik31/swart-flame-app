module.exports = ({ config }) => ({
  ...config,
  name: "Swart Flame",
  slug: "swart-flame",
  scheme: process.env.SF_PRODUCTION === "1" ? "swartflame" : "swartflame-preview",
  version: "1.0.0",
  orientation: "default",
  userInterfaceStyle: "dark",
  icon: "./assets/icon.png",
  platforms: ["android"],
  android: {
    package: process.env.SF_PRODUCTION === "1" ? "com.swartflame.app" : "com.swartflame.app.debug",
    versionCode: 40,
    ...(process.env.SF_PRODUCTION === "1" && process.env.SF_GOOGLE_SERVICES_JSON ? {googleServicesFile:'./google-services.json'} : {}),
    adaptiveIcon: {foregroundImage:"./assets/adaptive-icon.png",backgroundColor:"#000000"},
    allowBackup: false,
    ...(process.env.SF_PRODUCTION === "1" ? {permissions:['android.permission.REQUEST_INSTALL_PACKAGES']} : {}),
    blockedPermissions: ["android.permission.READ_PHONE_STATE","android.permission.READ_SMS","android.permission.RECEIVE_SMS","android.permission.SEND_SMS"]
  },
  plugins: [
    ["expo-build-properties", {android:{minSdkVersion:26,compileSdkVersion:36,targetSdkVersion:36,buildToolsVersion:"36.0.0"}}],
    ["expo-splash-screen",{image:"./assets/splash-blank.png",imageWidth:96,backgroundColor:"#000000"}],
    ["expo-audio",{enableBackgroundPlayback:true,enableBackgroundRecording:false,recordAudioAndroid:true,microphonePermission:'Разрешите запись голосовых сообщений Swart Flame'}],
    ["expo-notifications",{color:"#FFC107",icon:"./assets/notification-icon.png",defaultChannel:"sf_v2_news",sounds:["./assets/notification_swart_flame.wav"]}],
    "expo-secure-store"
  ],
  extra:{catalogUrl:process.env.SF_CATALOG_URL || "",supabaseUrl:(process.env.SF_SUPABASE_URL || "").trim(),supabaseKey:(process.env.SF_SUPABASE_PUBLISHABLE_KEY || "").trim(),eas:{projectId:process.env.SF_PRODUCTION === "1" ? (process.env.SF_EXPO_PROJECT_ID || "") : ""}}
});
