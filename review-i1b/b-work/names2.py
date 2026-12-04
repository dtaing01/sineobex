import re, subprocess, sys
W='/home/user/sineobex/.claude/worktrees/p6-i1b-rev-b'
def lits(s, pos):
    """Read consecutive string literals (Dart adjacent or TS '+'-joined) from pos; return text."""
    out=[]; i=pos
    while True:
        m=re.compile(r"\s*(\+\s*)?(['\"`])").match(s,i)
        if not m: break
        q=m.group(2); j=m.end(); buf=[]
        while j < len(s):
            c=s[j]
            if c=='\\': buf.append(s[j:j+2]); j+=2; continue
            if c==q: break
            buf.append(c); j+=1
        out.append(''.join(buf)); i=j+1
        if not re.compile(r"\s*(\+\s*)?['\"`]").match(s,i): break
    return ''.join(out)
def names(s, kinds):
    res=[]
    for m in re.finditer(r"\b(%s)\(" % '|'.join(kinds), s):
        t=lits(s, m.end())
        if t: res.append((m.group(1), t))
    return res
def norm(x): return x.replace("\\'","'").replace('’',"'").replace('\\$','$').strip()
diff = subprocess.run(['git','-C',W,'diff','-U0','6eeb9c405223a677cbbb66199b23c1669346d118','1509c5fd2896b3f75384ab024c248f74960dff6a','--','apps/mobile/test/sync/fake_parity_test.dart'],capture_output=True,text=True).stdout
added='\n'.join(l[1:] for l in diff.splitlines() if l.startswith('+') and not l.startswith('+++'))
dart=names(added,['test','group'])
import glob
api=set()
files=sorted(glob.glob(W+'/services/api/test/**/*.ts',recursive=True)+glob.glob(W+'/packages/db/test/**/*.ts',recursive=True))
for f in files:
    s=open(f).read()
    for k,n in names(s,['it','test','describe']): api.add(norm(n))
    # it.each(rows)('name %s', ...): the name follows the rows' closing bracket.
    for m in re.finditer(r"\b(it|test|describe)\.each\(", s):
        e=s.find(')(', m.end())
        t=lits(s, e+2) if e > 0 else ''
        if t: api.add(norm(t))
# A template case (Vitest's %s, Dart's $who or ${...}) reads as one name: each placeholder matches any text.
def pattern(n):
    parts=re.split(r'%[sdio]|\$\{[^}]*\}|\$[A-Za-z_]\w*', n)
    return re.compile('^'+'.+'.join(re.escape(p) for p in parts)+'$')
apipats=[pattern(a) for a in api]
def matched(t):
    n=norm(t)
    if n in api: return True
    p=pattern(n)
    return any(p.match(a) for a in api) or any(q.match(n) for q in apipats)
print(len(files),'API and DB test files read')
tests=[n for k,n in dart if k=='test']
miss=[t for t in tests if not matched(t)]
print(len(tests),'parity cases added;',len(miss),'with no API case of the same name')
for t in miss: print('  -',norm(t))
