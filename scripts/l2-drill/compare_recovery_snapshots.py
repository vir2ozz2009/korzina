import json,urllib.request,urllib.parse,pathlib,collections,os,hashlib
T=os.environ['CF_API_TOKEN']; account='https://api.cloudflare.com/client/v4/accounts/2dfac424ca4eaffa25ca82089bf82132'; h={'Authorization':'Bearer '+T,'Content-Type':'application/json'}
def req(url,body=None):
 q=urllib.request.Request(url,data=json.dumps(body).encode() if body is not None else None,headers=h)
 with urllib.request.urlopen(q,timeout=60) as r:return json.load(r)
key=next(k for k in json.loads(pathlib.Path('scripts/l2-drill/recovery-baseline.json').read_text())['backups'] if '33bd113f2d9e0434' in k); 
with urllib.request.urlopen(urllib.request.Request(account+'/r2/buckets/korzina-l2-drill-b-backups/objects/'+urllib.parse.quote(key,safe=''),headers=h),timeout=30) as response: raw=response.read()
if hashlib.sha256(raw).hexdigest()!=key.rsplit('/',1)[-1].removesuffix('.json'): raise ValueError('snapshot digest mismatch')
snapshot=json.loads(raw)
def ident(s):return '"'+s.replace('"','""')+'"'
def norm(row):
 def cell(v):return {'bytes':v} if isinstance(v,list) else v
 return json.dumps([cell(v) for v in row],sort_keys=True,ensure_ascii=False,separators=(',',':'))
queries=[{'sql':"SELECT type,name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT GLOB '_cf_*' ORDER BY name"},{'sql':'PRAGMA table_list'}]+[{'sql':'SELECT '+','.join(map(ident,t['columns']))+' FROM '+ident(t['name'])} for t in snapshot['tables']]
for label,ns in [('source','7e42075a98324514915a44e200d9e3db'),('restore','4ff1319c2627400a992c0b7f48f18090')]:
 for shop in ['l2-training-a','l2-training-b']:
  d=req(account+'/workers/durable_objects/namespaces/'+ns+'/query/v2',{'durable_object_name':shop,'jurisdiction':'none','queries':queries});r=d.get('result',{});res=r.get('results',[])
  if not d.get('success') or r.get('error') or len(res)!=len(queries): raise ValueError('incomplete query '+label+' '+shop)
  s=res[0]; schemas=[dict(zip(s['columns'],row)) for row in s['rows']]; errors=[]
  if schemas!=json.loads(snapshot['schema']):errors.append('schema')
  t=res[1]; tablelist=[dict(zip(t['columns'], row)) for row in t['rows']]; names=sorted(x['name'] for x in tablelist if x['type'] in ('table','virtual') and not x['name'].startswith('_cf_') and (not x['name'].startswith('sqlite_') or x['name']=='sqlite_sequence'))
  if names!=sorted(t['name'] for t in snapshot['tables']):errors.append('table list')
  for tab,actual in zip(snapshot['tables'],res[2:]):
   if actual['columns']!=tab['columns']:errors.append(tab['name']+':columns');continue
   before=collections.Counter(norm(json.loads(row)) for row in tab['rows']);after=collections.Counter(norm(row) for row in actual['rows'])
   if before!=after:errors.append(tab['name']+':rows')
  print(label,shop,'tables',len(snapshot['tables']),'differences',errors)
  if errors:raise ValueError('snapshot differs')
