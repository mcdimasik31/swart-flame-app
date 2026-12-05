const fs=require('node:fs');
const native=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
const names=['react-native-reanimated','react-native-worklets','react-native-svg','react-native-safe-area-context','expo-font','expo-audio','expo-asset','expo-document-picker','expo-notifications','expo-haptics','expo-image','expo-splash-screen','expo-build-properties','expo-system-ui','expo-constants','expo-localization','@react-native-async-storage/async-storage','@react-native-community/slider'];
for(const name of names){
  if(typeof native[name]!=='string')throw Error('Missing Expo SDK dependency: '+name);
  pkg.dependencies[name]=native[name];
}
pkg.overrides={...pkg.overrides,'expo-asset':'$expo-asset','expo-constants':'$expo-constants'};
fs.writeFileSync('package.json',JSON.stringify(pkg,null,2)+'\n');
