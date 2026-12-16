function check(ok,error='Check your entries and try again.'){if(!ok)throw new Error(error)}
function amount(x){
 check(/^\d{1,8}(\.\d{1,2})?$/.test(x))
 return Math.round(Number(x)*100)
}
export function change(db,d,today){
 const m=today.slice(0,7),id=Number(d.id||0),s=db.students.find(x=>x.id===id)
 const paid=month=>db.payments.reduce((n,p)=>n+(p.student===id&&p.month===month?p.amount:0),0)
 if(d.action==='capacity'){
  const c=Number(d.capacity)
  check(Number.isInteger(c)&&c>=1&&c<=1000&&!db.students.some(x=>!x.ended&&x.seat>c),'Keep all assigned seats within the new capacity of 1–1000.')
  db.capacity=c
 }else if(d.action==='student'){
  check(!id||s&&!s.ended)
  const name=String(d.name||'').trim(),phone=String(d.phone||'').trim(),seat=Number(d.seat),shift=d.shift,fee=amount(d.fee)
  check(name&&name.length<=70&&phone.length<=25&&Number.isInteger(seat)&&seat>=0&&seat<=db.capacity&&['Full day','Morning','Evening'].includes(shift))
  check(!seat||!db.students.some(x=>!x.ended&&x.id!==id&&x.seat===seat&&(shift===x.shift||[x.shift,shift].includes('Full day'))),'Seat already taken for this shift.')
  check(fee>=paid(m),'Fee is lower than the amount already paid.')
  const student=s||{id:db.students.length+1,joined:today,ended:null}
  Object.assign(student,{name,phone,seat,shift,fee})
  if(!s)db.students.unshift(student)
  if(db.rates.find(r=>r.student===student.id)?.fee!==fee){
   db.rates=db.rates.filter(r=>r.student!==student.id||r.month!==m)
   db.rates.unshift({student:student.id,month:m,fee})
  }
 }else if(d.action==='archive'){
  check(s&&!s.ended);s.ended=today
 }else if(d.action==='pay'){
  const month=d.month,n=amount(d.amount)
  check(s&&/^\d{4}-(0[1-9]|1[012])$/.test(month)&&s.joined.slice(0,7)<=month&&month<=(s.ended||today).slice(0,7))
  const rate=db.rates.find(r=>r.student===id&&r.month<=month)
  check(rate&&n>0&&n+paid(month)<=rate.fee,'Check the outstanding balance.')
  db.payments.unshift({id:db.payments.length+1,student:id,day:today,month,amount:n})
 }else check(false)
}
