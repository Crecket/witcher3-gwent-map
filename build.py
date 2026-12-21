# Builds index.html from template.html, spots.json and witcher3map's gwent player markers.
import json, subprocess, sys, os
here = os.path.dirname(os.path.abspath(__file__))
spots = open(os.path.join(here, 'spots.json')).read()
gen = subprocess.check_output([sys.executable, '-I', os.path.join(here, 'build_generic.py'), os.path.join(here, 'witcher3map-markers.json'), os.path.join(here, 'spots.json')]).decode()
t = open(os.path.join(here, 'template.html')).read()
t = t.replace('/*SPOTS*/[]', json.dumps(json.loads(spots))).replace('/*GENERIC*/{}', gen)
open(os.path.join(here, 'index.html'), 'w').write(t)
print('generic:', {k: len(v) for k, v in json.loads(gen).items()})
