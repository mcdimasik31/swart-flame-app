from pathlib import Path
from PIL import Image, ImageOps
root=Path(__file__).resolve().parents[1]
assets=root/'assets'
source=Image.open(assets/'brand.jpg').convert('RGB')
# The previous JPEG has visible light edge artifacts. Remove the outer border.
w,h=source.size
margin=max(2,round(min(w,h)*.055))
source=source.crop((margin,margin,w-margin,h-margin))
bg=(26,26,26)
# Opaque legacy icon with clean edges; adaptive icon foreground in central safe area.
def canvas(size, art, ratio, transparent=False):
    mode='RGBA' if transparent else 'RGB'
    out=Image.new(mode,(size,size),(0,0,0,0) if transparent else bg)
    image=ImageOps.contain(art,(round(size*ratio),round(size*ratio)),Image.Resampling.LANCZOS)
    out.paste(image,((size-image.width)//2,(size-image.height)//2))
    return out
canvas(512,source,1).save(assets/'brand.png')
canvas(1024,source,.90).save(assets/'icon.png')
canvas(1024,source,.61,True).save(assets/'adaptive-icon.png')
fontfile=assets/'Vasek.ttf'
module=root/'src'/'vasek.generated.ts'
if fontfile.exists() and fontfile.read_bytes()[:4] in (b'\x00\x01\x00\x00',b'OTTO',b'true'):
    module.write_text("export const vasekFamily='Vasek';\nexport const vasekFonts:Record<string,number>={Vasek:require('../assets/Vasek.ttf')};\n",encoding='utf-8')
else:
    module.write_text("export const vasekFamily='Montserrat_700Bold_Italic';\nexport const vasekFonts:Record<string,number>={};\n",encoding='utf-8')
    print('Vasek.ttf not supplied; using Montserrat italic fallback.')
