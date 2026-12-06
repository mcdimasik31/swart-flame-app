import {requireOptionalNativeModule} from 'expo';
type NativeUpdater={
 download:(url:string,hash:string,versionCode:number)=>Promise<void>;
 progress:()=>number;
 cancel:()=>void;
 install:(hash:string,versionCode:number)=>Promise<string>;
};
export default requireOptionalNativeModule<NativeUpdater>('SfUpdater');
