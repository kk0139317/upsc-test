from pathlib import Path
import json,random,collections,hashlib
root=Path(__file__).resolve().parent.parent
rng=random.Random(20271219)
out=root/'question-bank'/'polity'; out.mkdir(parents=True,exist_ok=True)
DEFAULT='https://www.legislative.gov.in/static/uploads/2025/07/ca7ce5c746fa7480804bbdeb6cb704f0.pdf'
def bi(x):
    a,b=x.split('~',1)
    return {'en':a.strip(),'hi':b.strip()}
def duo(en,hi): return {'en':en,'hi':hi}
groups=[]
for l in (root/'bank-src/concepts.txt').read_text().splitlines():
    if not l.strip(): continue
    if l.startswith('@'):
        t,s,k,*u=l[1:].split('|')
        g=dict(topic=t,chapter=s,kind=bi(k),source=u[0] if u else DEFAULT,items=[])
        groups.append(g)
    else:
        a,b=l.split('|')
        g['items'].append((bi(a),bi(b)))
assert all(len(g['items'])>=4 for g in groups)
def textpair(a,b):
    return duo(a['en']+': '+b['en'],a['hi']+' — '+b['hi'])
def note(g,j):
    a,b=g['items'][j]
    return textpair(a,b)
def explanation(g,ids,lead):
    extra=duo(' Part IXB operates subject to the Supreme Court judgment in Union of India v Rajendra N. Shah (2021), which invalidated its application to State cooperatives while retaining it for multi-State cooperatives and Union Territories.',' भाग IXB को राजेंद्र एन शाह (2021) के फैसले के अधीन पढ़ें। राज्य की सहकारी समितियों पर उसका लागू होना अमान्य हुआ, बहुराज्यीय तथा UT की समितियों पर बचा।') if g['topic']=='Cooperative Societies' else duo('','')
    return duo(lead['en']+'\n'+'\n'.join(note(g,i)['en'] for i in ids)+extra['en'],lead['hi']+'\n'+'\n'.join(note(g,i)['hi'] for i in ids)+extra['hi'])
new=[]
seen=set()
def add(g,stem,opts,answer,exp,kind,neg=False,concepts=None,difficulty='intermediate'):
    assert len(opts)==4 and len(set(x['en'] for x in opts))==4
    key=stem['en']
    if key in seen: return False
    seen.add(key)
    ix=list(range(4));rng.shuffle(ix)
    new.append(dict(topic=g['topic'],chapter=g['chapter'],question=stem,options=[opts[i] for i in ix],answer=ix.index(answer),explanation=exp,format=kind,negative=neg,difficulty=difficulty,sourceType='original',reference=g['source'],concepts=[g['items'][i][0]['en'] for i in (concepts or [])]))
    return True
for g in groups:
    items=g['items']; n=len(items)
    for i,(a,b) in enumerate(items):
        js=[i]+rng.sample([j for j in range(n) if j!=i],3)
        add(g,duo('Which '+g['kind']['en'].lower()+' corresponds to the following description?\n'+b['en'],'नीचे दिए विवरण का सही '+g['kind']['hi']+' चुनें।\n'+b['hi']),[items[j][0] for j in js],0,explanation(g,js,duo('The correct association is listed first below. Compare the related distinctions.','नीचे पहले सही मिलान है। बाकी जुड़े हुए फर्क देखें।')),'Concept association',concepts=js,difficulty='foundation')
# 4 distinct mixed formats: count of matches, count of errors, select correct set, matching permutation.
# Every displayed mismatch is taken from a different entry in the same group.
formats=['Count correct','Count incorrect','Statement combination','Match the pairs','Incorrect pair','Correct pair']
def pairline(g,i,j):
    return textpair(g['items'][i][0],g['items'][j][1])
def liststem(lead,pairs):
    return duo(lead['en']+'\n'+'\n'.join(f'{i+1}. {x["en"]}' for i,x in enumerate(pairs)),lead['hi']+'\n'+'\n'.join(f'{i+1}. {x["hi"]}' for i,x in enumerate(pairs)))
def make(g,mode):
    n=len(g['items'])
    k=4 if mode in ['Match the pairs','Incorrect pair','Correct pair'] else 3
    idx=rng.sample(range(n),k)
    if mode=='Match the pairs':
        perm=idx.copy();rng.shuffle(perm)
        stem=duo('Match List I with List II and select the correct sequence.\nList I\n'+'\n'.join(f'{i+1}. {g["items"][j][0]["en"]}' for i,j in enumerate(idx))+'\nList II\n'+'\n'.join(f'{chr(97+i)}. {g["items"][j][1]["en"]}' for i,j in enumerate(perm)), 'सूची I को सूची II से मिलाकर सही क्रम चुनें।\nसूची I\n'+'\n'.join(f'{i+1}. {g["items"][j][0]["hi"]}' for i,j in enumerate(idx))+'\nसूची II\n'+'\n'.join(f'{chr(97+i)}. {g["items"][j][1]["hi"]}' for i,j in enumerate(perm)))
        correct=tuple(perm.index(j) for j in idx)
        options=[correct];others=set()
        while len(options)<4:
            x=list(correct);rng.shuffle(x);x=tuple(x)
            if x not in options: options.append(x)
        opts=[duo(' · '.join(f'{i+1}-{chr(97+j)}' for i,j in enumerate(x)),' · '.join(f'{i+1}-{chr(97+j)}' for i,j in enumerate(x))) for x in options]
        return add(g,stem,opts,0,explanation(g,idx,duo('These are the correct pairs.','ये सही जोड़ियाँ हैं।')),mode,concepts=idx)
    if mode in ['Correct pair','Incorrect pair']:
        good=rng.randrange(4); neg=mode=='Incorrect pair'
        pairs=[pairline(g,j,j if ((i!=good) if neg else (i==good)) else rng.choice([q for q in range(n) if q!=j])) for i,j in enumerate(idx)]
        # Put the four pairs directly in the options. Include actual first pair in stem-independent signature.
        lead=duo('Which one of the following associations is '+('incorrect' if neg else 'correct')+'?','इनमें से कौन सा मिलान '+('गलत' if neg else 'सही')+' है?')
        sig=lead['en']+'|'+ '|'.join(sorted(x['en'] for x in pairs))
        if sig in seen: return False
        # add uses stem text for uniqueness, so attach group-independent context without giving away answer
        # separate signature for option-based items
        saved=lead['en']
        if saved in seen: seen.remove(saved)
        ok=add(g,lead,pairs,good,explanation(g,idx,duo('Check each association against the correct references below.','हर जोड़ी का सही मिलान नीचे देखें।')),mode,neg,idx)
        if ok: seen.add(sig)
        return ok
    truth=[rng.choice([True,False]) for x in idx]
    pair=[pairline(g,j,j if yes else rng.choice([q for q in range(n) if q!=j])) for j,yes in zip(idx,truth)]
    if mode=='Statement combination':
        lead=duo('Consider the following associations. Which of the numbered pairs are correctly matched?','नीचे दिए मिलानों में कौन सी क्रमांकित जोड़ियाँ सही हैं?')
        combo=tuple(i+1 for i,v in enumerate(truth) if v)
        combos=[combo]
        universe=[tuple(i+1 for i in range(3) if m&(1<<i)) for m in range(8)]
        combos+=rng.sample([x for x in universe if x!=combo],3)
        def label(x):
            if not x:return duo('None','कोई नहीं')
            if len(x)==3:return duo('1, 2 and 3','1, 2 और 3')
            return duo(' and '.join(map(str,x))+' only','केवल '+' और '.join(map(str,x)))
        opts=[label(x) for x in combos];a=0;neg=False
    else:
        neg=mode=='Count incorrect';lead=duo('How many of the following pairs are '+('incorrectly' if neg else 'correctly')+' matched?','नीचे कितनी जोड़ियों का मिलान '+('गलत' if neg else 'सही')+' है?')
        opts=[duo('None','एक भी नहीं'),duo('One','एक'),duo('Two','दो'),duo('Three','तीन')]
        a=sum(v!=neg for v in truth)
    flags=duo('Pair status: '+', '.join(f'{i+1} '+('right' if v else 'wrong') for i,v in enumerate(truth))+'.','जोड़ी की स्थिति: '+', '.join(f'{i+1} '+('सही' if v else 'गलत') for i,v in enumerate(truth))+'।')
    return add(g,liststem(lead,pair),opts,a,explanation(g,idx,flags),mode,neg,idx,'advanced')
# balance by concept group sizes across 1501 additional exercises
weighted=[g for g in groups for _ in g['items']]
while len(new)<1900:
    g=rng.choice(weighted); mode=rng.choice(formats)
    make(g,mode)
# random but evenly distributes each topic across sets with a deterministic seed
by=collections.defaultdict(list)
for q in new:by[q['topic']].append(q)
for qq in by.values():rng.shuffle(qq)
slots=[[] for _ in range(19)]; turn=0
for t,qq in sorted(by.items()):
    for q in qq:
        while len(slots[turn%19])>=100:turn+=1
        slots[turn%19].append(q);turn+=1
for qq in slots:rng.shuffle(qq)
old=json.loads((root/'bank-src/previous.js').read_text().removeprefix('const bank='))
def oldbi(txt):
    # Retain the original order of bilingual statements. Handle prior bilingual slash syntax.
    en=[];hi=[]
    for line in txt.split('^'):
        if '~' in line:a,b=line.split('~',1)
        elif ' / ' in line:a,b=line.split(' / ',1)
        else:a,b=line,line
        en.append(a);hi.append(b)
    return duo('\n'.join(en),'\n'.join(hi))
original=[]
for i,x in enumerate(old):
    py=x['py']
    original.append(dict(topic=x['t'],chapter=x['t'],question=oldbi(x['q']),options=[oldbi(p) for p in x['o']],answer=x['a'],explanation=oldbi(x['e']),format=x['k'],negative=x['neg'],difficulty='mixed',sourceType='pyq' if py else 'original',year=2020 if py else None,reference='https://testbook.com/ias-preparation/polity-pyq-upsc-prelims' if py else DEFAULT,legacyNumber=x['n'],concepts=[]))
assert len(original)==100 and len(new)==1900 and all(len(x)==100 for x in slots)
manifest=[]
for s,qq in enumerate([original]+slots,1):
    for j,q in enumerate(qq,1):q['id']=f'polity-{s:02d}-{j:03d}';q['number']=(s-1)*100+j
    p=out/f'set-{s:02d}.json'
    d=dict(schemaVersion=1,subjectId='polity',subject='Indian Polity',subjectHi='भारतीय राजव्यवस्था',setId=f'polity-{s:02d}',title=f'Polity Set {s:02d}',durationMinutes=120,marking=dict(correct=2,incorrect=-0.667,skipped=0),questions=qq)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
    manifest.append(dict(subjectId=d['subjectId'],subject=d['subject'],subjectHi=d['subjectHi'],setId=d['setId'],title=d['title'],count=100,pyq=sum(q['sourceType']=='pyq' for q in qq),path='polity/'+p.name,durationMinutes=120))
print('Questions:',len(original)+len(new),'sets:',len(manifest),'source concepts:',sum(len(g['items']) for g in groups))
print(collections.Counter(q['format'] for q in new))
(root/'question-bank'/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
