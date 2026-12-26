"""Construit public/fonts/space-grotesk-vecteurs-var.woff2 : la flèche de vecteur (U+20D7).

Pourquoi : aucune police d'un téléphone Android ne tient à la fois une lettre et U+20D7. Le
navigateur cherche UNE police pour le couple « lettre + flèche », n'en trouve pas, et
affiche un carré à la place de la flèche : « i□ » pour i⃗. Cette face porte les deux : les
lettres de Space Grotesk, et une flèche dessinée ici, posée au-dessus de chacune.

    pip install fonttools brotli
    python scripts/fonts/space-grotesk-vecteurs.py \\
      public/fonts/space-grotesk-latin-var.woff2 NotoSansMath-Regular.ttf \\
      public/fonts/space-grotesk-vecteurs-var.woff2

NotoSansMath-Regular.ttf vient du paquet Debian « fonts-noto-core » (Ω, Δ et 𝒢 seulement).
Les deux sources sont sous licence SIL OFL 1.1, et la face produite aussi. Une fonte qui
change CHANGE DE NOM de fichier (`scripts/vercel-routes.mjs`) : elle est servie immuable.
"""
import copy, sys
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
SRC, MATH, OUT = sys.argv[1:4]
LETTERS = [*range(0x41,0x5B), *range(0x61,0x7B), *range(0x30,0x3A), 0x27, 0x28, 0x29, 0x2032, 0x2033]
f = TTFont(SRC)
o = subset.Options(); o.layout_features = []; o.name_IDs = ['*']; o.notdef_outline = True; o.glyph_names = True
s = subset.Subsetter(o); s.populate(unicodes=LETTERS); s.subset(f)
for t in ('GSUB','GPOS','GDEF','HVAR'):
    if t in f: del f[t]
cmap = f.getBestCmap(); glyf = f['glyf']; order = f.getGlyphOrder(); extra = {}
def add(name, glyph, adv, cp):
    order.append(name); glyf.glyphs[name] = glyph; f['hmtx'][name] = (adv, 0); f['gvar'].variations[name] = []; extra[cp] = name
def rect(p, pts):
    p.moveTo(pts[0]); [p.lineTo(x) for x in pts[1:]]; p.closePath()
# flèche : hampe + deux barbes, centrée sur x = 0, posée 60 unités au-dessus du sommet
W, T, Y, H = 210, 54, 150, 88
p = TTGlyphPen(None)
rect(p, [(-W, Y-T/2), (-W, Y+T/2), (W-30, Y+T/2), (W-30, Y-T/2)])
rect(p, [(W+14, Y), (W-H-8, Y+H+18), (W-H-40, Y+H-12), (W-52, Y)])
rect(p, [(W+14, Y), (W-52, Y), (W-H-40, Y-H+12), (W-H-8, Y-H-18)])
add('uni20D7', p.glyph(), 0, 0x20D7)
# indices : la lettre de la même police, réduite (elle suit la graisse)
INDICES = {0x2080:'0',0x2081:'1',0x2082:'2',0x2083:'3',0x2084:'4',0x2099:'n',0x1D62:'i'}
for cp, base in INDICES.items():
    g = cmap[ord(base)]; p = TTGlyphPen(f.getGlyphSet()); p.addComponent(g, (0.6,0,0,0.6,0,-120))
    add('uni%04X' % cp, p.glyph(), round(f['hmtx'][g][0]*0.6), cp)
# Ω Δ et 𝒢 : Noto Sans Math (SIL OFL 1.1)
m = TTFont(MATH); mc = m.getBestCmap(); gs = m.getGlyphSet()
for cp in (0x3A9, 0x394, 0x1D4A2):
    p = TTGlyphPen(None); gs[mc[cp]].draw(p); add('u%05X' % cp, p.glyph(), m['hmtx'][mc[cp]][0], cp)
f.setGlyphOrder(order); glyf.glyphOrder = order; f['maxp'].numGlyphs = len(order)
for t in f['cmap'].tables:
    for cp, n in extra.items():
        if cp <= 0xFFFF or t.format == 12: t.cmap[cp] = n
if not any(t.format == 12 for t in f['cmap'].tables):
    from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
    t = CmapSubtable.newSubtable(12); t.platformID, t.platEncID, t.language = 3, 10, 0
    t.cmap = {**cmap, **extra}; f['cmap'].tables.append(t)
for n in extra.values():
    g = glyf[n]; g.recalcBounds(glyf); a, _ = f['hmtx'][n]; f['hmtx'][n] = (a, getattr(g,'xMin',0))
# ancres mesurées à la graisse du texte (400)
inst = instancer.instantiateVariableFont(copy.deepcopy(f), {'wght': 400}); ig = inst.getGlyphSet(); pos = []
for cp, n in sorted(f.getBestCmap().items()):
    if n == 'uni20D7': continue
    b = BoundsPen(ig); ig[n].draw(b)
    # au-dessus d'un indice, la flèche reste à la hauteur des capitales : elle ne coupe pas le chiffre
    if b.bounds: pos.append(f'  pos base {n} <anchor {round((b.bounds[0]+b.bounds[2])/2)} {700 if cp in INDICES else round(b.bounds[3])}> mark @HAUT;')
fea = 'languagesystem DFLT dflt; languagesystem latn dflt;\nmarkClass uni20D7 <anchor 0 0> @HAUT;\nfeature mark {\n' + '\n'.join(pos) + '\n} mark;\n'
addOpenTypeFeaturesFromString(f, fea)
for r in f['name'].names:
    if r.nameID in (1,3,4,6,16): r.string = r.toUnicode().replace('Space Grotesk','Space Grotesk Vecteurs').replace('SpaceGrotesk','SpaceGroteskVecteurs')
f['name'].setName('This Font Software is licensed under the SIL Open Font License, Version 1.1. https://openfontlicense.org', 13, 3, 1, 0x409)
f.flavor = 'woff2'; f.save(OUT)
import os; print(OUT, os.path.getsize(OUT), 'octets', len(order), 'glyphes', f['hhea'].ascent, f['hhea'].descent)
