"""DIALED sound library: one sonic family, rendered offline.
Building blocks: a tuned metal plate (inharmonic partials) for 'metallic', soft filtered
transients for 'tactile', band-passed noise for 'air', and a shared short room."""
import numpy as np, scipy.signal as sg, subprocess, os, json
SR=48000; rng=np.random.default_rng(7)
OUT='/home/claude/dialed-tracker/www/sfx'; os.makedirs(OUT,exist_ok=True)
D4,A4,D5,Fs5,A5,D6,Fs6,A6,D7=293.66,440.0,587.33,739.99,880.0,1174.66,1479.98,1760.0,2349.32
PLATE=[(1.0,1.0,1.0),(2.756,.32,.55),(5.404,.11,.32),(8.933,.035,.2)]  # ratio, amp, relative decay
def t(d): return np.arange(int(SR*d))/SR
def place(buf,x,at):
    i=int(at*SR); n=min(len(x),len(buf)-i); buf[i:i+n]+=x[:n]; return buf
def env(n,a,dec):  # attack seconds, exp decay time-constant seconds
    tt=np.arange(n)/SR; e=np.minimum(1,tt/max(a,1e-4)); return e*np.exp(-np.maximum(0,tt-a)/dec)
def bp(x,lo,hi,o=2): b,a=sg.butter(o,[lo/(SR/2),hi/(SR/2)],'band'); return sg.lfilter(b,a,x)
def lp(x,f,o=2): b,a=sg.butter(o,f/(SR/2),'low'); return sg.lfilter(b,a,x)
def hp(x,f,o=2): b,a=sg.butter(o,f/(SR/2),'high'); return sg.lfilter(b,a,x)
def click(d=.012,f=2600,q=.6,v=1.):  # soft tactile transient
    n=int(SR*d); x=rng.standard_normal(n)*env(n,.0004,d/5); return bp(x,f*(1-q/2),f*(1+q/2))*v
def plate(f,dec,v=1.,a=.0015,dur=None,bright=1.):
    dur=dur or dec*6; tt=t(dur); y=np.zeros_like(tt)
    for r,amp,rd in PLATE:
        fr=f*r
        if fr>SR/2.3: continue
        ph=rng.uniform(0,6.28)
        y+=amp*(bright if r>1 else 1)*np.sin(2*np.pi*fr*tt+ph)*np.exp(-tt/(dec*rd))
    return y*env(len(tt),a,1e9)*v
def tone(f,dec,v=1.,a=.012,dur=None,h=(1,.18,.05)):  # warm tonal body (few harmonics)
    dur=dur or dec*6; tt=t(dur); y=sum(hv*np.sin(2*np.pi*f*(k+1)*tt) for k,hv in enumerate(h))
    return y*env(len(tt),a,dec)*v
def thump(f0,f1,d,v=1.):
    tt=t(d); ph=2*np.pi*np.cumsum(np.geomspace(f0,f1,len(tt)))/SR; return np.sin(ph)*env(len(tt),.002,d/4)*v
def air(d,f0,f1,v=1.,rev=False):  # breathy sweep
    n=int(SR*d); x=rng.standard_normal(n); y=np.zeros(n); seg=256
    fs=np.geomspace(f0,f1,n//seg+1)
    for i in range(0,n,seg):
        f=fs[i//seg]; y[i:i+seg]=bp(x[max(0,i-512):i+seg],f*.7,f*1.4,1)[-len(y[i:i+seg]):]
    w=np.sin(np.linspace(0,np.pi,n))**1.6; y*=w
    return (y[::-1] if rev else y)*v
_ir=None
def room(x,mix=.12,size=.55):
    global _ir
    if _ir is None:
        n=int(SR*size); tt=np.arange(n)/SR; _ir=lp(rng.standard_normal(n),5200)*np.exp(-tt/(size/5)); _ir/=np.sqrt((_ir**2).sum())
    wet=sg.fftconvolve(x,_ir)[:len(x)+len(_ir)]
    y=np.zeros(len(wet)); y[:len(x)]=x; return y*(1-mix*.5)+wet*mix
CAP={'tap':.06,'primary':.14,'nav':.035,'select':.055,'toggle_on':.2,'toggle_off':.2,'modal_open':.2,'modal_close':.18,'error':.17,
 'set_done':.33,'meal_logged':.34,'workout_start':.35,'run_start':.4,'workout_done':.9,'goal':.85,'pr':.9,'run_done':1.8,'sub_on':2.0,'enter':1.7}
def finish(x,peak_db,cap):
    x=hp(x,70); x=x/np.abs(x).max()
    a=np.abs(x); thr=10**(-50/20); last=min(len(x),np.where(a>thr)[0][-1]+int(SR*.01),int(SR*cap)); x=x[:last].copy()
    f=max(int(len(x)*.35),int(SR*.006)); x[-f:]*=np.linspace(1,0,f)**2   # natural, click-free tail
    return x/np.abs(x).max()*10**(peak_db/20)
def buf(d): return np.zeros(int(SR*d))
S={}
# --- everyday (short, quiet) ---
b=buf(.08); place(b,click(.01,2400,.7,1),0); place(b,plate(1960,.012,.35),0); S['tap']=(b,-20)
b=buf(.16); place(b,click(.012,1700,.8,1),0); place(b,plate(523,.03,.7,bright=.7),0); place(b,thump(190,120,.05,.5),0); S['primary']=(room(b,.06),-15)
b=buf(.05); place(b,hp(click(.006,4200,.8,1),2500),0); S['nav']=(b,-26)
b=buf(.06); place(b,click(.008,3000,.6,1),0); place(b,plate(2350,.01,.3),0); S['select']=(b,-19)
b=buf(.2); place(b,plate(D6,.03,.6),0); place(b,plate(A6,.035,.6),.06); S['toggle_on']=(room(b,.08),-20)
b=buf(.2); place(b,plate(A6,.03,.6),0); place(b,plate(D6,.035,.6),.06); S['toggle_off']=(room(b,.08),-21)
S['modal_open']=(air(.2,700,2600,1),-27)
S['modal_close']=(air(.18,700,2400,1,rev=True),-28)
e1=buf(.17); place(e1,lp(click(.01,900,.8,.8),1400),0); place(e1,tone(392,.025,.8,a=.002,h=(1,.3,.1)),0); place(e1,lp(click(.01,800,.8,.7),1300),.075); place(e1,tone(349.2,.03,.7,a=.002,h=(1,.3,.1)),.075); S['error']=(lp(e1,2400),-17)
# --- confirmations ---
b=buf(.4); place(b,click(.012,1800,.8,.8),0); place(b,plate(A5,.07,.55,bright=.6),.004); place(b,tone(A5/2,.08,.25),.004); S['set_done']=(room(b,.1),-14)
b=buf(.45); place(b,plate(A5,.06,.55),0); place(b,plate(D6,.09,.5),.075); place(b,tone(D5,.09,.2),.0); S['meal_logged']=(room(b,.12),-15)
b=buf(.5); place(b,thump(160,90,.1,.35),0); place(b,tone(D4,.1,.45,a=.015,h=(1,.5,.25,.1)),0); place(b,plate(D5,.1,.6,bright=.6),.008); place(b,plate(A5,.08,.25,bright=.5),.05); S['workout_start']=(room(b,.12),-13)
b=buf(.6); place(b,air(.22,500,2200,.35),0); place(b,tone(D5,.1,.5,a=.03),.16); place(b,plate(A5,.09,.4),.17); S['run_start']=(room(b,.12),-14)
# --- achievements ---
def sig(at=0.,v=1.,space=.13,notes=(D5,A5,D6)):
    b=buf(2.2)
    for i,f in enumerate(notes):
        place(b,plate(f,.32+i*.06,v*(.9-i*.08),a=.004,bright=.8),at+i*space)
        place(b,tone(f/2,.35,v*.18,a=.03),at+i*space)
    place(b,air(1.1,3000,7000,.02),at+.25)
    return b
S['workout_done']=(room(sig(notes=(D5,Fs5,A5)),.2,.9),-11)
b=buf(1.0)
for i,f in enumerate((D6,Fs6,A6,D7)): place(b,plate(f,.16+i*.04,.55),i*.07)
S['goal']=(room(b,.18,.9),-13)
b=sig(); 
for i in range(6): place(b,plate([D7,A6*2,Fs6*2][i%3],.05,.12,bright=.5),.42+i*.055)
S['pr']=(room(b,.2,.9),-11)
b=buf(1.9); tt=t(1.6); pad=sum(np.sin(2*np.pi*f*tt)*a for f,a in ((D4/2,.5),(A4/2,.35),(D4,.3),(Fs5/2,.18)))*np.sin(np.linspace(0,np.pi,len(tt)))**2
place(b,lp(pad,1800)*.5,0); place(b,sig(.35,.9,notes=(D5,A5,D6)),0); S['run_done']=(room(b,.22,.9),-11)
b=buf(2.2); place(b,lp(pad,1500)*.6,0); place(b,air(1.4,1200,4500,.04),.1); place(b,sig(.55,.85),0); S['sub_on']=(room(b,.25,1.0),-11)
b=sig(.0,1.0,.15); place(b,air(1.2,900,4000,.025),0); S['enter']=(room(b,.24,1.0),-10)
meta={}
for k,(x,pk) in S.items():
    y=finish(np.asarray(x,float),pk,CAP[k])
    wav=f'/tmp/sfx_{k}.wav'
    import wave; w=wave.open(wav,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y*32767).astype('<i2').tobytes()); w.close()
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',wav,'-c:a','aac','-b:a','96k',f'{OUT}/{k}.m4a'],check=True)
    meta[k]=round(len(y)/SR*1000)
print(json.dumps(meta))
