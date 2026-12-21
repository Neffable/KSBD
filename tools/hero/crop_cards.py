"""Crop the home-page lore card art from the official maps by Abbadon.

    python3 tools/hero/crop_cards.py docs/assets/art

PIL writes no EXIF unless asked, so the crops carry no metadata.
"""
import sys
from PIL import Image
# (name, file, thumb-coords centre x, y, width) in the 1200-wide thumbnails; 16:9
C = [
 ("cosmology","throne.jpg",140,78,250),
 ("places","throne.jpg",560,165,420),
 ("seven","ashton-and-the-shades.jpg",510,255,180),
 ("characters","ashton-and-the-shades.jpg",150,150,300),
 ("factions","ashton-and-the-shades.jpg",840,460,200),
 ("peoples","ashton-and-the-shades.jpg",80,545,180),
 ("martial-arts","ashton-and-the-shades.jpg",210,790,230),
 ("glossary","ashton-and-the-shades.jpg",150,40,300),
]
out=sys.argv[1]; prev=sys.argv[2] if len(sys.argv)>2 else None
tiles=[]
for n,f,cx,cy,w in C:
    im=Image.open('docs/assets/maps/'+f).convert('RGB')
    s=im.width/1200; h=w*9/16
    box=[int((cx-w/2)*s),int((cy-h/2)*s),int((cx+w/2)*s),int((cy+h/2)*s)]
    box[1]=max(0,box[1]); 
    c=im.crop(box).resize((560,315),Image.LANCZOS)
    c.save(f'{out}/{n}.jpg',quality=80,progressive=True)
    tiles.append(c)
if prev:
    sheet=Image.new('RGB',(560*2,315*4))
    for i,t in enumerate(tiles): sheet.paste(t,((i%2)*560,(i//2)*315))
    sheet.save(prev)

# Wide banner for the rules index: the lower panel of the Ashton map
im = Image.open('docs/assets/maps/ashton-and-the-shades.jpg').convert('RGB')
s = im.width / 1200
im.crop((0, int(480 * s), im.width, int((480 + 350) * s))).resize((1600, 467), Image.LANCZOS) \
    .save(f'{out}/banner-ashton.jpg', quality=80, progressive=True)
