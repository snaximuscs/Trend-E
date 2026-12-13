import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../chatgpt-auth'
import {seed,cats,states} from '../data'
export async function POST(req:Request){
 const send=(data:any)=>Response.json(data,{headers:{'Cache-Control':'no-store'}})
 const fail=(error='Мэдээллээ шалгана уу')=>send({error})
 if(req.headers.get('x-trend')!=='1')return fail()
 const {shop:s,op,...b}=await req.json() as any
 if(!/^[a-z0-9-]{2,40}$/.test(s)||typeof s!=='string')return fail()
 const user=await getChatGPTUser(),email=user?.email.toLowerCase()
 const db=env.DB!
 const get=async(id:string)=>JSON.parse(await db.prepare('select data from records where id=?').bind(id).first<string>('data')||'null')
 const add=(kind:string,key:string,data:any)=>db.prepare('insert into records values(?,?,?,?)').bind(s+':'+kind+':'+key,s,kind,JSON.stringify(data))
 const list=async(kind:string)=>(await db.prepare('select data from records where shop=? and kind=? order by rowid desc').bind(s,kind).all<any>()).results.map(r=>JSON.parse(r.data))
 const root=await get('trend:owner:main'),boss=!!user&&root?.uid===user.userId
 const owner=await get(s+':owner:main')
 const manage=boss||!!email&&owner?.email===email
 const admin=manage||!!email&&!!await get(s+':admin:'+email)
 const valid=(v:any,n=90)=>typeof v==='string'&&v.trim()&&v.length<=n
 const mail=typeof b.email==='string'?b.email.trim().toLowerCase():''
 if(op==='setup'&&!root&&user&&s==='trend')await add('owner','main',{uid:user.userId,email,name:'Trend Shop',slug:s}).run()
 else if(op==='create'&&boss&&!owner&&valid(b.name,40)&&/^\S+@\S+\.\S+$/.test(mail))await add('owner','main',{email:mail,name:b.name,slug:s}).run()
 else if(!owner&&s!=='trend')return fail('Дэлгүүр олдсонгүй эсвэл энэ нэр бүртгэлтэй байна')
 else{
 const edits=await list('product'),products=[...edits,...(s==='trend'?seed.filter(p=>!edits.some(e=>e.id===p.id)):[])].filter(p=>!p.hidden)
 if(op==='load')return send({products,name:owner?.name||'Trend Shop',setup:!root,admin,manage,boss,email})
 if(op==='order'){
 if(!valid(b.name)||!/^\d{8}$/.test(b.phone)||!['Хүргэлт','Өөрөө авах'].includes(b.mode)||b.mode==='Хүргэлт'&&!valid(b.address,400)||!Array.isArray(b.cart)||!b.cart.length||b.cart.length>100)return fail()
 const items=[]
 for(const [id,q] of b.cart){const p=products.find(x=>x.id===id);if(!p||!Number.isInteger(q)||q<1||q>99)return fail();items.push({name:p.name,q,price:p.price})}
 const id=crypto.randomUUID().slice(0,12).toUpperCase(),total=items.reduce((a,i)=>a+i.price*i.q,0)
 await add('order',id,{id,items,total,name:b.name,phone:b.phone,mode:b.mode,address:b.mode==='Хүргэлт'?b.address:'',paid:false,status:states[0],date:Date.now()}).run()
 return send({id,total})
 }
 if(!admin||!owner)return fail('Эрх хүрэлцэхгүй байна')
 if(op==='panel')return send({orders:await list('order'),admins:manage?[owner,...await list('admin')]:[],shops:boss?(await db.prepare("select data from records where kind='owner'").all<any>()).results.map(r=>JSON.parse(r.data)):[]})
 if(op==='update'&&states.includes(b.status)&&typeof b.paid==='boolean')await db.prepare("update records set data=json_set(data,'$.status',?,'$.paid',json(?)) where shop=? and kind='order' and id=?").bind(b.status,JSON.stringify(b.paid),s,s+':order:'+b.id).run()
 else if(op==='invite'&&manage&&/^\S+@\S+\.\S+$/.test(mail)&&mail!==owner.email&&!await get(s+':admin:'+mail))await add('admin',mail,{email:mail}).run()
 else if(op==='remove'&&manage)await db.prepare("delete from records where id=? and shop=? and kind='admin'").bind(s+':admin:'+mail,s).run()
 else if(op==='product'&&valid(b.name)&&Number.isSafeInteger(b.price)&&b.price>0&&b.price<=1e10&&cats[b.cat]&&valid(b.img,1500)&&/^https:\/\//.test(b.img)){const id=crypto.randomUUID();await add('product',id,{id,name:b.name,price:b.price,cat:b.cat,img:b.img}).run()}
 else if(op==='hide'&&products.some(p=>p.id===b.id)){if(seed.some(p=>p.id===b.id))await add('product',b.id,{id:b.id,hidden:true}).run();else await db.prepare("delete from records where shop=? and kind='product' and id=?").bind(s,s+':product:'+b.id).run()}
 else return fail()
 }
 return send({ok:true})
}
