from pathlib import Path
from PIL import Image, ImageOps, ImageDraw
root=Path(__file__).resolve().parents[1]
assets=root/'assets'
# Preserve the supplied logo and proportions; generate the square 4K asset at build time.
original=next((p for p in (assets/'brand-original.jpg',assets/'brand-original.png') if p.exists()),None)
if original is not None:
    with Image.open(original) as im: im.verify()
    source=Image.open(original).convert('RGBA')
    if source.width!=source.height:
        raise ValueError('The brand source must be square')
    source.resize((4096,4096),Image.Resampling.LANCZOS).save(assets/'brand.png')
    print('Brand: 4096 x 4096, source:', source.size)
else:
    source=Image.open(assets/'brand.jpg').convert('RGBA')
    source.save(assets/'brand.png')
    print('Brand: original not uploaded, using existing preview asset.')
bg=(0,0,0)
# Android launcher assets are generated separately from the original in-app image.
def canvas(size, art, ratio, transparent=False):
    mode='RGBA' if transparent else 'RGB'
    out=Image.new(mode,(size,size),(0,0,0,0) if transparent else bg)
    image=ImageOps.contain(art,(round(size*ratio),round(size*ratio)),Image.Resampling.LANCZOS)
    out.paste(image,((size-image.width)//2,(size-image.height)//2),image)
    return out
icon_source=source
if original is None:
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
fontfile=assets/'Suplexmentary.ttf'
module=root/'src'/'brandFont.generated.ts'
if fontfile.exists():
    if fontfile.read_bytes()[:4] not in (b'\x00\x01\x00\x00',b'OTTO',b'true'):
        raise ValueError('Invalid Suplexmentary.ttf font')
    module.write_text("export const brandFontFamily='Suplexmentary';\nexport const brandFonts:Record<string,number>={Suplexmentary:require('../assets/Suplexmentary.ttf')};\n",encoding='utf-8')
    print('Font: Suplexmentary')
else:
    module.write_text("export const brandFontFamily:string|null=null;\nexport const brandFonts:Record<string,number>={};\n",encoding='utf-8')
    print('Font: Montserrat fallback (Suplexmentary.ttf not uploaded)')

# Android requires a starting window; a transparent icon avoids a second visible logo.
Image.new('RGBA',(96,96),(0,0,0,0)).save(assets/'splash-blank.png')

# Original two-tone chime, synthesized at build time (no external audio).
import math, struct, wave
rate=22050
with wave.open(str(assets/'notification_swart_flame.wav'),'wb') as w:
    w.setparams((1,2,rate,0,'NONE','not compressed'))
    frames=bytearray()
    for i in range(int(rate*.62)):
        t=i/rate
        sample=0.0
        for start,freq in ((0.0,660.0),(.16,990.0)):
            dt=t-start
            if 0<=dt<.46:
                envelope=min(1,dt/.015)*math.exp(-dt*10)*min(1,(.46-dt)/.04)
                sample+=.22*envelope*(math.sin(2*math.pi*freq*dt)+.25*math.sin(2*math.pi*freq*2*dt))
        frames.extend(struct.pack('<h',int(max(-1,min(1,sample))*32767)))
    w.writeframes(frames)
