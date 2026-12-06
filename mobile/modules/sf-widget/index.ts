import {requireOptionalNativeModule} from 'expo';
type WidgetModule={
 bind:(owner:string)=>boolean;
 setEnabled:(owner:string,enabled:boolean)=>void;
 update:(owner:string,balance:string,level:string,tasks:string)=>void;
 requestPin:()=>boolean;
};
export default requireOptionalNativeModule<WidgetModule>('SfWidget');
