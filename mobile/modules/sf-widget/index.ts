import {requireOptionalNativeModule} from 'expo';
export type WidgetSize='small'|'medium'|'large';
type WidgetModule={
 bind:(owner:string)=>boolean;
 setEnabled:(owner:string,enabled:boolean)=>void;
 updateDashboard:(owner:string,json:string)=>void;
 requestPin:(size:WidgetSize)=>boolean;
};
export default requireOptionalNativeModule<WidgetModule>('SfWidget');
