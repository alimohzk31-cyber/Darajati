export const categories=[['motorcycles','دراجات نارية',0],['scooters','سكوترات',0],['ebikes','دراجات كهربائية',0],['bicycles','دراجات هوائية',0],['spare-parts','قطع غيار',1],['accessories','إكسسوارات',1],['maintenance','صيانة الدراجات',1]].map(([slug,name_ar,is_parts_or_accessories],i)=>({id:i+1,slug,name_ar,is_parts_or_accessories}));
const row=(id,category,title,price,extras={})=>({id,category_id:category,category_slug:categories[category-1].slug,category_name:categories[category-1].name_ar,is_parts_or_accessories:!!categories[category-1].is_parts_or_accessories,title,brand:'',description:'إعلان اختبار للمواصفات',keywords:'',governorate:'بغداد',area:'',price_iqd:price,price_unit:'iqd',engine_cc:null,motor_watts:null,model_year:null,condition:'used',status:'approved',is_demo:false,created_at:'2026-11-01 00:00:00',published_at:'2026-11-01 00:00:00',images:[],...extras});
export const rows=[
row(1001,1,'هوندا نظيفة أصولية',350000,{brand:'Honda',engine_cc:150,model_year:2020,description:'دراجة مسجلة ونظيفة'}),
row(1002,1,'ياماها وكالة',450000,{brand:'Yamaha',engine_cc:150,model_year:2023,condition:'new',governorate:'كربلاء'}),
row(1003,1,'سوزوكي',300000,{brand:'Suzuki',engine_cc:60,model_year:2021,governorate:'النجف'}),
row(1004,1,'كاوازاكي',1500000,{brand:'Kawasaki',engine_cc:250,model_year:2022,governorate:'البصرة'}),
row(1005,1,'تي في اس',800000,{brand:'TVS',engine_cc:125,model_year:2024,condition:'new',governorate:'بابل'}),
row(1006,1,'دايوان عظم أربعة كير نظيفة',400000,{brand:'Dayun',engine_cc:150,model_year:2020,governorate:'كربلاء'}),
row(1007,2,'سكوتر',350000,{engine_cc:60,model_year:2020,governorate:'كربلاء'}),
row(1008,2,'سكوتر كهرباء شحن',500000,{motor_watts:1000,model_year:2024,governorate:'كربلاء'}),
row(1009,3,'بايسكل شحن',600000,{motor_watts:750,model_year:2024,condition:'new'}),
row(1010,4,'بايسكل هوائية نظيفة',60000,{model_year:2021}),
row(1011,6,'خوذة كاسك حماية',60000,{condition:'new',governorate:'كربلاء'}),
row(1012,6,'ملابس حماية',100000),row(1013,5,'بطارية',350000,{condition:'new',governorate:'البصرة'}),
row(1014,5,'شاحن',100000,{condition:'new',governorate:'النجف'}),row(1015,5,'تاير',60000,{governorate:'بابل'}),
row(1016,5,'بريك',100000,{condition:'new',governorate:'كربلاء'}),row(1017,5,'محرك 150 سي سي',350000,{engine_cc:150}),
row(1018,7,'ورشة صيانة وتصليح',0,{governorate:'كربلاء',service_details:{service_type:'الصيانة العامة',workshop_address:'كربلاء',working_hours:''}}),
row(1019,1,'دراجة كلك',350000,{engine_cc:150,governorate:'كربلاء'}),row(1020,1,'زرنقي',600000,{engine_cc:125,governorate:'النجف'}),
row(1021,1,'بطيح',800000,{engine_cc:150,governorate:'البصرة'}),row(1022,1,'بزّون',100000,{engine_cc:60,governorate:'بابل'}),
row(1023,1,'عظم',100000,{engine_cc:125}),
row(1024,1,'هوندا نظيفة أصولية',100000,{brand:'Honda',engine_cc:150,status:'pending'}),
row(1025,1,'هوندا نظيفة أصولية',100000,{brand:'Honda',engine_cc:150,status:'rejected'}),
row(1026,1,'هوندا نظيفة أصولية',100000,{brand:'Honda',engine_cc:150,status:'sold'}),
];
export const cases=[];const add=(q,expected={},gold=null)=>cases.push({q,expected,gold});
for(const start of ['أريد','محتاج','أدور على','ابحث عن','اريد اشتري','عندكم','ممكن','لو سمحت أريد'])for(const noun of ['دراجة','دراجه','موتر','موتور'])add(`${start} ${noun}`,{excludePartsByDefault:true,engineCc:null,minPrice:null,maxPrice:null});
for(const [q,categoryIds,gold] of [['بايسكل شحن',[3],[1009]],['دراجة كهرباء',[3],[1009]],['electric bike',[3],[1009]],['دراجة هوائية',[4],[1010]],['بايسكل',[4],[1010]],['bicycle',[4],[1010]],['سكوتر',[2],[1007,1008]],['دراجة نارية',[1],null],['خوذة',[6],[1011]],['كاسك',[6],[1011]],['helmet',[6],[1011]],['ملابس حماية',[6],[1012]],['قطع غيار',[5],null],['سبير',[5],null],['إكسسوارات',[6],null],['بطارية',[5],[1013]],['battery',[5],[1013]],['شاحن',[5],[1014]],['تاير',[5],[1015]],['بريك',[5],[1016]],['محرك',[5],[1017]],['صيانة وتصليح',[7],[1018]],['ورشة',[7],[1018]],['ميكانيكي',[7],[1018]]])for(const start of ['أريد','محتاج'])add(`${start} ${q}`,{categoryIds},gold);
for(const [term,id] of [['كلك',1019],['زرنقي',1020],['بطيح',1021],['بزّون',1022],['عظم',1023],['أربعة كير',1006]])for(const prefix of ['أريد','محتاج','أدور على'])add(`${prefix} ${term}`,{categoryIds:[],brand:null},term==='عظم'?[1006,1023]:[id]);
for(const [brand,aliases,id] of [['Honda',['هوندا','honda','honad'],1001],['Yamaha',['ياماها','yamaha','يماها'],1002],['Suzuki',['سوزوكي','suzuki'],1003],['Kawasaki',['كاوازاكي','كاواساكي','kawasaki'],1004],['TVS',['TVS','تي في اس'],1005],['Dayun',['دايون','ديون','dayun'],1006]])for(const alias of aliases)add(`أريد ${alias}`,{brand},[id]);
const govs=[['بغداد','بغداد','baghdad'],['البصرة','البصرة','basra'],['نينوى','الموصل','mosul'],['أربيل','اربيل','erbil'],['النجف','النجف','najaf'],['كربلاء','كربلاء','karbala'],['بابل','الحلة','babil'],['الأنبار','الرمادي','anbar'],['ديالى','بعقوبة','diyala'],['ذي قار','الناصرية','nasiriyah'],['كركوك','كركوك','kirkuk'],['صلاح الدين','تكريت','tikrit'],['السليمانية','السليمانية','sulaymaniyah'],['دهوك','دهوك','duhok'],['واسط','الكوت','wasit'],['ميسان','العمارة','maysan'],['المثنى','السماوة','muthanna'],['القادسية','الديوانية','diwaniyah']];
for(const [governorate,ar,en] of govs){add(`أريد دراجة ب${ar}`,{governorate});add(`need bike in ${en}`,{governorate});}
for(const [number,spoken] of [[60,'ستين'],[100,'مية'],[150,'مية وخمسين'],[200,'ميتين'],[300,'ثلاثمية'],[350,'ثلاثمية وخمسين'],[500,'خمسميه'],[800,'ثمانمية'],[1500,'الف وخمسمية']]){if(number!==1500)add(`عندي ${spoken} ألف`,{maxPrice:number*1000,minPrice:null,maxPriceExclusive:false});add(`عندي ${number} ألف`,{maxPrice:number*1000,minPrice:null,maxPriceExclusive:false});add(`عندي ${String(number).replace(/\d/g,n=>'٠١٢٣٤٥٦٧٨٩'[+n])} ألف`,{maxPrice:number*1000});}
for(const [q,minPrice,maxPrice] of [['من 300 إلى 500 ألف',300000,500000],['من ٣٠٠ الى ٥٠٠ الف',300000,500000],['من ثلاثمية الى خمسميه الف',300000,500000],['from 300 to 500 thousand',300000,500000],['مليون ونص',null,1500000],['نص مليون',null,500000],['عندي مليون ونص',null,1500000],['عندي نص مليون',null,500000],['budget three hundred and fifty thousand',null,350000],['عندي ثلاثميةوخمسين الف',null,350000],['أقل من 500 ألف',null,500000],['فوق 300 ألف',300000,null]])add(q,{minPrice,maxPrice,engineCc:null,modelYear:null});
for(const [cc,spoken] of [[60,'ستين'],[125,'مية وخمسة وعشرين'],[150,'مية وخمسين'],[250,'ميتين وخمسين']])for(const text of [`${cc} سي سي`,`${cc}cc`,`${spoken} سي سي`])add(`أريد دراجة ${text}`,{engineCc:cc,maxPrice:null,modelYear:null});
for(const year of [2017,2020,2023,2026])for(const prefix of ['موديل','سنة','model'])add(`هوندا ${prefix} ${year}`,{modelYear:year,brand:'Honda',engineCc:null,maxPrice:null});
add('أريد دراجة أصولية',{condition:null},[1001]);add('أريد دراجة مستعملة ونظيفة',{condition:'used'},[1001,1006,1010]);add('أريد دراجة وكالة',{condition:null},[1002]);add('أريد دراجة بكربلاء سعرها أقل من 500 ألف',{governorate:'كربلاء',maxPrice:500000,maxPriceExclusive:true},[1002,1006,1007,1019]);
add('عندكم دراجة شحن؟',{categoryIds:[3]},[1009]);add('أريد دراجة 2020 ألف',{maxPrice:2020000,modelYear:null,engineCc:null});add('دراجة موديل ألفين وعشرين',{modelYear:2020,maxPrice:null});add('اريد دراجة غير مستعمل',{condition:'new'});add('i want a brand new motorcycle',{condition:'new',categoryIds:[1]});
add('أريد دراجة كلك',{categoryIds:[],brand:null},[1019]);add('اريد دراجة بطيح',{categoryIds:[],brand:null},[1021]);add('دَرّاجَة   هُونْدَا   بِكَرْبَلاء',{brand:'Honda',governorate:'كربلاء'});
add('مليون ونصف',{maxPrice:1500000,modelYear:null});add('مليون وخمسمية ألف',{maxPrice:1500000});add('budget one million and a half',{maxPrice:1500000});add('دراجة موديل الفينوعشرين',{modelYear:2020,maxPrice:null});
add('أريد سكوتر شحن',{categoryIds:[2,3],electricScooterIntent:true},[1008]);add('electric scooter',{categoryIds:[2,3],electricScooterIntent:true},[1008]);

add('أريد دايوان',{brand:'Dayun',categoryIds:[]},[1006]);
for(const term of ['أربعة قير','أربعة كير','4 كير','4 غيار','اربعه قير','٤ قير'])for(const prefix of ['','أريد ','محتاج ','أدور على '])add(prefix+term,{brand:null,categoryIds:[]},[1006]);
for(const term of ['دايون','دايوان'])for(const prefix of ['','أريد ','محتاج ','أدور على '])add(prefix+term,{brand:'Dayun'},[1006]);
for(const term of ['دراجة شحن','دراجة كهربائية','بايسكل شحن','دراجة هوائية كهربائية'])add('أريد '+term,{categoryIds:[3]},[1009]);
