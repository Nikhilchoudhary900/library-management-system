export const template='Name,Phone,Seat,Shift,Monthly Fee,Joining Date,Paid Amount,Fee Month,Payment Date'
const header='Type,ID,Student ID,Name,Phone,Seat,Shift,Monthly Fee,Joining Date,Leaving Date,Fee Month,Paid Amount,Payment Date,Capacity'
const headerWithMethod=header+',Payment Method'
function require(ok,msg){if(!ok)throw Error(msg)}
const tidy=s=>s.trim().toLowerCase().replace(/[_ -]/g,'')
const safe=s=>/^[\s]*[=+@'\-]/.test(s)?"'"+s:s
const unpack=s=>s.startsWith("'")?s.slice(1):s
const rupees=n=>(n/100).toFixed(2)
export function backupCSV(db){
 const lines=[headerWithMethod]
 function add(...fields){lines.push(Array.from({length:15},(_,i)=>'"'+String(fields[i]??'').replaceAll('"','""')+'"').join(','))}
 add('Library','','','','','','','','','','','','',db.capacity)
 for(const s of db.students)add('Student',s.id,'',safe(s.name),safe(s.phone),s.seat,s.shift,rupees(s.fee),s.joined,s.ended)
 for(const r of db.rates)add('Rate','',r.student,'','','','',rupees(r.fee),'','',r.month)
 for(const p of db.payments)add('Payment',p.id,p.student,'','','','','','','',p.month,rupees(p.amount),p.day,'',p.method||'')
 for(const [day,ids] of Object.entries(db.attendance||{}))for(const id of ids)add('Attendance','',id,'','','','','','','','','',day)
 return '\uFEFF'+lines.join('\r\n')+'\r\n'
}
function parse(text){
 const rows=[]
 let row=[],field='',quoted=false,closed=false
 for(let i=0;i<=text.length;i++){
  const ch=text[i]??'\n'
  if(quoted){
   if(ch!=='"')field+=ch
   else if(text[i+1]==='"'){field+='"';i++}
   else{quoted=false;closed=true}
  }else if(ch===','||ch==='\n'||ch==='\r'){
   require(row.length<20,'Too many columns. Use the CSV template.')
   row.push(field);field='';closed=false
   if(ch!==','){
    if(row.some(x=>x.trim()))rows.push(row)
    row=[]
    if(ch==='\r'&&text[i+1]==='\n')i++
   }
  }else if(ch==='"'&&!field&&!closed)quoted=true
  else{require(!closed&&ch!=='"','Invalid CSV quoting near record '+(rows.length+1));field+=ch}
  require(field.length<=250&&rows.length<=30000,'CSV field too long or more than 30,000 rows.')
 }
 require(!quoted&&rows.length>1,'File is empty, has an open quote or contains only headers.')
 return rows
}
function integer(x,max=1000000){
 require(/^\d+$/.test(x)&&Number(x)<=max,'Invalid whole number or seat outside library capacity.')
 return Number(x)
}
function cents(x){
 require(/^\d{1,8}(\.\d{1,2})?$/.test(x),'Enter an amount in rupees, for example 700.00.')
 return Math.round(Number(x)*100)
}
function fromCSV(text,today,capacity){
 const rows=parse(text)
 const cols=rows.shift()
 const full=cols.join(',')===header||cols.join(',')===headerWithMethod
 const expected=template.split(',').map(tidy),keys=cols.map(tidy)
 if(!full)require(new Set(keys).size===keys.length&&keys.every(k=>expected.includes(k))&&['name','shift','monthlyfee'].every(k=>keys.includes(k)),'Use the standard template. Name, Shift and Monthly Fee are required.')
 const data={attendance:{},students:[],payments:[],rates:[],capacity:full?0:capacity}
 for(const [i,row] of rows.entries()){
  try{
   require(row.length===cols.length,'Wrong number of columns.')
   if(full){
    const [type,id,student,name,phone,seat,shift,fee,joined,ended,month,amount,day,cap,method]=row
    if(type==='Library'&&i===0)data.capacity=integer(cap,1000)
    else if(type==='Student')data.students.push({id:integer(id),name:unpack(name),phone:unpack(phone),seat:integer(seat),shift,fee:cents(fee),joined,ended:ended||null})
    else if(type==='Rate')data.rates.push({student:integer(student),month,fee:cents(fee)})
    else if(type==='Attendance'){
     require(date(day),'Invalid attendance date.')
     ;(data.attendance[day]??=[]).push(integer(student))
    }
    else if(type==='Payment')data.payments.push({id:integer(id),student:integer(student),month,amount:cents(amount),day,...(method?{method}:{})})
    else throw Error('Unknown backup row type.')
   }else{
    const v=Object.fromEntries(keys.map((k,j)=>[k,row[j].trim()]))
    const id=i+1,joined=v.joiningdate||today,fee=cents(v.monthlyfee)
    const shift=['Morning','Evening','Full day'].find(x=>tidy(x)===tidy(v.shift))
    data.students.push({id,name:v.name,phone:v.phone||'',seat:integer(v.seat||'0',capacity),shift,fee,joined,ended:null})
    data.rates.push({student:id,month:joined.slice(0,7),fee})
    const amount=cents(v.paidamount||'0')
    if(amount)data.payments.push({id:data.payments.length+1,student:id,amount,month:v.feemonth||today.slice(0,7),day:v.paymentdate||today})
    else require(!v.feemonth&&!v.paymentdate,'Add a paid amount or clear payment dates.')
   }
  }catch(e){throw Error('CSV row '+(i+2)+': '+e.message)}
 }
 return {data,full}
}
const date=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
const month=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[012])$/.test(x)
const validMoney=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999999999
function validate(data,today){
 const {capacity,students,rates,payments}=data
 require(Number.isInteger(capacity)&&capacity>=1&&capacity<=1000&&[students,rates,payments].every(Array.isArray),'Invalid Reading Room backup.')
 const ids=new Map(),receipts=new Set(),schedules=new Map(),paid=new Map()
 for(const [i,s] of students.entries()){
  const label='Student '+(i+1)+': '
  require(Number.isInteger(s.id)&&s.id>0&&s.id<=students.length&&!ids.has(s.id),label+'invalid or repeated ID.')
  require(typeof s.name==='string'&&s.name.trim()&&s.name.length<=70&&typeof s.phone==='string'&&s.phone.length<=25,label+'check name and phone.')
  require(date(s.joined)&&s.joined<=today&&(s.ended===null||(date(s.ended)&&s.ended>=s.joined&&s.ended<=today)),label+'check dates. Use YYYY-MM-DD, no future dates.')
  require(Number.isInteger(s.seat)&&s.seat>=0&&s.seat<=(s.ended?1000:capacity)&&['Morning','Evening','Full day'].includes(s.shift)&&validMoney(s.fee),label+'check seat, shift or fee.')
  ids.set(s.id,s);schedules.set(s.id,[])
 }
 for(const r of rates){
  require(ids.has(r.student)&&month(r.month)&&r.month<=today.slice(0,7)&&validMoney(r.fee),'Invalid fee history.')
  schedules.get(r.student).push(r)
 }
 rates.length=0
 for(const [id,list] of schedules){
  const s=ids.get(id)
  list.sort((a,b)=>b.month.localeCompare(a.month))
  require(list.length&&list[0].fee===s.fee&&list.at(-1).month<=s.joined.slice(0,7)&&new Set(list.map(r=>r.month)).size===list.length,'Missing or conflicting rate history for '+s.name)
  for(const r of list)rates.push(r)
 }
 for(const p of payments){
  const s=ids.get(p.student)
  require(s&&Number.isInteger(p.id)&&p.id>0&&p.id<=payments.length&&!receipts.has(p.id)&&validMoney(p.amount)&&p.amount>0&&date(p.day)&&p.day<=today&&month(p.month)&&s.joined.slice(0,7)<=p.month&&p.month<=(s.ended||today).slice(0,7),'Check payment dates, IDs and amounts.')
  receipts.add(p.id)
  const k=p.student+':'+p.month,total=(paid.get(k)||0)+p.amount
  require(total<=schedules.get(s.id).find(r=>r.month<=p.month).fee,'Payment exceeds the monthly fee for '+s.name)
  paid.set(k,total)
 }
}
function convertStudySpace(old){
 const ids=new Map(),students=[],rates=[],payments=[],attendance={}
 for(const s of old.students){
  require(typeof s.id==='string'&&!ids.has(s.id)&&typeof s.fee==='number','Invalid StudySpace student.')
  const id=ids.size+1
  ids.set(s.id,id)
  students.unshift({id,name:s.name,phone:s.phone||'',seat:s.seat,shift:s.shift,fee:cents(s.fee),joined:s.joined,ended:null})
  rates.push({student:id,month:s.joined.slice(0,7),fee:cents(s.fee)})
 }
 for(const p of old.payments){
  require(ids.has(p.studentId),'A payment belongs to a missing StudySpace student. Restore stopped to prevent loss.')
  payments.unshift({id:payments.length+1,student:ids.get(p.studentId),amount:cents(p.amount),day:p.date,month:p.month})
 }
 for(const [day,entries] of Object.entries(old.attendance||{})){
  for(const [key,present] of Object.entries(entries)){
   if(!present)continue
   require(present===true&&ids.has(key),'Unmatched StudySpace attendance entry.')
   ;(attendance[day]??=[]).push(ids.get(key))
  }
 }
 return {students,rates,payments,attendance,capacity:old.capacity}
}

export function prepare(db,source,today,restore=false){
 require(typeof source==='string'&&Buffer.byteLength(source)<=2*1024*1024,'Choose a CSV or JSON file up to 2 MB.')
 source=source.replace(/^\uFEFF/,'')
 let {full,data}=source.trimStart().startsWith('{')?{full:true,data:JSON.parse(source)}:fromCSV(source,today,db.capacity)
 if(full&&!data.rates&&Array.isArray(data.students)&&typeof data.students[0]?.id==='string')data=convertStudySpace(data)
 require(full===restore,restore?'Select a full Reading Room backup, not a student template.':'Use Restore backup for full backups.')
 validate(data,today)
 if(restore){
  require(data.students.length>0,'Empty backup. Nothing to recover.')
  const attendance=data.attendance??{}
  require(typeof attendance==='object'&&!Array.isArray(attendance),'Invalid attendance records.')
  for(const [day,list] of Object.entries(attendance)){
   require(date(day)&&day<=today&&Array.isArray(list)&&list.length===new Set(list).size&&list.every(id=>Number.isInteger(id)&&id>=1&&id<=data.students.length),'Invalid attendance date or student.')
  }
  db.attendance=attendance
  db.students=[];db.payments=[];db.rates=[]
 }
 const names=new Set(),seats=new Set()
 for(const s of [...db.students,...data.students]){
  if(s.ended)continue
  const key=s.name.toLowerCase().trim()+'|'+s.phone.replace(/\D/g,'')
  if(!full&&names.has(key)&&data.students.includes(s))throw Error('Duplicate name and phone for '+s.name+'. No changes saved.')
  names.add(key)
  if(s.seat)for(const sh of s.shift==='Full day'?['Morning','Evening']:[s.shift]){
   const k=s.seat+':'+sh
   require(!seats.has(k),'Seat '+s.seat+' is already occupied in the '+sh+' shift.')
   seats.add(k)
  }
 }
 const preview={full,attendance:Object.values(data.attendance||{}).reduce((n,x)=>n+x.length,0),active:data.students.filter(s=>!s.ended).length,capacity:data.capacity,count:data.students.length,payments:data.payments.length,total:data.payments.reduce((n,p)=>n+p.amount,0),sample:data.students.slice(0,8)}
 if(full)db.capacity=data.capacity
 const ns=db.students.length,np=db.payments.length
 db.students=data.students.map(s=>({...s,id:s.id+ns})).concat(db.students)
 db.rates=data.rates.map(r=>({...r,student:r.student+ns})).concat(db.rates)
 db.payments=data.payments.map(p=>({...p,id:p.id+np,student:p.student+ns})).concat(db.payments)
 return preview
}
