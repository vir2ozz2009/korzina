SRC='8e9a1210-1d84-4861-be7d-d051c81564d6'; DST='b6801517-bffe-4d3e-b46f-bb50c39f165a'
BINDINGS={'PLATFORM':SRC,'RESTORE_PLATFORM':DST,'SHOP_BINDING':'7e42075a98324514915a44e200d9e3db','RESTORE_BINDING':'4ff1319c2627400a992c0b7f48f18090','MEDIA':'korzina-l2-drill-b-private','MEDIA_PUBLIC':'korzina-l2-drill-b-public','BACKUPS':'korzina-l2-drill-b-backups','RESTORE_MEDIA':'korzina-l2-drill-b-restore'}
def validate(x):
 def require(ok, label):
  if not ok: raise ValueError(label)
 require(x['worker']=='korzina-l2-drill-b' and x['disabled'] and x['preview_disabled'] and x['schedules']==[], 'worker state')
 require(x['bindings']==BINDINGS,'bindings')
 require(set(x['db'])=={SRC,DST},'database IDs')
 for ident,suffix in [(SRC,'source'),(DST,'restore')]:
  d=x['db'][ident]; require(d['name']=='korzina-l2-drill-20261128-'+suffix and d['identities']==[ident] and d['shops']==['l2-training-a','l2-training-b'] and d['tables']==['l2_drill_identity','shops'] and d['shops_sql']=='CREATE TABLE shops (id TEXT PRIMARY KEY)' and d['schema']==[{'type':'table','name':'l2_drill_identity','sql':'CREATE TABLE l2_drill_identity (identity TEXT)'},{'type':'table','name':'shops','sql':'CREATE TABLE shops (id TEXT PRIMARY KEY)'}],'database state')
 for suffix in ['private','public','backups','restore']:
  b=x['buckets'][suffix]; expected=dict(x['preserved'][suffix]); expected['.l2-drill-identity']=x['marker_etags'][suffix]
  require(b['complete'] and b['marker']=='korzina-l2-drill-b-'+suffix and b['objects']==expected,'bucket '+suffix)
 require(x['stock']==2 and x['orders']==0,'source shop state')
 return True
