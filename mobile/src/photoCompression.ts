import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import {File} from 'expo-file-system';
export async function compressedPhoto(uri:string,mime:string){
 const source=new File(uri);
 if(source.size<1||source.size>15*1024*1024)throw Error('Фото до 15 МБ');
 if(mime!=='image/jpeg'||source.size<1024*1024)return {uri,mime,ext:mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg',size:source.size};
 const context=ImageManipulator.manipulate(uri);
 const original=await context.renderAsync();
 const max=Math.max(original.width,original.height),ratio=Math.min(1,2400/max);
 const resized=ratio<1?await ImageManipulator.manipulate(original).resize({width:Math.max(1,Math.round(original.width*ratio)),height:Math.max(1,Math.round(original.height*ratio))}).renderAsync():original;
 const result=await resized.saveAsync({format:SaveFormat.JPEG,compress:0.84});
 const output=new File(result.uri);
 if(output.size>0&&output.size<source.size)return {uri:result.uri,mime,ext:'jpg',size:output.size};
 try{output.delete();}catch{}
 return {uri,mime,ext:'jpg',size:source.size};
}
