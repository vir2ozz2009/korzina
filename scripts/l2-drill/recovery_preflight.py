import json,urllib.request,urllib.parse,pathlib,re,hashlib,os
from recovery_validate import validate,SRC,DST
T=os.environ['CF_API_TOKEN']; base='https://api.cloudflare.com/client/v4/accounts/2dfac424ca4eaffa25ca82089bf82132'; h={'Authorization':'Bearer '+T,'Content-Type':'application/json'}
def read(path,body=None,raw=False):
 req=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=h)
 with urllib.request.urlopen(req,timeout=30) as r:
  if raw:return r.read().decode()
  data=json.load(r)
  if not data.get('success'):raise ValueError('API response '+path)
  return data
w='/workers/scripts/korzina-l2-drill-b'; settings=read(w+'/settings')['result']; bindings={v['name']:v for v in settings['bindings']}
if set(bindings)!={'APP_ENV','DRILL_TOKEN','PLATFORM','RESTORE_PLATFORM','SHOP_BINDING','RESTORE_BINDING','MEDIA','MEDIA_PUBLIC','BACKUPS','RESTORE_MEDIA'} or bindings['APP_ENV'].get('text')!='l2-drill' or bindings['DRILL_TOKEN'].get('type')!='secret_text':raise ValueError('unexpected bindings')
fields={'PLATFORM':'database_id','RESTORE_PLATFORM':'database_id','SHOP_BINDING':'namespace_id','RESTORE_BINDING':'namespace_id','MEDIA':'bucket_name','MEDIA_PUBLIC':'bucket_name','BACKUPS':'bucket_name','RESTORE_MEDIA':'bucket_name'}
x={'worker':'korzina-l2-drill-b','bindings':{k:bindings[k].get(v) for k,v in fields.items()},'db':{},'buckets':{}}
sub=read(w+'/subdomain')['result'];x['disabled']=sub['enabled'] is False;x['preview_disabled']=sub['previews_enabled'] is False;x['schedules']=read(w+'/schedules')['result']['schedules']
for ident in [SRC,DST]:
 d=read('/d1/database/'+ident)['result']; q=read('/d1/database/'+ident+'/query',{'sql':"SELECT identity FROM l2_drill_identity; SELECT id FROM shops ORDER BY id; SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE '_cf_%' AND name NOT LIKE 'sqlite_%' ORDER BY name;"})['result'];
 if d['uuid']!=ident or not all(t['success'] for t in q):raise ValueError('database API')
 tables=q[2]['results'];x['db'][ident]={'name':d['name'],'identities':[r['identity'] for r in q[0]['results']],'shops':[r['id'] for r in q[1]['results']],'tables':[r['name'] for r in tables],'schema':tables,'shops_sql':next((r['sql'] for r in tables if r['name']=='shops'),None)}
prior=json.loads(pathlib.Path('scripts/l2-drill/recovery-baseline.json').read_text()); src=pathlib.Path('scripts/l2-drill/evidence.ts').read_text(); expected=dict(re.findall(r'key:\s*"([^"]+)",\s*etag:\s*"([^"]+)"',src))
if len(expected)!=7 or prior['backups']!=expected:raise ValueError('backup baseline mismatch')
fixed={'private':{'l2-training-a/receipt':'16ba23fefec09c29f7f4b7950891535a'},'public':{'l2-training-a/photo':'095368112b2c78197056d94453ebd55c'},'restore':{'private/l2-training-a/receipt':'16ba23fefec09c29f7f4b7950891535a','public/l2-training-a/photo':'095368112b2c78197056d94453ebd55c'}}
if any(prior[k]!=v for k,v in fixed.items()):raise ValueError('media baseline mismatch')
x['preserved']=prior;x['marker_etags']={}
for suffix in ['private','public','backups','restore']:
 path='/r2/buckets/korzina-l2-drill-b-'+suffix+'/objects';response=read(path+'?per_page=1000');obj=response['result'];info=response.get('result_info') or {};complete=len(obj)<1000 and not info.get('cursor') and not info.get('is_truncated',False) and info.get('total_pages',1)<=1
 markers=[o for o in obj if o['key']=='.l2-drill-identity'];objects={o['key']:o['etag'] for o in obj if o['key']!='.l2-drill-identity'}
 if len(markers)!=1 or len(objects)!=len(obj)-1:raise ValueError('marker count/duplicate')
 objects['.l2-drill-identity']=markers[0]['etag']; marker=read(path+'/.l2-drill-identity',raw=True); x['marker_etags'][suffix]=hashlib.md5(('korzina-l2-drill-b-'+suffix).encode()).hexdigest();x['buckets'][suffix]={'complete':complete,'marker':marker,'objects':objects}
q=read('/workers/durable_objects/namespaces/7e42075a98324514915a44e200d9e3db/query/v2',{'durable_object_name':'l2-training-a','jurisdiction':'none','queries':[{'sql':"SELECT stock FROM variants WHERE id='sku-01'"},{'sql':'SELECT count(*) FROM orders'}]})['result']['results'];x['stock']=q[0]['rows'][0][0];x['orders']=q[1]['rows'][0][0]
validate(x);print('PASS: exact bindings, disabled, D1 identity/schema, all four owned markers and baseline ETags, stock 2, orders 0')
