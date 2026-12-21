# Builds index.html (one self-contained page) from template.html, spots.json, cards.json,
# gwent-save.js, icons.js and witcher3map's gwent player markers.
import json, os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
rd = lambda n: open(os.path.join(here, n), encoding='utf-8').read()
spots = json.loads(rd('spots.json'))
gen = subprocess.check_output([sys.executable, '-I', os.path.join(here, 'build_generic.py'),
                               os.path.join(here, 'witcher3map-markers.json'), os.path.join(here, 'spots.json')]).decode()
# one entry per card type: name, faction (or Leader), expansion, and the collection indices that count as owning it
art = json.loads(rd('card-art.json'))  # wiki card-face thumbnails (the in-game card look)
types = {}
for c in json.loads(rd('cards.json')):
    if c['dlc'] == 'bonus':
        continue
    t = types.setdefault(c['name'], {'n': c['name'], 'f': 'Leader' if c['leader'] else c['faction'], 'd': c['dlc'], 'a': art.get(c['name'], ''), 'i': []})
    t['i'].append(c['index'])
js = lambda s: s.replace('</script', '<\\/script')
t = rd('template.html')
t = t.replace('/*SPOTS*/[]', json.dumps(spots, ensure_ascii=False))
t = t.replace('/*GENERIC*/{}', gen)
t = t.replace('/*CARDS*/[]', json.dumps(list(types.values()), ensure_ascii=False))
t = t.replace('/*SAVEJS*/', js(rd('gwent-save.js')))
t = t.replace('/*ICONSJS*/', js(rd('icons.js')) if os.path.exists(os.path.join(here, 'icons.js')) else '')
open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(t)
print('cards:', len(types), 'generic:', {k: len(v) for k, v in json.loads(gen).items()})
