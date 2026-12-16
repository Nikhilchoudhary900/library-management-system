import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
const html=readFileSync('index.html','utf8')
new Function(html.split('<script>')[1].split('</script>')[0])
const password=randomUUID()
Object.assign(process.env,{ADMIN_PASSWORD:password,SUPABASE_URL:'https://test.supabase.co',SUPABASE_SECRET_KEY:'mock'})
let {server}=await import('./server.mjs')
const request=global.fetch
let row={rev:0,records:{capacity:40,students:[],payments:[],rates:[]}}
let auth={version:0}
global.fetch=async(url,options)=>{
 if(url.includes('/reading_admin?')){
  if(options.method==='PATCH'){
   assert.ok(url.endsWith('version=eq.'+auth.version))
   auth=JSON.parse(options.body)
  }
  return Response.json([auth])
 }
 assert.ok(url.startsWith('https://test.supabase.co/rest/v1/reading_versions?'))
 if(options.method==='GET')return Response.json([row])
 const next=JSON.parse(options.body)
 if(next.rev<=row.rev)return new Response(null,{status:409})
 row=next
 return new Response(null,{status:201})
}
await new Promise(r=>server.listen(0,'127.0.0.1',r))
let host='127.0.0.1:'+server.address().port
let token=''
async function post(action,data={},status=200){
 const r=await request('http://'+host+'/api',{method:'POST',headers:{origin:'https://'+host,'X-Library':'1','X-Session':token},body:JSON.stringify({action,...data})})
 assert.equal(r.status,status)
 return r.json()
}
try{
 for(const a of ['read','student','pay','backup'])await post(a,{},401)
 await post('login',{password:'wrong'},401)
 token=(await post('login',{password})).token
 const later=Date.now()+86400000
 Date.now=()=>later
 assert.equal((await post('read')).rev,0)
 const s={name:'A',phone:'',shift:'Morning',seat:1,fee:700,rev:0}
 const a=await post('student',s)
 await post('student',s,409)
 await post('student',{...s,shift:'Full day',rev:1},400)
 await post('pay',{id:1,month:a.today.slice(0,7),amount:200,rev:1})
 assert.equal((await post('backup')).payments[0].amount,20000)
 await post('logout')
 await post('read',{},401)
 const other=(await post('login',{password})).token
 token=(await post('login',{password})).token
 const next=randomUUID()
 await post('password',{password:'wrong',next},403)
 await post('password',{password,next:password},400)
 await post('password',{password,next})
 assert.ok(!JSON.stringify(auth).includes(next))
 await post('read',{},401)
 token=other
 await post('backup',{},401)
 await new Promise(r=>server.close(r))
 server=(await import('./server.mjs?restart')).server
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 host='127.0.0.1:'+server.address().port
 await post('login',{password},401)
 token=(await post('login',{password:next})).token
 assert.equal((await post('backup')).payments[0].amount,20000)
 console.log('Password rotation and restart passed.')
 console.log('Login, access, conflicts, fees, backup and logout passed using a simulated Supabase API.')
}finally{server.close()}
