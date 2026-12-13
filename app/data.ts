export const cats=['Бүх бараа','Гар утас','Зөөврийн компьютер','Таблет','Ухаалаг цаг','Чихэвч','Камер','Чанга яригч','Тоглоом']
export const seed=['AirPods Max','iPhone 15 Pro','MacBook Air M3','Apple Watch S9','AirPods Pro 2','iPad Air','Fujifilm X-T5','Flip 6','DualSense'].map((name,i)=>({name,id:String(i),cat:[5,1,2,4,5,3,6,7,8][i],price:[1890,3590,4290,1290,790,2190,5890,490,269][i]*1000,img:'/'+i+'.webp'}))
export const states=['Шинэ','Бэлтгэж байна','Бэлэн','Хүргэлтэд гарсан','Хүлээлгэн өгсөн','Цуцалсан']
