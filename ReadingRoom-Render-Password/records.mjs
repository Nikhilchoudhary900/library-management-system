function check(ok,error='Check your entries and try again.'){if(!ok)throw new Error(error)}
function amount(x){
 check(/^\d{1,8}(\.\d{1,2})?$/.test(x))
 return Math.round(Number(x)*100)
}
export function change(db,d,today){
 const m=today.slice(0,7),id=Number(d.id||0),s=db.students.find(x=>x.id===id)
 const paid=month=>db.payments.reduce((n,p)=>n+(p.student===id&&p.month===month?p.amount:0),0)
 if(d.action==='attendance'){
  const day=d.day
  check(typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&day<=today&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day)
  const eligible=db.students.filter(x=>x.joined<=day&&(!x.ended||x.ended>=day))
  db.attendance??={}
  const marked=new Set(db.attendance[day]||[])
  if(d.all===true)eligible.forEach(x=>marked.add(x.id))
  else{
   check(eligible.some(x=>x.id===id)&&typeof d.present==='boolean')
   if(d.present)marked.add(id)
   else marked.delete(id)
  }
  db.attendance[day]=[...marked]
 }else if(d.action==='capacity'){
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
 }else if(d.action==='restoreStudent'){
  check(s&&s.ended)
  if(s.seat>db.capacity||db.students.some(x=>!x.ended&&x.seat===s.seat&&(x.shift===s.shift||x.shift==='Full day'||s.shift==='Full day')))s.seat=0
  s.ended=null
 }else if(d.action==='archive'){
  check(s&&!s.ended);s.ended=today
 }else if(d.action==='pay'){
  const month=d.month,n=amount(d.amount),method=d.method
  check(['Cash','UPI','Bank Transfer','Debit/Credit Card','Cheque','Other'].includes(method),'Choose a valid payment method.')
  check(s&&/^\d{4}-(0[1-9]|1[012])$/.test(month)&&s.joined.slice(0,7)<=month&&month<=(s.ended||today).slice(0,7))
  const rate=db.rates.find(r=>r.student===id&&r.month<=month)
  check(rate&&n>0&&n+paid(month)<=rate.fee,'Check the outstanding balance.')
  db.payments.unshift({id:db.payments.length+1,student:id,day:today,month,amount:n,method})
 }else if(d.action==='editPayment'){
  const paymentId=Number(d.paymentId),p=db.payments.find(x=>x.id===paymentId)
  check(p&&Number.isSafeInteger(paymentId),'Payment not found.')
  const month=d.month,day=d.day,n=amount(d.amount),method=d.method
  check(['Cash','UPI','Bank Transfer','Debit/Credit Card','Cheque','Other'].includes(method),'Choose a valid payment method.')
  check(typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&day<=today&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day)
  check(typeof month==='string'&&/^\d{4}-(0[1-9]|1[012])$/.test(month)&&day.slice(0,7)===month,'Payment date must be within the selected fee month.')
  const student=db.students.find(x=>x.id===p.student)
  check(student&&student.joined<=day&&(!student.ended||student.ended>=day),'Payment date must fall within the student\'s active dates.')
  const rate=db.rates.find(r=>r.student===p.student&&r.month<=month)
  const otherPaid=db.payments.reduce((sum,x)=>sum+(x.student===p.student&&x.month===month&&x.id!==paymentId?x.amount:0),0)
  check(rate&&n>0&&otherPaid+n<=rate.fee,'The edited amount exceeds the fee for this month.')
  Object.assign(p,{day,month,amount:n,method})
 }else check(false)
}
