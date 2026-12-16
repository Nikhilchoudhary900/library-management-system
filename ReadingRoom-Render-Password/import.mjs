import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=process.env
const {students,payments,capacity,rates}=JSON.parse(readFileSync(process.argv[2],'utf8'))
const num=n=>Number.isSafeInteger(n)&&n>=0
const month=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[012])$/.test(m)
const day=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)
assert(num(capacity)&&capacity>0&&capacity<=1000)
const ids=new Set()
for(const s of students){
 assert(num(s.id)&&s.id>0&&s.id<=students.length&&!ids.has(s.id))
 ids.add(s.id)
 assert(typeof s.name==='string'&&typeof s.phone==='string'&&num(s.seat)&&(s.ended||s.seat<=capacity)&&num(s.fee)&&day(s.joined)&&(s.ended===null||day(s.ended))&&['Morning','Evening','Full day'].includes(s.shift))
 assert(rates.some(r=>r.student===s.id&&r.month<=s.joined.slice(0,7)))
}
for(const r of rates)assert(ids.has(r.student)&&month(r.month)&&num(r.fee))
for(const p of payments)assert(ids.has(p.student)&&num(p.id)&&day(p.day)&&month(p.month)&&num(p.amount))
const records={students,payments,capacity,rates}
if(process.argv.includes('--check')){console.log('Backup format checked');process.exit(0)}
assert(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&key)
const endpoint=url+'/rest/v1/reading_versions'
const headers={apikey:key,'Content-Type':'application/json',...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})}
const res=await fetch(endpoint+'?select=rev&order=rev.desc&limit=1',{headers,redirect:'error'})
assert(res.ok&&(await res.json())[0]?.rev===0,'Use a newly initialized, empty database only.')
const saved=await fetch(endpoint,{method:'POST',headers,redirect:'error',body:JSON.stringify({rev:1,records})})
assert(saved.ok,'Import failed. Check database before retrying.')
console.log('Import saved. Check the counts and fees in Reading Room.')
