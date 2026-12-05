module.exports = ({ config }) => ({
  ...config,
  name: "Swart Flame",
  slug: "swart-flame",
  version: "1.0.0",
  orientation: "default",
  userInterfaceStyle: "automatic",
  icon: "./assets/brand.png",
  platforms: ["android"],
  android: {
    package: process.env.SF_PRODUCTION === "1" ? "com.swartflame.app" : "com.swartflame.app.debug",
    versionCode: 2,
    allowBackup: false,
    blockedPermissions: ["android.permission.RECORD_AUDIO"]
  },
  plugins: [
    ["expo-build-properties", {android:{minSdkVersion:26,compileSdkVersion:36,targetSdkVersion:36,buildToolsVersion:"36.0.0"}}],
    ["expo-splash-screen",{image:"./assets/brand.png",imageWidth:160,backgroundColor:"#1A1A1A"}],
    ["expo-audio",{enableBackgroundPlayback:true,enableBackgroundRecording:false,recordAudioAndroid:false,microphonePermission:false}],
    ["expo-notifications",{color:"#FFC107"}]
  ],
  extra:{catalogUrl:process.env.SF_CATALOG_URL || ""}
});
