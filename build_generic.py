import json,sys,math
a=json.load(open(sys.argv[1]))
spec=json.load(open(sys.argv[2]))
mapkey={'hos_velen':'v','skellige':'s','white_orchard':'w','toussaint':'t'}
out={k:[] for k in mapkey.values()}
for x in a:
    if x['cat']!='gwent' or x['map'] not in mapkey: continue
    k=mapkey[x['map']]
    title=x['keys'][1].split('.')[-1] if len(x['keys'])>1 else 'player'
    for c in x['coords']:
        if any(s['m']==k and math.dist(s['c'],c)<1.2 for s in spec): continue
        out[k].append({'c':c,'who':title})
json.dump(out,sys.stdout)
