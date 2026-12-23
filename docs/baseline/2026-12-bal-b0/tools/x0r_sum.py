import json,sys,math,collections
def wilson(k,n,z=1.96):
    if n==0: return (0,0)
    p=k/n; d=1+z*z/n; c=p+z*z/(2*n); h=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))
    return ((c-h)/d*100,(c+h)/d*100)
for f in sys.argv[1:]:
    rows=[json.loads(l[3:]) for l in open(f) if l.startswith('#G ')]
    n=len(rows); 
    win=[r for r in rows if r.get('v')]
    grades=collections.Counter(r['v']['grade'] for r in win)
    months=sorted(r['v']['month'] for r in win)
    bankrupt=[r['seed'] for r in rows if r.get('months',180)<180 or r.get('bankrupt')]
    s=grades.get('S',0)
    lo,hi=wilson(s,n); wl,wh=wilson(len(win),n)
    med=months[len(months)//2] if months else None
    print(f"{f.split('/')[-1]:28s} n={n} win={len(win)}/{n} [{wl:.1f}-{wh:.1f}] grades={dict(sorted(grades.items()))} S={s}/{n} [{lo:.1f}-{hi:.1f}] winMonth med={med} min={months[0] if months else None} max={months[-1] if months else None} bankruptSeeds={bankrupt} keys_extra={sorted(set().union(*[r.keys() for r in rows])-set(rows[0].keys()))}")
