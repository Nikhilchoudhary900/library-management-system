import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {change} from './records.mjs'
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
 await post('pay',{id:1,month:a.today.slice(0,7),amount:200,method:'Cash',rev:1})
 assert.equal((await post('backup')).payments[0].amount,20000)
 await post('logout')
 await post('read',{},401)
 const other=(await post('login',{password})).token
 token=(await post('login',{password})).token
 const next=randomUUID().slice(0,8)
 assert.ok(html.includes('New password · at least 8 characters'))
 assert.ok(html.includes('minlength="8"'))
 await post('password',{password,next:next.slice(0,7)},400)
 assert.equal(auth.version,0)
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
 const {template,backupCSV,prepare}=await import('./csv.mjs')
 const day=a.today
 const source='\uFEFF'+template+'\r\n"Patel, A",+911234567890,1,Evening,800,'+day+',300,'+day.slice(0,7)+','+day+'\r\n'
 const preview=await post('preview',{rev:2,source})
 assert.equal(preview.count,1)
 assert.equal(preview.total,30000)
 assert.equal((await post('read')).rev,2)
 await post('import',{rev:1,source,day},409)
 await post('import',{rev:2,source:source.replace('Evening','Full day'),day},400)
 assert.equal((await post('read')).students.length,1)
 const imported=await post('import',{rev:2,source,day})
 assert.equal(imported.students.length,2)
 assert.equal(imported.payments[0].student,2)
 assert.equal(imported.students[0].name,'Patel, A')
 await post('import',{rev:3,source,day},400)
 const prior=(await post('csv')).csv
 await post('archive',{id:2,rev:3})
 const file=(await post('csv')).csv
 await post('preview',{rev:4,source:file},400)
 const original=await post('backup')
 for(const backup of [file,JSON.stringify(original)]){
  const data={students:[],rates:[],payments:[],capacity:10}
  assert.equal(prepare(data,backup,day,true).full,true)
  for(const field of ['students','rates','payments','capacity'])assert.deepEqual(data[field],original[field])
 }
 const large=template+'\n'+Array.from({length:400},(_,i)=>'Student '+i+',,,Morning,500,,,,').join('\n')
 assert.equal((await post('preview',{rev:4,source:large})).count,400)
 for(const bad of ['Bad heading\n1',source.replace('800','200'),source.replace('Evening','Invalid'),source.replace(day,'2025-02-30'),source.replace('"Patel, A"','"bad')]){
  await post('preview',{source:bad,rev:4},400)
 }
 assert.equal((await post('read')).rev,4)
 const restore={source:prior,day,rev:4,password:next,confirmation:'REPLACE'}
 assert.equal((await post('restorePreview',{rev:4,source:prior})).active,2)
 await post('restorePreview',{rev:4,source},400)
 await post('restore',{...restore,password:'wrong'},403)
 await post('restore',{...restore,confirmation:''},400)
 await post('restore',{...restore,rev:3},409)
 assert.equal((await post('read')).rev,4)
 const restored=await post('restore',restore)
 assert.equal(restored.students.find(s=>s.id===2).ended,null)
 assert.equal(restored.payments.length,2)
 assert.equal(restored.students.length,2)
 const rollback=await post('restore',{...restore,source:JSON.stringify(original),rev:5})
 assert.deepEqual(rollback.students,original.students)
 assert.deepEqual(rollback.payments,original.payments)
 row={rev:7,records:{capacity:40,students:[],rates:[],payments:[]}}
 assert.equal((await post('restore',{...restore,rev:7})).students.length,2)
 const sample={capacity:80,students:[{id:'x',name:'Sample',phone:'',seat:2,shift:'Full day',joined:day,fee:700}],payments:[{studentId:'x',amount:250,month:day.slice(0,7),date:day}],attendance:{[day]:{x:true}}}
 const converted=await post('restore',{...restore,source:JSON.stringify(sample),rev:8})
 assert.equal(converted.students[0].fee,70000)
 assert.equal(converted.payments[0].amount,25000)
 assert.deepEqual(converted.attendance[day],[1])
 const copy={students:[],payments:[],rates:[]}
 prepare(copy,(await post('csv')).csv,day,true)
 assert.deepEqual(copy.attendance,converted.attendance)
 const unmarked=await post('attendance',{day,id:1,present:false,rev:9})
 assert.equal(unmarked.attendance[day].length,0)
 const marked=await post('attendance',{day,all:true,rev:10})
 assert.deepEqual(marked.attendance[day],[1])
 const els={},document={getElementById:id=>els[id]??={}}
 const render=new Function('document','records','assert',html.split('<script>')[1].split('</script>')[0].split("document.addEventListener('click'")[0]+`
 db=records;month=db.today.slice(0,7)
 for(page=0;page<6;page++){
  draw()
  const result=$('panel').innerHTML
  if(page===1)assert.ok(result.includes('>Edit</button>')&&result.includes('>Delete</button>'))
  assert.ok(result.includes(['Seat occupancy','Search by name','S-02','Record payment','Upload backup','Undo'][page]),'Screen '+page)
  for(const attr of result.matchAll(/on(?:click|change|submit|input)="([^"]*)"/g))new Function(attr[1])
 }`)
 render(document,marked,assert)
 const edited=await post('student',{rev:marked.rev,id:1,name:'Edited',seat:2,shift:'Full day',fee:700,phone:''})
 assert.equal(edited.students[0].name,'Edited')
 const deleted=await post('archive',{rev:edited.rev,id:1})
 assert.equal(deleted.students[0].ended,day)
 const back=await post('restoreStudent',{rev:deleted.rev,id:1})
 assert.equal(back.students[0].seat,2)
 assert.equal(back.students[0].ended,null)
 const removed=await post('archive',{rev:back.rev,id:1})
 const newBooking=await post('student',{rev:removed.rev,name:'Other',seat:2,shift:'Morning',fee:500,phone:''})
 await post('restoreStudent',{rev:removed.rev,id:1},409)
 const recovered=await post('restoreStudent',{rev:newBooking.rev,id:1})
 assert.equal(recovered.students.find(s=>s.id===1).seat,0)
 assert.equal(recovered.students.find(s=>s.id===2).seat,2)
 assert.deepEqual(recovered.payments,marked.payments)
 assert.deepEqual(recovered.attendance,marked.attendance)
 assert.ok(html.includes('onclick="openReset()"'))
 const current=recovered.rev
 const savedReset=await post('resetBackup',{rev:current})
 const resetArgs={rev:current,confirmation:'RESET',proof:savedReset.proof,password:next}
 await post('reset',{...resetArgs,password:'wrong'},403)
 await post('reset',{...resetArgs,confirmation:'wrong'},400)
 await post('reset',{...resetArgs,proof:''},400)
 await post('reset',{...resetArgs,rev:current-1},409)
 assert.deepEqual(await post('read'),recovered)
 const cleared=await post('reset',resetArgs)
 assert.equal(cleared.capacity,recovered.capacity)
 assert.deepEqual(cleared.attendance,{})
 for(const key of ['students','payments','rates'])assert.deepEqual(cleared[key],[])
 await post('reset',resetArgs,409)
 await post('resetBackup',{rev:cleared.rev},400)
 token=(await post('login',{password:next})).token
 const restoredReset=await post('restore',{...restore,rev:cleared.rev,source:JSON.stringify(savedReset.snapshot)})
 for(const k of ['students','payments','attendance','capacity'])assert.deepEqual(restoredReset[k],recovered[k])
 console.log('Guarded reset, unchanged password, retained capacity and backup recovery passed.')
 console.log('Edit, removal, restore, seat conflict and retained history passed.')
 console.log('Six screen templates, StudySpace conversion and attendance round trip passed.')
 console.log('Partial and empty library restore, password, stale preview and rollback passed.')
 await post('logout')
 for(const action of ['csv','preview','import','restore','restorePreview','reset','resetBackup'])await post(action,{source,rev:4,day},401)
 console.log('CSV preview, validation, rollback, large file, archive, fees, permission checks and CSV/JSON round trips passed.')
 console.log('Password rotation and restart passed.')
 console.log('Login, access, conflicts, fees, backup and logout passed using a simulated Supabase API.')

 const paymentDb={
  students:[{id:1,name:'Test student',joined:day,ended:null,fee:70000}],
  rates:[{student:1,month:day.slice(0,7),fee:70000}],
  payments:[{id:1,student:1,day,month:day.slice(0,7),amount:20000,method:'Cash'}]
 }
 change(paymentDb,{action:'editPayment',paymentId:1,amount:'250',day,month:day.slice(0,7),method:'UPI'},day)
 assert.equal(paymentDb.payments[0].amount,25000)
 assert.equal(paymentDb.payments[0].day,day)
 assert.equal(paymentDb.payments[0].method,'UPI')
 const newPaymentDb=structuredClone(paymentDb)
 newPaymentDb.payments=[]
 change(newPaymentDb,{action:'pay',id:1,amount:'100',month:day.slice(0,7),method:'Cash'},day)
 assert.equal(newPaymentDb.payments[0].method,'Cash')
 assert.throws(()=>change(structuredClone(newPaymentDb),{action:'pay',id:1,amount:'100',month:day.slice(0,7),method:'Invalid'},day))
 assert.throws(()=>change(structuredClone(paymentDb),{action:'editPayment',paymentId:1,amount:'100',day,month:day.slice(0,7),method:'Invalid'},day))
 assert.throws(()=>change(structuredClone(paymentDb),{action:'editPayment',paymentId:1,amount:'800',day,month:day.slice(0,7)},day))
 assert.throws(()=>change(structuredClone(paymentDb),{action:'editPayment',paymentId:1,amount:'100',day,month:'2020-01'},day))
 assert.throws(()=>change(structuredClone(paymentDb),{action:'editPayment',paymentId:999,amount:'100',day,month:day.slice(0,7)},day))
 console.log('Payment method recording/editing, invalid-method rejection, amount cap, month/date consistency and missing receipt validation passed.')
}finally{server.close()}
