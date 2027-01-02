"""Packs the game's own art and fonts, small, into src/art.json. Reads ring-puzzle, never writes to it.
   python art-src/make-art.py "C:/Unity Projects/ring-puzzle" """
import base64, io, json, os, sys
from PIL import Image
G = sys.argv[1]; S = G + '/assets/skins/gummy/'; T = G + '/RingPuzzle/Assets/_Project/Art/'
here = os.path.dirname(os.path.abspath(__file__)); art = {}
def put(name, im, w, q=86, crop=True):
    im = im.convert('RGBA')
    if crop: im = im.crop(im.getchannel('A').getbbox())
    h = round(im.height * w / im.width); im = im.resize((w, h), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); art[name] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
for c in 'aqua berry blue lime orange vanilla'.split(): put('strip_' + c, Image.open(f'{T}Gummy/Textures/flavour_{c}.png'), 360)
for n, w in dict(link_clasp=100, link_clasp_gear=110, link_clasp_open=130, link_frost=120, link_frost_cracked=120, lock_closed=110, lock_open=110, key=80, needle_arrow=420, peppermint_arrow=150, sleepy_zz=110, fizz_aura=256, wafer=240, wafer_pivot=70, face_happy=130, face_joy=130, face_sleepy=130, face_worried=130).items():
    put(n, Image.open(f'{S}sprites/{n}.png'), w)
for n, w in dict(pip_idle=130, popsy_idle=200, popsy_cheer=200, popsy_sad=200, popsy_thinking=200, popsy_wave=220).items(): put(n, Image.open(f'{S}ui4/mascot/{n}.png'), w)
put('hand', Image.open(S + 'ui/hand_pointer.png'), 120); put('logo', Image.open(S + 'brand/logo_gummy_rings.png'), 260); put('star', Image.open(S + 'ui/star_full.png'), 72); put('star_empty', Image.open(S + 'ui/star_empty.png'), 72)
put('icon', Image.open(S + 'brand/icon_1024.png'), 64, crop=False)
from fontTools import subset
for n in ('Fredoka-Bold', 'Nunito-Bold'):
    o = subset.Options(); o.flavor = 'woff2'; f = subset.load_font(f'{T}Fonts/{n}.ttf', o); s = subset.Subsetter(o)
    s.populate(unicodes=list(range(32, 127)) + [0xA0, 0xB7, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026, 0x2192]); s.subset(f)
    b = io.BytesIO(); subset.save_font(f, b, o); art[n] = 'data:font/woff2;base64,' + base64.b64encode(b.getvalue()).decode()
json.dump(art, open(here + '/../src/art.json', 'w'), indent=0)
for k, v in art.items(): print(k, len(v) * 3 // 4096, 'KB', end=' | ')
print('\ntotal', sum(map(len, art.values())) // 1024, 'KB')
