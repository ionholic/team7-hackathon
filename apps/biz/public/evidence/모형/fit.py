"""Simulation and inference for an educational prototype. Run beside era5.json and forecast.json.
No human data. The outcomes and coefficient assumptions in generate() are fictional.
The regression estimates use ONLY the exported simulated responses (no oracle features).
"""
from pathlib import Path
import json, hashlib, math, sys
import numpy as np
import pandas as pd
from scipy.stats import t as student
import statsmodels.api as sm
from statsmodels.stats.multitest import multipletests
here=Path(__file__).resolve().parent
out=here/'result'
out.mkdir(exist_ok=True)
SEED=721226
rng=np.random.default_rng(SEED)
URL='https://archive-api.open-meteo.com/v1/archive?latitude=34.9&longitude=127.6875&start_date=2025-01-01&end_date=2025-12-31&hourly=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&wind_speed_unit=ms&timezone=Asia%2FSeoul&models=era5'
def parse(file):
 raw=json.loads((here/file).read_text())
 assert raw['utc_offset_seconds']==32400 and raw['hourly_units']['wind_speed_10m']=='m/s'
 table=pd.DataFrame(raw['hourly']).set_index('time')
 if file=='era5.json':
  assert len(table)==8760 and not table.isna().any().any() and table.index.is_unique
 return table
era=parse('era5.json')
fc=parse('forecast.json')
def conditions(date,h,data=era):
 # Temperature/wind at the hour; rainfall is the amount over the preceding hour.
 hours=[date+'T%02d:00'%i for i in range(4,5+h)]
 a=data.loc[hours]
 return dict(temp=round(float(a.temperature_2m.iloc[:-1].mean()),3),
  wind=round(float(a.wind_speed_10m.iloc[:-1].mean()),3), rain=round(float(a.precipitation.iloc[1:].mean()),3))
tasks=['번호 대조','표식 재확인','벌크 수량 검수','지원 대기']
def capped(v,l,h):return float(np.clip(v,l,h))
def score(v):return round(capped(v,0,100),1)
def generate():
 rows=[]
 # 50 synthetic people, four sampled nights per month, balanced rotating crews.
 withheld=set(rng.choice(np.arange(1,51),10,replace=False))
 dates=pd.date_range('2025-01-01','2025-12-31')
 for i in range(1,51):
  crew=0 if i<=17 else (1 if i<=34 else 2)
  eligible=dates[np.isin((dates.day_of_year-1+2*crew)%6,[2,3])]
  trait,alert,load_trait,rest_trait=rng.normal(size=4)
  for month in range(1,13):
   nights=eligible[eligible.month==month]
   for pos in sorted(rng.choice(len(nights),4,replace=False)):
    date=nights[pos]; second=int((date.day_of_year-1+2*crew)%6==3)
    day=date.date().isoformat()
    h=int(rng.integers(1,5)); task=int(rng.choice(4,p=[.28,.27,.23,.22]))
    wx=conditions(day,h)
    rain=wx['rain'];wind=wx['wind'];temp=wx['temp']
    # Mixed cargo work before the check. Delay is simulated independently of any commercial schedule.
    delay=int(capped(rng.gamma(2,28)-25+rain*12,-30,180))
    wait=round(capped(35+.56*max(0,delay)+rng.normal(0,27),0,150))
    hand=round(capped(rng.normal(32,12),10,60))
    priorBreak=int(rng.choice([0,15,30,45,60]))
    work=340-wait-hand-priorBreak
    focus=round(work*rng.uniform(.15,.95))
    # A prospective duty block. Support is on call, not rest.
    pace=0 if task==3 else int(rng.choice([30,45,60],p=[.18,.35,.47]))
    active=h*pace
    exposed=0.16 if task==3 else (.6 if task==0 else 1.)
    # Separate morning quality survey. Sleep minutes exclude time awake.
    sleep=round(capped(rng.normal(402+18*rest_trait-32*second,74),180,600))
    wakes=int(min(6,rng.poisson(1.45+.4*second)))
    onset=round(capped(rng.gamma(2,10),1,75))
    awake=0 if not wakes else round(capped(wakes*rng.uniform(3,15),1,75))
    q=score(88-7.6*max(0,7-sleep/60)-1.2*max(0,sleep/60-8)-3.2*wakes-.21*awake-.24*onset+rest_trait*3+rng.normal(0,8))
    # At 01:40 the worker answers three-level fatigue + seven signals and gives five taps.
    state=1.2*second+2.6*trait+(70-q)*.20+focus/65+work/90+wait/85+rng.normal(0,4.7)
    rating=int(np.digitize(state,[4,11]))
    signals=rng.binomial(1,1/(1+np.exp(-((state-10)/5+np.array([.4,.2,-1,.35,-.5,-.3,-.6])))))
    taps=np.rint(np.clip(282+22*alert+5.4*state+rng.normal(0,38,5),145,740)).astype(int)
    median=int(np.median(taps))
    # Fictional latent responses only. Targets are not used as predictors of each other.
    exposure=(.36*max(0,8-temp)+1.06*max(0,temp-23)+.67*wind+3.7*math.log1p(rain))*exposed
    load=score(17+([7,12,10,0][task])+h*2.0+active/60*5.7+exposure*1.18+work/130+load_trait*4.2+rng.normal(0,7.2))
    fatigue=score(7+([4,8,6,0][task])+h*2.55+active/60*3.2+exposure*(.68+.13*h)+focus/60*1.85+work/60*1.3+wait/60*2.1+second*2.8+(70-q)*.095+state*1.05+trait*2.8+rng.normal(0,6.2))
    split=('new' if i in withheld else 'seen')+('_late' if month>9 else '_early')
    rows.append(dict(simulated=1,worker=f'S{i:02d}',crew='ABC'[crew],date=day,split=split,second=second,task=task,hours=h,
     active=active,support=60*h-active,delay=delay,work=work,focus=focus,wait=wait,handover=hand,priorBreak=priorBreak,
     **wx,sleep=sleep,wakes=wakes,onset=onset,awake=awake,rating=rating,
     **{f'signal{j+1}':int(s) for j,s in enumerate(signals)},signals=int(sum(signals)),
     **{f'tap{j+1}':int(v) for j,v in enumerate(taps)},reaction=median,quality=q,load=load,fatigue=fatigue))
 return pd.DataFrame(rows)
df=generate()
df.to_csv(out/'nights.csv',index=False,encoding='utf-8-sig')
df=pd.read_csv(out/'nights.csv')
assert len(df)==2400 and df.worker.nunique()==50 and not df.duplicated(['worker','date']).any()
assert ((df.work+df.wait+df.handover+df.priorBreak)==340).all()
assert (df.focus<=df.work).all()
assert ((df.active+df.support)==df.hours*60).all()
assert (df[['tap'+str(k) for k in range(1,6)]].median(axis=1)==df.reaction).all()
train=df.split=='seen_early'
test=df.split=='new_late'
assert not set(df.worker[train]) & set(df.worker[test]) and max(df.date[train])<min(df.date[test])
counts={k:int(v) for k,v in df.split.value_counts().items()}
assert counts==dict(seen_early=1440,new_early=360,seen_late=480,new_late=120)
# Pre-specified, observed explanatory variables only. Weather exposure is interacted with task and duration.
x=pd.DataFrame({'intercept':np.ones(len(df))})
def pos(z):return z.clip(lower=0)
for i,k in enumerate(['number','mark','bulk']):x[k]=(df.task==i).astype(int)
x['hours']=df.hours
x['active']=df.active/60
x['work']=df.work/60
x['focus']=df.focus/60
x['wait']=df.wait/60
x['second']=df.second
x['late']=pos(df.delay)/60
exposure=np.choose(df.task,[.6,1.,1.,.16])
x['cold']=pos(8-df.temp)*exposure
x['heat']=pos(df.temp-23)*exposure
x['wind']=df.wind*exposure
x['rain']=np.log1p(df.rain)*exposure
x['thermalHours']=(x.cold+x.heat)*(df.hours-2)
x['rainHours']=x.rain*(df.hours-2)
x['short']=pos(7-df.sleep/60)
x['long']=pos(df.sleep/60-8)
x['wakes']=df.wakes
x['awake']=df.awake/10
x['onset']=df.onset/10
x['rating']=df.rating
x['signals']=df.signals
x['reaction']=(df.reaction-330)/50
base=list(x.columns[:17])
assert base[-1]=='rainHours'
quality=['intercept','short','long','wakes','awake','onset']
personal=base+quality[1:]+['rating','signals']
models={'load':('load',base),'group':('fatigue',base),'quality':('quality',quality),
 'private':('fatigue',personal),'tapped':('fatigue',personal+['reaction']), 'hours':('fatigue',['intercept','hours'])}
def fit(y,keys):
 X=x.loc[train,keys]
 assert np.linalg.matrix_rank(X)==len(keys)
 return sm.OLS(df.loc[train,y],X).fit(cov_type='cluster',cov_kwds={'groups':df.worker[train],'use_correction':True,'df_correction':True},use_t=True)
def metrics(a,b):
 return dict(mae=abs(a-b).mean(),rmse=np.sqrt(((a-b)**2).mean()),r2=1-((a-b)**2).sum()/((a-a.mean())**2).sum(),bias=(b-a).mean())
fits={};bundle={};pred=df.loc[test,['worker','date','task','hours','load','quality','fatigue']].copy()
for name,(y,keys) in models.items():
 r=fit(y,keys);fits[name]=r
 v=r.predict(x[keys]).clip(0,100)
 pred[name+'_pred']=v[test]
 errors={k:metrics(df.loc[df.split==k,y],v[df.split==k]) for k in counts}
 bundle[name]=dict(keys=keys,beta=r.params.tolist(),cov=r.cov_params().to_numpy().tolist(),metric=errors)
 print(name,len(keys),round(errors['new_late']['mae'],3),round(errors['new_late']['r2'],3))
pred.to_csv(out/'holdout.csv',encoding='utf-8-sig',index=False,float_format='%.5f')
# Family of tests fixed before fitting. Worker-cluster robust F (39 denominator df), two-sided and Holm corrected.
hypotheses=[
 ('load','task',['number','mark','bulk','active']),
 ('group','weather',['cold','heat','wind','rain','thermalHours','rainHours']),
 ('group','history',['work','focus','wait','second','late']),
 ('tapped','sleep',quality[1:]),
 ('tapped','check',['rating','signals']),
 ('tapped','reaction',['reaction'])]
tests=[]
for m,label,kk in hypotheses:
 f=fits[m]
 mat=np.array([[int(c==k) for c in f.params.index] for k in kk])
 r=f.f_test(mat);assert r.df_denom==39
 tests.append(dict(model=m,id=label,terms=kk,F=float(r.fvalue),p=float(r.pvalue),df=int(r.df_num),den=int(r.df_denom)))
for r,p in zip(tests,multipletests([r['p'] for r in tests],method='holm')[1]):
 r['holm']=float(p);print(r['id'],round(r['F'],3),r['holm'])
crit=float(student.ppf(.975,39))
coefs=[]
for k,f in fits.items():
 for a in f.params.index:
  coef=f.params[a]; se=f.bse[a]
  coefs.append(dict(model=k,feature=a,estimate=coef,se=se,lo=coef-crit*se,hi=coef+crit*se))
pd.DataFrame(coefs).to_csv(out/'coefficients.csv',index=False,encoding='utf-8-sig')
# Support test is a minimum participant count in the training stratum, never a disclosure of individual rows.
sup={(str(task)+'_'+str(h)):int(g.worker.nunique()) for (task,h),g in df[train].groupby(['task','hours'])}
assert len(sup)==16
ranges={k:[float(df.loc[train,k].min()),float(df.loc[train,k].max())] for k in ['temp','wind','rain','reaction','work','focus','wait','sleep','delay','onset','awake','wakes']}
wxDates=['2026-12-22','2025-05-27','2025-07-23','2025-09-13','2025-03-17','2025-02-09']
wx={d:[conditions(d,h,fc if i==0 else era) for h in [1,2,3,4]] for i,d in enumerate(wxDates)}
training=df[train]
supportWeather={}
for d,items in wx.items():
 supportWeather[d]=[]
 for w in items:
  similar=training[(abs(training.temp-w['temp'])<=3)&(abs(training.wind-w['wind'])<=1.5)&(abs(np.log1p(training.rain)-math.log1p(w['rain']))<=.5)]
  supportWeather[d].append(int(similar.worker.nunique()))
result=dict(seed=SEED,crit=crit,counts=counts,tests=tests,tasks=tasks,models=bundle,support=sup,ranges=ranges,weather=wx,weatherSupport=supportWeather,
 sourceURL=URL,sha=hashlib.sha256((here/'era5.json').read_bytes()).hexdigest())
(out/'models.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8')
print('weather support',supportWeather,'ranges',ranges)
print('task support',sup)
