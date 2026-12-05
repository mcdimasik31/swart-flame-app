from pathlib import Path
from PIL import Image, ImageOps, ImageDraw
import shutil
root=Path(__file__).resolve().parents[1]
assets=root/'assets'
original=assets/'brand-original.png'
if original.exists():
    with Image.open(original) as im: im.verify()
    shutil.copyfile(original,assets/'brand.png')
    source=Image.open(original).convert('RGBA')
    print('Using original PNG without resampling or cropping:',source.size)
else:
    source=Image.open(assets/'brand.jpg').convert('RGBA')
    source.save(assets/'brand.png')
    print('Original PNG not yet uploaded; using existing logo at its native resolution.')
bg=(26,26,26)
# Android launcher assets are generated separately from the original in-app image.
def canvas(size, art, ratio, transparent=False):
    mode='RGBA' if transparent else 'RGB'
    out=Image.new(mode,(size,size),(0,0,0,0) if transparent else bg)
    image=ImageOps.contain(art,(round(size*ratio),round(size*ratio)),Image.Resampling.LANCZOS)
    out.paste(image,((size-image.width)//2,(size-image.height)//2),image)
    return out
icon_source=source
if not original.exists():
    w,h=source.size
    margin=max(2,round(min(w,h)*.055))
    icon_source=source.crop((margin,margin,w-margin,h-margin))
canvas(1024,icon_source,.90).save(assets/'icon.png')
canvas(1024,icon_source,.61,True).save(assets/'adaptive-icon.png')
# Monochrome Android status-bar icon: white flame silhouette on transparent PNG.
im=Image.new('RGBA',(96,96),(0,0,0,0))
d=ImageDraw.Draw(im)
d.polygon([(49,5),(67,32),(64,44),(79,33),(85,58),(77,77),(64,89),(38,89),(20,77),(12,57),(21,36),(29,48),(36,24)],fill=(255,255,255,255))
d.polygon([(50,47),(63,65),(61,75),(50,82),(39,75),(37,65)],fill=(0,0,0,0))
im.save(assets/'notification-icon.png')
fontfile=assets/'Vasek.ttf'
module=root/'src'/'vasek.generated.ts'
if fontfile.exists() and fontfile.read_bytes()[:4] in (b'\x00\x01\x00\x00',b'OTTO',b'true'):
    module.write_text("export const vasekFamily='Vasek';\nexport const vasekFonts:Record<string,number>={Vasek:require('../assets/Vasek.ttf')};\n",encoding='utf-8')
else:
    module.write_text("export const vasekFamily='Montserrat_700Bold_Italic';\nexport const vasekFonts:Record<string,number>={};\n",encoding='utf-8')
    print('Vasek.ttf not supplied; using Montserrat italic fallback.')
