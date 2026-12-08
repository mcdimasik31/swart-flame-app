const fs=require('node:fs');
const names=[
  "react-native-reanimated",
  "react-native-worklets",
  "react-native-svg",
  "react-native-safe-area-context",
  "expo-font",
  "expo-secure-store",
  "expo-audio",
  "expo-video",
  "expo-asset",
  "expo-document-picker",
  "expo-crypto",
  "expo-file-system",
  "expo-notifications",
  "expo-haptics",
  "expo-image",
  "expo-image-manipulator",
  "expo-splash-screen",
  "expo-build-properties",
  "expo-system-ui",
  "expo-constants",
  "@react-native-async-storage/async-storage",
  "@react-native-community/slider"
];
function resolveDependencies(pkg,native){
  const dependencies={...pkg.dependencies};
  const devDependencies={...pkg.devDependencies};
  // Expo also validates development tools, not only native modules.
  devDependencies.typescript=typeof native.typescript==='string' && native.typescript.trim() ? native.typescript : '~6.0.3';
  if(typeof native['@types/react']==='string' && native['@types/react'].trim())devDependencies['@types/react']=native['@types/react'];
  for(const name of names){
    const spec=native[name];
    if(typeof spec!=='string'||!spec.trim())throw Error('Missing Expo SDK dependency: '+name);
    dependencies[name]=spec;
  }
  for(const name of ['expo-asset','expo-constants']){
    if(!/^~?57\./.test(dependencies[name]))throw Error('Unexpected SDK 57 dependency: '+name+' '+dependencies[name]);
  }
  // npm direct-dependency overrides must use the identical spec.
  // Literal specs avoid npm's failing $reference resolution.
  const overrides={...pkg.overrides};
  for(const name of ['expo-asset','expo-constants'])overrides[name]=dependencies[name];
  return {...pkg,dependencies,devDependencies,overrides};
}
if(require.main===module){
  const native=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
  const next=resolveDependencies(pkg,native);
  fs.writeFileSync('package.json',JSON.stringify(next,null,2)+'\n');
  console.log('Resolved Expo dependency matrix:');
  console.log(JSON.stringify(next.dependencies,null,2));
  console.log('Development tools:',JSON.stringify(next.devDependencies));
  console.log('Literal overrides:',JSON.stringify(next.overrides));
}
module.exports={resolveDependencies,names};
