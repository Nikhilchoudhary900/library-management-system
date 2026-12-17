import {backupCSV,prepare} from './csv.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomBytes,timingSafeEqual,createHash,createHmac} from 'node:crypto'
import {change} from './records.mjs'
const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key,ADMIN_PASSWORD:password,PORT=8080}=process.env
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key||key.startsWith('sb_publishable_')||!password||password.trim().length<16||password.length>200)throw Error('Set the Supabase URL (no trailing slash), secret key and a 16–200 character admin password.')
const html=readFileSync(new URL('./index.html',import.meta.url))
import {pbkdf2} from 'node:crypto'
import {promisify} from 'node:util'
const derive=promisify(pbkdf2)
const hash=(pw,salt)=>derive(pw,salt,600000,32,'sha256')
const sessions=new Map(),limits=new Map()
const digest=s=>createHash('sha256').update(s).digest()
async function store(path,method='GET',data,table='reading_versions'){
 const r=await fetch(url+'/rest/v1/'+table+'?'+path,{method,headers:{...(method==='PATCH'?{Prefer:'return=representation'}:{}),apikey:key,'Content-Type':'application/json',...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(data),signal:AbortSignal.timeout(10000),redirect:'error'})
 if(r.status===409&&method==='POST')return false
 if(!r.ok)throw Error('Database unavailable')
 if(method==='PATCH')return (await r.json()).length===1
 if(method==='GET'){
  const [row]=await r.json()
  if(!row)throw Error('Database not initialized')
  return row
 }
 return true
}
const admin=()=>store('id=eq.1&select=version,salt,verifier','GET',undefined,'reading_admin')
const read=()=>store('select=rev,records&order=rev.desc&limit=1')
export const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
 const send=(code,x)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(x))}
 try{
  if(req.method==='GET'&&req.url==='/health')return send(200,{ok:true})
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)}
  if(req.method!=='POST'||req.url!=='/api'||req.headers['x-library']!=='1'||req.headers.origin!=='https://'+req.headers.host)return send(403,{error:'HTTPS required.'})
  const limit=sessions.has(req.headers['x-session'])?5*1024*1024:8192
  const chunks=[]
  let n=0
  for await(const c of req){if((n+=c.length)>limit)return send(413,{error:'File too large.'});chunks.push(c)}
  const d=JSON.parse(Buffer.concat(chunks).toString())
  const token=req.headers['x-session'],now=Date.now()
  for(const [k,v] of limits)if(v.until<=now)limits.delete(k)
  if(d.action!=='login'&&!sessions.has(token))return send(401,{error:'Please sign in again.'})
  const auth=await admin()
  if(d.action!=='login'&&auth.version!==sessions.get(token))return send(401,{error:'Sign in again.'})
  if(['login','password','restore','reset'].includes(d.action)){
   const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').pop().trim()
   const l=limits.get(ip)||{count:0,until:now+300000}
   if(l.count>=5)return send(429,{error:'Try again in five minutes.'})
   const valid=typeof d.password==='string'&&d.password.length<=200&&(auth.version===0?
    timingSafeEqual(digest(password),digest(d.password)):
    timingSafeEqual(await hash(d.password,auth.salt),Buffer.from(auth.verifier,'hex')))
   if(!valid){
    l.count++;limits.set(ip,l);return send(d.action==='login'?401:403,{error:'Incorrect admin password.'})
   }
   limits.delete(ip)
   if(d.action==='password'){
    if(typeof d.next!=='string'||Array.from(d.next.trim()).length<8||d.next.length>200||d.next===d.password)return send(400,{error:'Choose a different password of 8–200 characters.'})
    const salt=randomBytes(32).toString('hex')
    const verifier=(await hash(d.next,salt)).toString('hex')
    const ok=await store('id=eq.1&version=eq.'+auth.version,'PATCH',{version:auth.version+1,salt,verifier},'reading_admin')
    if(!ok)return send(409,{error:'Password already changed. Sign in again.'})
    sessions.clear()
    return send(200,{ok:true})
   }
   if(d.action==='login'){
   const t=randomBytes(32).toString('hex')
   sessions.set(t,auth.version)
   return send(200,{token:t})
   }
  }
  if(!sessions.has(token))return send(401,{error:'Please sign in again.'})
  if(d.action==='logout'){sessions.delete(token);return send(200,{ok:true})}
  const {rev,records}=await read(),today=new Date(now+19800000).toISOString().slice(0,10)
  if(d.action==='csv')return send(200,{csv:backupCSV(records)})
  if(['read','backup'].includes(d.action))return send(200,{...records,rev,today})
  const conflict=()=>send(409,{error:'Another device saved changes. Refresh and try again.'})
  if(rev!==d.rev)return conflict()
  const restore=['restore','restorePreview'].includes(d.action)
  if(d.action==='restore'&&d.confirmation!=='REPLACE')return send(400,{error:'Confirm replacement first.'})
  if(d.action==='resetBackup'||d.action==='reset'){
   if(!records.students.length&&!records.payments.length&&!records.rates.length&&!Object.keys(records.attendance||{}).length)return send(400,{error:'Library is already empty.'})
   const snapshot={...records,rev,today}
   const proof=createHmac('sha256',token).update('reset:'+rev+':'+today).digest('hex')
   if(d.action==='resetBackup'){
    const source=JSON.stringify(snapshot)
    try{
     if(Buffer.byteLength(JSON.stringify({source}))>5*1024*1024)throw Error()
     prepare({},source,today,true)
    }catch{return send(400,{error:'Backup could not be validated for recovery. Reset blocked.'})}
    return send(200,{snapshot,proof})
   }
   if(d.confirmation!=='RESET'||d.proof!==proof)return send(400,{error:'Download a fresh backup and type RESET.'})
   Object.assign(records,{students:[],rates:[],payments:[],attendance:{}})
  }else if(restore||d.action==='preview'||d.action==='import'){
   if(['import','restore'].includes(d.action)&&d.day!==today)return send(409,{error:'Preview the file again.'})
   try{
    const summary=prepare(records,d.source,today,restore)
    if(d.action==='preview'||d.action==='restorePreview')return send(200,{...summary,day:today})
   }catch(e){return send(400,{error:e instanceof TypeError||e instanceof SyntaxError?'Invalid file. Check the backup format.':e.message})}
  }else try{change(records,d,today)}catch{return send(400,{error:'Check your entries, shift availability and outstanding fees.'})}
  if(!await store('','POST',{rev:rev+1,records}))return conflict()
  if(rev>=100)await store('rev=lte.'+(rev-100),'DELETE').catch(()=>console.warn('History cleanup failed'))
  return send(200,{...records,rev:rev+1,today})
 }catch{return send(503,{error:'Check Supabase connectivity and refresh before retrying.'})}
})
if(import.meta.main){await admin();await read();server.listen(Number(PORT),'0.0.0.0')}
