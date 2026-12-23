"""Isolated PostgreSQL 17 sales tests and optional local Supabase transport fixture.
No live Supabase requests. Requires the krahila-sales-tests Docker container.
"""
import base64
import concurrent.futures
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
ADMIN = ROOT/'KRAHILAADMIN-main'
CONTAINER = os.environ.get('SALES_TEST_CONTAINER', 'krahila-sales-tests')
ONE = '00000000-0000-4000-8000-000000000001'
TWO = '00000000-0000-4000-8000-000000000002'
DIRECTOR = '00000000-0000-4000-8000-000000000099'
SUPPLIER = '00000000-0000-4000-8000-000000000003'

def literal(value):
    if value is None: return 'null'
    if isinstance(value, (dict, list)): return "'"+json.dumps(value).replace("'","''")+"'::jsonb"
    return "'"+str(value).replace("'","''")+"'"

def sql(query, uid=None):
    if uid:
        claims = {'sub': uid, 'email': email(uid), 'app_metadata': {'role': 'admin' if uid == DIRECTOR else 'customer'}, 'aal':'aal1'}
        query = "begin;set local role authenticated;select set_config('request.jwt.claims',"+literal(json.dumps(claims))+",true);"+query+';commit;'
    result = subprocess.run(['docker','--host=unix:///var/run/docker.sock','exec','-i',CONTAINER,'psql','-XqAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U','postgres'], input=query, text=True, capture_output=True)
    if result.returncode: raise RuntimeError(result.stderr.strip())
    rows = [line for line in result.stdout.splitlines() if line]
    return rows[-1] if rows else ''

def email(uid): return 'admin@example.invalid' if uid==DIRECTOR else 'one@example.invalid' if uid==ONE else 'two@example.invalid'
def rpc(name, args, uid):
    return json.loads(sql('select to_jsonb(public.'+name+'('+','.join(key+'=>'+literal(value) for key,value in args.items())+'));',uid))
def create(uid, reference, size='S', color='Green', qty=2, channel='Online'):
    return rpc('create_sales_order', {'request_id':reference,'requested_items':[{'productId':'p1','size':size,'color':color,'qty':qty}], 'details':{'customerName':'Test Customer','customerEmail':email(uid),'phone':'Test phone','shippingAddress':'Test address','paymentMethod':'Demo · GCash' if channel=='Online' else 'Cash Store','channel':channel}},uid)
def stock(sku): return int(sql('select qty from inventory where sku='+literal(sku)))

def database_tests():
    sql((ADMIN/'tests/fixtures/sales-base.sql').read_text())
    sql((ROOT/'supabase/admin-operations.sql').read_text())
    sql((ROOT/'supabase/sales-stock.sql').read_text())
    sql("insert into suppliers(id,name) values('"+SUPPLIER+"','Workflow supplier')")
    purchase = '00000000-0000-4000-8000-000000000015'
    rpc('create_purchase_order', {'purchase_id':purchase,'supplier_id':SUPPLIER,'variant_sku':'S-G','quantity':5,'unit_cost':50},DIRECTOR)
    assert stock('S-G') == 10
    rpc('receive_purchase',{'purchase_id':purchase},DIRECTOR); rpc('receive_purchase',{'purchase_id':purchase},DIRECTOR)
    assert stock('S-G') == 15
    ref='00000000-0000-4000-8000-000000000020'
    sale=create(ONE,ref); assert sale['items'][0]['sku']=='S-G' and sale['items'][0]['size']=='S' and sale['items'][0]['color']=='Green'
    assert stock('S-G')==13
    assert create(ONE,ref)['id']==sale['id'] and stock('S-G')==13
    pos=create(DIRECTOR,'00000000-0000-4000-8000-000000000021',channel='POS')
    assert pos['status']=='Delivered' and stock('S-G')==11
    barrier=threading.Barrier(2)
    def buy(uid, request):
        barrier.wait()
        try: return create(uid,request,'M','Blue',1)
        except RuntimeError as error: return str(error)
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        futures=[pool.submit(buy,uid,'00000000-0000-4000-8000-0000000000'+str(index)) for uid,index in [(ONE,30),(TWO,31)]]
        results=[f.result() for f in futures]
    assert sum(isinstance(value,dict) for value in results)==1,results
    assert any('Insufficient stock' in str(value) for value in results),results
    assert stock('M-B')==0
    sql("update inventory set qty=1 where sku='M-B'")
    barrier=threading.Barrier(2)
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        results=list(pool.map(lambda _: buy(ONE,'00000000-0000-4000-8000-000000000032'),range(2)))
    assert all(isinstance(value,dict) for value in results),results
    assert results[0]['id']==results[1]['id'] and stock('M-B')==0
    rpc('set_sales_order_status',{'order_id':sale['id'],'new_status':'Voided'},DIRECTOR)
    rpc('set_sales_order_status',{'order_id':sale['id'],'new_status':'Voided'},DIRECTOR)
    assert stock('S-G')==13
    # Reconnected sessions see durable stock and immutable ownership, never email-only history.
    assert all(order_id.startswith('SALE-'+TWO) for order_id in json.loads(sql('select coalesce(jsonb_agg(id),\'[]\') from orders',TWO)))
    print('PASS PostgreSQL17: 10 → receive5 → 15 → online sale2 → 13 → retry13; POS; simultaneous last-unit buyers; simultaneous duplicate retry; void-once; owner isolation',flush=True)

def user(uid): return {'id':uid,'email':email(uid),'app_metadata':{'role':'admin' if uid==DIRECTOR else 'customer'},'user_metadata':{},'aud':'authenticated','role':'authenticated','factors':[]}
def token(uid):
    enc=lambda value:base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
    return enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':uid,'email':email(uid),'role':'authenticated','app_metadata':user(uid)['app_metadata'],'aal':'aal1','exp':int(time.time())+3600,'iat':int(time.time())})+'.synthetic-signature'

class API(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def reply(self,data,status=200):
        self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Access-Control-Allow-Origin','*');self.send_header('Access-Control-Allow-Headers','*');self.send_header('Access-Control-Allow-Methods','GET,POST,PATCH,OPTIONS');self.end_headers();self.wfile.write(json.dumps(data).encode())
    def do_OPTIONS(self): self.reply({})
    def uid(self):
        try: return json.loads(base64.urlsafe_b64decode(self.headers['Authorization'].split('.')[1]+'==='))['sub']
        except Exception: return None
    def do_GET(self):
        path=urlparse(self.path).path;uid=self.uid()
        if path=='/auth/v1/user': return self.reply(user(uid)) if uid else self.reply({'message':'Not signed in'},401)
        table=path.split('/')[-1]
        if table in ['customers','staff']: return self.reply([])
        if table not in ['products','inventory','orders','categories','suppliers','purchase_orders','store_settings']:return self.reply({'message':'Unknown test endpoint'},404)
        try:
            query='select coalesce(jsonb_agg(t),\'[]\'::jsonb) from public.'+table+' t'
            if uid: data=sql(query,uid)
            else: data=sql('begin;set local role anon;'+query+';commit;')
            self.reply(json.loads(data))
        except Exception as error: self.reply({'code':'42501','message':str(error)},403)
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))) or '{}');path=urlparse(self.path).path
        if path=='/auth/v1/token':
            uid=DIRECTOR if body.get('email')=='admin@example.invalid' else ONE
            return self.reply({'access_token':token(uid),'refresh_token':'test-refresh','expires_in':3600,'expires_at':int(time.time())+3600,'token_type':'bearer','user':user(uid)})
        name=path.split('/')[-1]
        if '/rpc/' not in path or name not in ['create_sales_order','set_sales_order_status','create_purchase_order','receive_purchase','add_inventory_stock','save_catalog_category']: return self.reply({'message':'Unsupported fixture mutation'},400)
        try:self.reply(rpc(name,body,self.uid()))
        except Exception as error:
            message=str(error);match=re.search(r'ERROR:\s+(\w{5}):\s+([^\n]+)',message)
            self.reply({'code':match[1] if match else 'P0001','message':match[2] if match else message},409)

if __name__=='__main__':
    if '--database' in sys.argv: database_tests()
    if '--serve' in sys.argv:
        print('Serving isolated SQL-backed test transport at 127.0.0.1:5440',flush=True)
        ThreadingHTTPServer(('127.0.0.1',5440),API).serve_forever()
