const fs=require('fs');global.window=undefined;
const JSZip=require('../app/jszip.min.js');
const {buildReport,fillSheet}=require('../app/xlsx-export.js');
const tpl=JSON.parse(fs.readFileSync('../app/template.json','utf8'));
const p={name:'Тест',head:{client:'Клиент А',title:'Ролик',date:'06.12.2026',director:'Режиссёр'},rowNames:{181:'Своя позиция',160:'Такси (переименовано)'},incomes:[{source:'ООО Ромашка',net:1000000,rate:10,date:'2026-12-01',t:1},{source:'ИП Иванов',net:500000,rate:6,vat:true,date:'2026-12-02',t:2},{source:'ООО Ромашка',net:200000,rate:10,date:'2026-12-03',t:3},{source:'Наличные',net:50000,rate:0,date:'2026-12-03',t:4}],expenses:[
 {row:14,type:'cash',amount:10000,comment:'аванс',date:'2026-12-01',t:1},
 {row:14,type:'cash',amount:2500.5,rate:6,comment:'доплата',date:'2026-12-02',t:2},
 {row:14,type:'bank',amount:50000,date:'2026-12-02',t:3},
 {row:73,type:'bank',amount:120000,rate:10,vat:true,comment:'счёт 15',date:'2026-12-03',t:4},
 {row:181,type:'cash',amount:777,comment:'',date:'2026-12-03',t:5},
 {row:218,type:'cash',amount:30000,comment:'гонорар',date:'2026-12-03',t:6},
 {row:228,type:'bank',amount:15000,date:'2026-12-03',t:7},
]};
const {value}=fillSheet(tpl,p);
const show=['F73','E245','E242','E245','E248','E251','C257','E14','F14','J14','E70','F70','J70','F73','E186','E209','F207','F209','J209','E221','F221','J232','J233','J234','J235','C257','C258','C259','D7','D9','D11','H207'];
console.log(show.map(r=>r+'='+value(r)).join('  '));
buildReport(tpl,p,JSZip).then(b=>{fs.writeFileSync('/home/user/kt/build/out.xlsx',b);console.log('ok',b.length)});
