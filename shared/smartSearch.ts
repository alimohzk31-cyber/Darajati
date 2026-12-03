import {SEARCH_DICTIONARY,GOVERNORATES} from './searchDictionary';
import {isReservedSearchText} from './privateSearchEntry';
import type {SmartSearchChip,SmartSearchConflict,SmartSearchClarification} from '../src/types';
export type SearchCategory={id:number;slug:string;name_ar:string;is_parts_or_accessories:boolean|number};
export type SearchSynonym={term:string;normalized_term?:string;target_type:string;canonical_value:string;category_id:number|null;is_active:number|boolean;disambiguation_options_json?:string;category_name?:string|null};
export type SearchInput={q?:string;governorate?:string;categoryId?:number|null;minPrice?:number|string|null;maxPrice?:number|string|null;sort?:string;hideDemo?:boolean;ignoredChips?:string[];brandFilter?:string;conditionFilter?:'new'|'used'|null};
export function normalizeSearchText(input:string):string{
 let value=String(input||'').toLowerCase().trim();const ar='٠١٢٣٤٥٦٧٨٩',fa='۰۱۲۳۴۵۶۷۸۹';for(let i=0;i<10;i++)value=value.replaceAll(ar[i],String(i)).replaceAll(fa[i],String(i));
 return value.replace(/(\d)[,٬](?=\d{3}(?:\D|$))/g,'$1').replace(/٫/g,'.').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/گ/g,'ك').replace(/پ/g,'ب').replace(/چ/g,'ج').replace(/ڤ/g,'ف').replace(/[^\p{L}\p{N}\s.]/gu,' ').replace(/(\d)(?=\p{L})/gu,'$1 ').replace(/(\p{L})(?=\d)/gu,'$1 ').replace(/\s+/g,' ').trim();
}
const entries=SEARCH_DICTIONARY.map(entry=>({...entry,aliases:[...new Set([entry.key,...entry.aliases].map(normalizeSearchText))]}));
const aliasEntries=entries.flatMap(entry=>entry.aliases.map(alias=>({entry,alias}))).sort((a,b)=>b.alias.length-a.alias.length);
const entryByAlias=new Map(entries.flatMap(entry=>entry.aliases.map(alias=>[alias,entry] as const)));
const protectedNames=new Set(entries.filter(e=>e.kind==='literal').map(e=>normalizeSearchText(e.key)));
const escape=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const phrase=(value:string)=>new RegExp(`(?:^|\\s)${escape(value)}(?=\\s|$)`,'g');
const numbers:Record<string,number>={صفر:0,واحد:1,واحده:1,وحده:1,اثنين:2,اثنان:2,ثنين:2,تنين:2,ثلاث:3,ثلاثه:3,تلاته:3,اربع:4,اربعه:4,خمس:5,خمسه:5,ست:6,سته:6,سبع:7,سبعه:7,ثمان:8,ثمانيه:8,تسع:9,تسعه:9,عشر:10,عشره:10,احدعش:11,حدعش:11,اثنعش:12,ثنعش:12,ثلاثتعش:13,اربعتعش:14,خمستعش:15,ستعش:16,سبعتعش:17,ثمنتعش:18,تسعتعش:19,عشرين:20,عشرون:20,ثلاثين:30,ثلاثون:30,اربعين:40,اربعون:40,خمسين:50,خمسون:50,ستين:60,ستون:60,سبعين:70,سبعون:70,ثمانين:80,ثمانون:80,تسعين:90,تسعون:90,ميه:100,مئه:100,مائه:100,ميات:100,ميتين:200,مئتين:200,مائتين:200,ثلاثميه:300,ثلاثمئه:300,ثلاثمائه:300,اربعميه:400,اربعمئه:400,اربعمائه:400,خمسميه:500,خمسمئه:500,خمسمائه:500,ستميه:600,ستمئه:600,ستمائه:600,سبعميه:700,سبعمائه:700,ثمانميه:800,ثمانمائه:800,تسعميه:900,تسعمائه:900,نص:.5,نصف:.5,ربع:.25,zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,hundred:100,half:.5,quarter:.25};
function numberWord(word:string){return numbers[word]??(word.startsWith('و')?numbers[word.slice(1)]:undefined);}
export function normalizeSpokenNumbers(text:string):string{
 const words=text.split(' ').flatMap(word=>{for(let position=1;position<word.length;position++)if(word[position]==='و'&&(numbers[word.slice(0,position)]!==undefined||word.slice(0,position)==='الفين')&&numbers[word.slice(position+1)]!==undefined)return[word.slice(0,position),'و',word.slice(position+1)];return[word];}),out:string[]=[];
 for(let i=0;i<words.length;i++){
  if(numberWord(words[i])===undefined){out.push(words[i]);continue;}
  if(words[i].startsWith('و')&&numbers[words[i]]===undefined&&/(?:مليون|الف|thousand|million|^k$)/.test(out.at(-1)||''))out.push('و');
  let sum=0;
  for(;i<words.length;i++){
   if((words[i]==='و'||words[i]==='and')&&numberWord(words[i+1]||'')!==undefined)continue;
   const n=numberWord(words[i]);if(n===undefined)break;
   sum=n===100&&sum>0&&sum<10?sum*100:sum+n;
  }
  out.push(String(sum));i--;
 }
 return out.join(' ');
}
const moneyUnit='(?:مليونين|مليون|ملايين|الفين|الف|الاف|million|millions|thousand|thousands|k|دينار|iqd)';
const amount=`(?:\\d+(?:\\.\\d+)?(?:\\s*${moneyUnit})?|${moneyUnit})(?:\\s+(?:و|and)\\s*\\d+(?:\\.\\d+)?(?:\\s*${moneyUnit})?)?`;
const explicitAmount=`(?:\\d+(?:\\.\\d+)?\\s*)?${moneyUnit}(?:\\s+(?:و|and)\\s*\\d+(?:\\.\\d+)?(?:\\s*${moneyUnit})?)?`;
export function parseMoney(text:string,implicitScale=1):number|null{
 const value=normalizeSpokenNumbers(normalizeSearchText(text).replace(/(?:^|\s)ونص(?=\s|$)/g,' و نص'));
 const chunks=value.replace(/\b(?:iqd|dinar|dinars)\b|دينار|عراقي/g,'').split(/\s+(?:و|and)\s*/);let total=0,lastScale=implicitScale;
 for(const chunk of chunks){const m=chunk.trim().match(new RegExp(`^(?:(\\d+(?:\\.\\d+)?)\\s*)?(${moneyUnit})?$`));if(!m||(!m[1]&&!m[2]))return null;const unit=m[2]||'';const scale=/مليون|million/.test(unit)?1e6:/الف|الاف|thousand|^k$/.test(unit)?1000:(m[1]&&Number(m[1])<1?lastScale:implicitScale);const coefficient=m[1]?Number(m[1]):unit==='مليونين'||unit==='الفين'?2:1;total+=coefficient*scale;if(unit)lastScale=scale;}
 return Number.isSafeInteger(total)&&total>=0&&total<=1e9?total:null;
}
export type ParsedIntent={originalQuery:string;normalizedQuery:string;governorate:string|null;categoryIds:number[];categoryLabel:string|null;excludePartsByDefault:boolean;electricScooterIntent:boolean;brand:string|null;condition:'new'|'used'|null;engineCc:number|null;motorWatts:number|null;modelYear:number|null;minPrice:number|null;maxPrice:number|null;minPriceExclusive:boolean;maxPriceExclusive:boolean;priceLabel:string|null;keywords:string[];matchedSynonyms:any[];clarifications:SmartSearchClarification[]};
const fillers=new Set(normalizeSearchText('اريد محتاج محتاجه محتاجين ادور ابحث عندكم عندك عندي ممكن فدوه رجاء لو سمحت من فضلك اشتري شراء على عن في من الى بس و او يكون تكون سعرها سعره سعر حالتها حالته i want need looking look for a an the please find me have you do to in with and at').split(' '));
export function parseLocalQuery(raw:string,categories:SearchCategory[],synonyms:SearchSynonym[]=[],ignoredChips:string[]=[]):ParsedIntent{
 const ignored=new Set(ignoredChips);let working=normalizeSearchText(raw.slice(0,200));const original=working;
 const intent:ParsedIntent={originalQuery:raw,normalizedQuery:original,governorate:null,categoryIds:[],categoryLabel:null,excludePartsByDefault:false,electricScooterIntent:false,brand:null,condition:null,engineCc:null,motorWatts:null,modelYear:null,minPrice:null,maxPrice:null,minPriceExclusive:false,maxPriceExclusive:false,priceLabel:null,keywords:[],matchedSynonyms:[],clarifications:[]};
 // Split attached conjunctions only for known words, never blindly (e.g. واسط).
 working=working.split(' ').flatMap(word=>word.startsWith('و')&&(aliasEntries.some(a=>a.alias===word.slice(1))||['مستعمله','جديده','نظيفه'].includes(word.slice(1)))?['و',word.slice(1)]:[word]).join(' ');
 working=normalizeSpokenNumbers(working.replace(/(?:^|\s)ونص(?=\s|$)/g,' و نص').replace(/and a half/g,'and half').replace(/(?:^|\s)(?:ادور|ابحث)\s+علي/g,' ').replace(/(?:^|\s)looking\s+for/g,' '));
 working=working.replace(/(موديل|سنه|model|year)\s+(?:الفين|2 thousand)\s*(?:و\s*|and\s*)?(\d{1,2})?(?=\s|$)/g,(_match,prefix,year)=>`${prefix} ${2000+Number(year||0)}`);
 const extract=(re:RegExp,apply:(match:RegExpMatchArray)=>void)=>{const match=working.match(re);if(match){apply(match);working=working.replace(match[0],' ').replace(/\s+/g,' ').trim();return true;}return false;};
 extract(/(?:^|\s)(\d{2,4})\s*(?:cc|c\.c\.|سي\s*سي|سيسي)(?=\s|$)/,m=>{if(!ignored.has('engineCc')&&!ignored.has('cc')&&+m[1]>=30&&+m[1]<=2500)intent.engineCc=+m[1];})||extract(/(?:^|\s)(?:سعه\s+(?:المحرك\s*)?|حجم\s+المحرك\s*)(\d{2,4})(?=\s|$)/,m=>{if(!ignored.has('engineCc'))intent.engineCc=+m[1];});
 extract(/(?:^|\s)(\d{2,5})\s*(?:w|watts?|واط|وات)(?=\s|$)/,m=>{if(!ignored.has('motorWatts')&&+m[1]>=100&&+m[1]<=20000)intent.motorWatts=+m[1];});
 const setPrice=(min:number|null,max:number|null,minStrict=false,maxStrict=false)=>{if(!ignored.has('minPrice')&&!ignored.has('price')){intent.minPrice=min;intent.minPriceExclusive=minStrict;}if(!ignored.has('maxPrice')&&!ignored.has('price')){intent.maxPrice=max;intent.maxPriceExclusive=maxStrict;}};
 const range=new RegExp(`(?:^|\\s)(?:من|from|بين)\\s+(${amount})\\s+(?:الي|الى|to|و)\\s+(${amount})(?=\\s|$)`);
 const hasRange=extract(range,m=>{const sharedScale=/مليون|million/.test(m[2])?1e6:/الف|الاف|thousand|\bk\b/.test(m[2])?1000:1;setPrice(parseMoney(m[1],sharedScale),parseMoney(m[2]));});
 if(!hasRange){
  const upper=new RegExp(`(?:^|\\s)(?:باقل من|اقل من|تحت|دون|لا يتجاوز|ما يتجاوز|لحد|حتى|حتي|بحدود|ميزانيتي|ميزانيه|عندي|عندي بحدود|بسعر|سعرها|سعره|budget|under|below|up to|at most)\\s+(${explicitAmount})(?=\\s|$)`);
  extract(upper,m=>{const price=parseMoney(m[1]);if(price!==null)setPrice(null,price,false,/(?:اقل من|تحت|دون|under|below)/.test(m[0]));});
  const lower=new RegExp(`(?:^|\\s)(?:اكثر من|فوق|اعلي من|يبدا من|over|above|at least)\\s+(${explicitAmount})(?=\\s|$)`);extract(lower,m=>{const price=parseMoney(m[1]);if(price!==null)setPrice(price,intent.maxPrice,/(?:اكثر|فوق|اعلي|over|above)/.test(m[0]),intent.maxPriceExclusive);});
  if(intent.maxPrice===null&&intent.minPrice===null)extract(new RegExp(`(?:^|\\s)(${explicitAmount})(?=\\s|$)`),m=>setPrice(null,parseMoney(m[1])));
 }
 if(intent.minPrice!==null||intent.maxPrice!==null)intent.priceLabel=[intent.minPrice!==null?`من ${new Intl.NumberFormat('en-US').format(intent.minPrice/1000)}`:'',intent.maxPrice!==null?`${intent.maxPriceExclusive?'أقل من':'حتى'} ${new Intl.NumberFormat('en-US').format(intent.maxPrice/1000)}`:''].filter(Boolean).join(' · ')+' ألف دينار';
 for(const [canonical,aliases] of GOVERNORATES){let found=false;for(const alias of [...aliases].sort((a,b)=>b.length-a.length)){const normalized=normalizeSearchText(alias);const re=new RegExp(`(?:^|\\s)(?:ب|بال|في\\s+|in\\s+)?${escape(normalized)}(?=\\s|$)`);if(extract(re,()=>{if(!ignored.has('governorate'))intent.governorate=canonical;})){found=true;break;}}if(found)break;}
 const yearPattern=/(?:عندي|ميزانيتي|budget)/.test(working)?/(?:^|\s)(?:موديل\s+|سنه\s+|model\s+|year\s+)((?:19|20)\d{2})(?=\s|$)/:/(?:^|\s)(?:موديل\s+|سنه\s+|model\s+|year\s+)?((?:19|20)\d{2})(?=\s|$)/;
 extract(yearPattern,m=>{const year=+m[1];if(!ignored.has('modelYear')&&year>=1970&&year<=new Date().getFullYear()+1)intent.modelYear=year;});
 extract(/(?:^|\s)(?:غير مستعمل|brand new|unused)(?=\s|$)/,()=>{if(!ignored.has('condition'))intent.condition='new';});
 extract(/(?:^|\s)(?:مستعمله?|مستخدمه?|used|second hand)(?=\s|$)/,()=>{if(!ignored.has('condition')&&!intent.condition)intent.condition='used';});
 extract(/(?:^|\s)(?:جديده?|زيرو|new)(?=\s|$)/,()=>{if(!ignored.has('condition')&&!intent.condition)intent.condition='new';});
 let categoryPriority=-1;const setCategory=(slugs:string[],priority:number)=>{if(ignored.has('category')||priority<categoryPriority)return;const matched=categories.filter(c=>slugs.includes(c.slug));if(matched.length){intent.categoryIds=matched.map(c=>c.id);intent.categoryLabel=matched.map(c=>c.name_ar).join(' / ');categoryPriority=priority;}};
 // Explicitly managed entries override only their exact phrase. Inactive or
 // ambiguous mappings remain literal; do not guess the type of local names.
 const blockedAliases=new Set<string>();
 // A verified specific phrase wins over an old single-word mapping, e.g.
 // بايسكل شحن must not be consumed first as an ordinary bicycle.
 for(const {entry,alias} of aliasEntries){if(!phrase(alias).test(working))continue;if(entry.kind==='vehicle'){intent.excludePartsByDefault=true;working=working.replace(phrase(alias),' ');}else if(entry.kind==='brand'){if(!ignored.has('brand'))intent.brand=entry.key;working=working.replace(phrase(alias),' ');}else if(entry.kind==='literal'){intent.keywords.push(normalizeSearchText(entry.key));working=working.replace(phrase(alias),' ');}else if(entry.kind==='category'&&alias.includes(' ')){setCategory(entry.slugs||[],entry.priority||5);if(entry.key==='electric-scooter')intent.electricScooterIntent=true;working=working.replace(phrase(alias),' ');}}
 for(const synonym of [...synonyms].sort((a,b)=>b.term.length-a.term.length)){
  const alias=normalizeSearchText(synonym.term);if(!alias||!phrase(alias).test(working))continue;
  if(!synonym.is_active||synonym.target_type==='ambiguous'){blockedAliases.add(alias);let options:any[]=[];try{options=JSON.parse(synonym.disambiguation_options_json||'[]');}catch{}if(options.length)intent.clarifications.push({term:synonym.term,message:`مصطلح «${synonym.term}» يُبحث عنه بالاسم؛ اختر المقصود إذا رغبت:`,options:options.slice(0,10).map(option=>({label:String(option.label||''),applyQuery:option.query||option.brand,categoryId:categories.find(category=>category.slug===option.categorySlug)?.id,brand:option.brand})).filter(option=>option.label)});continue;}
  if(synonym.target_type==='brand'&&!ignored.has('brand')){intent.brand=entries.find(entry=>entry.kind==='brand'&&entry.aliases.includes(normalizeSearchText(synonym.canonical_value)))?.key||synonym.canonical_value;working=working.replace(phrase(alias),' ');}
  if(synonym.target_type==='category'&&synonym.category_id){const cat=categories.find(c=>c.id===Number(synonym.category_id));if(cat)setCategory([cat.slug],9);working=working.replace(phrase(alias),' ');}
  if(synonym.target_type==='keyword'&&synonym.canonical_value){intent.keywords.push(normalizeSearchText(synonym.canonical_value));working=working.replace(phrase(alias),' ');}
 }
 for(const {entry,alias} of aliasEntries){if(blockedAliases.has(alias)||!phrase(alias).test(working))continue;
  if(entry.kind==='vehicle'){intent.excludePartsByDefault=true;}
  else if(entry.kind==='brand'){if(!ignored.has('brand'))intent.brand=entry.key;}
  else {if(entry.slugs)setCategory(entry.slugs,entry.priority||5);if(entry.kind==='term'||entry.kind==='literal')intent.keywords.push(normalizeSearchText(entry.key));}
  if(entry.key==='electric-scooter')intent.electricScooterIntent=true;
  working=working.replace(phrase(alias),' ');
 }
 intent.keywords=[...new Set([...intent.keywords,...working.split(/\s+/).filter(word=>word&&!fillers.has(word))])];
 if(intent.categoryIds.length)intent.excludePartsByDefault=false;
 if(intent.engineCc&&!intent.categoryIds.length)intent.excludePartsByDefault=true;
 if(intent.excludePartsByDefault&&!intent.categoryIds.length&&!intent.engineCc&&!intent.keywords.length)intent.clarifications.push({term:'دراجة',message:'حدّد النوع إذا تريد نتائج أدق:',options:categories.filter(category=>!category.is_parts_or_accessories&&category.slug!=='maintenance').map(category=>({label:category.name_ar,categoryId:category.id}))});
 // A bare number is kept as a literal specification, not silently a price/cc.
 return intent;
}
export function editDistance(a:string,b:string):number{if(Math.abs(a.length-b.length)>2)return 99;let previous=Array.from({length:b.length+1},(_,i)=>i),before=previous;for(let i=1;i<=a.length;i++){const current=[i];for(let j=1;j<=b.length;j++){current[j]=Math.min(current[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])current[j]=Math.min(current[j],before[j-2]+1);}before=previous;previous=current;}return previous[b.length];}
type Indexed={title:string;description:string;all:string;words:string[]};
const indexCache=new Map<string,Indexed>();
function indexRow(row:any):Indexed{
 const fields=[row.title,row.brand,row.category_name,row.governorate,row.area,row.description,row.keywords,row.service_details?.service_type,row.service_details?.workshop_address,row.service_details?.working_hours,row.model_year,row.engine_cc,row.motor_watts,row.price_iqd,row.price_iqd/1000];const key=JSON.stringify(fields);const saved=indexCache.get(key);if(saved)return saved;
 const title=normalizeSearchText(`${row.title||''} ${row.brand||''}`),description=normalizeSearchText(row.description||'');const all=normalizeSearchText(fields.filter(v=>v!==null&&v!==undefined).join(' '));const indexed={title,description,all,words:[...new Set(all.split(' ').filter(word=>word.length>=4&&!/\d/.test(word)))]};indexCache.set(key,indexed);if(indexCache.size>1500)indexCache.delete(indexCache.keys().next().value!);return indexed;
}
type TermRule={token:string;literal:boolean;aliases:string[];fuzzy:Map<string,boolean>};
function matchTerm(rule:TermRule,index:Indexed){
 const {token,literal}=rule;
 if(/^\d+(?:\.\d+)?$/.test(token))return{score:index.all.split(' ').includes(token)?25:0,fuzzy:false};
 const contains=(text:string,value:string)=>literal?phrase(value).test(text):text.includes(value);
 if(contains(index.title,token))return {score:60,fuzzy:false};if(contains(index.all,token))return {score:25,fuzzy:false};
 for(const alias of rule.aliases)if(contains(index.all,alias))return {score:index.title.includes(alias)?45:22,fuzzy:false};
 if(!literal&&token.length>=4&&!/\d/.test(token)){const distance=token.length>=7?2:1;if(index.words.some(word=>{let matched=rule.fuzzy.get(word);if(matched===undefined){matched=editDistance(token,word)<=distance;rule.fuzzy.set(word,matched);}return matched;}))return {score:8,fuzzy:true};}
 return {score:0,fuzzy:false};
}
export function searchLocalListings(input:SearchInput,rows:any[],categories:SearchCategory[],synonyms:SearchSynonym[]=[]){
 if(isReservedSearchText(input.q||''))return searchLocalListings({...input,q:''},[],[],[]);
 synonyms=synonyms.filter(s=>!isReservedSearchText(s.term||'')&&!isReservedSearchText(s.canonical_value||''));
 const query=String(input.q||'').trim();const intent=parseLocalQuery(query,categories,synonyms,input.ignoredChips);const chips:SmartSearchChip[]=[],conflicts:SmartSearchConflict[]=[];
 const terms:TermRule[]=intent.keywords.map(token=>({token,literal:protectedNames.has(token),aliases:[...(entryByAlias.get(token)?.aliases||[]),...synonyms.filter(s=>s.is_active&&s.target_type==='keyword'&&normalizeSearchText(s.canonical_value)===token).map(s=>normalizeSearchText(s.term))],fuzzy:new Map()}));
 const pageGov=input.governorate&&input.governorate!=='جميع المحافظات'?input.governorate:null;const gov=intent.governorate||pageGov,cat=input.categoryId?Number(input.categoryId):null;const condition=intent.condition||input.conditionFilter;const brand=intent.brand||input.brandFilter;
 const min=intent.minPrice??(input.minPrice?Number(input.minPrice):null),max=intent.maxPrice??(input.maxPrice?Number(input.maxPrice):null);
 if(pageGov&&intent.governorate&&pageGov!==intent.governorate)conflicts.push({type:'governorate',message:`البحث يطلب ${intent.governorate} وفلتر القسم ${pageGov}`,pageValue:pageGov,queryValue:intent.governorate});
 if(cat&&intent.categoryIds.length&&!intent.categoryIds.includes(cat))conflicts.push({type:'category',message:'نوع الدراجة في البحث يختلف عن القسم المفتوح',pageValue:categories.find(c=>c.id===cat)?.name_ar||String(cat),queryValue:intent.categoryLabel||'',suggestedCategoryId:intent.categoryIds[0]});
 const chip=(key:string,label:string,kind:SmartSearchChip['kind'])=>chips.push({key,label,kind,source:'query'});
 if(intent.governorate)chip('governorate',`المحافظة: ${intent.governorate}`,'governorate');if(intent.categoryLabel)chip('category',intent.categoryLabel,'category');if(intent.brand)chip('brand',intent.brand,'brand');if(intent.condition)chip('condition',intent.condition==='new'?'جديدة':'مستعملة','condition');if(intent.engineCc)chip('engineCc',`${intent.engineCc} سي سي`,'engine_cc');if(intent.motorWatts)chip('motorWatts',`${intent.motorWatts} واط`,'motor_watts');if(intent.modelYear)chip('modelYear',`موديل ${intent.modelYear}`,'model_year');if(intent.minPrice!==null)chip('minPrice',`${intent.minPriceExclusive?'أكثر من':'من'} ${new Intl.NumberFormat('en-US').format(intent.minPrice/1000)} ألف دينار`,'price');if(intent.maxPrice!==null)chip('maxPrice',`${intent.maxPriceExclusive?'أقل من':'حتى'} ${new Intl.NumberFormat('en-US').format(intent.maxPrice/1000)} ألف دينار`,'price');
 const publicRows=rows.filter(row=>(query?row.status==='approved':['approved','sold'].includes(row.status))&&(!input.hideDemo||!row.is_demo));
 const evaluate=(row:any)=>{
  const differences:string[]=[];const index=indexRow(row);
  if(gov&&row.governorate!==gov)differences.push(`المحافظة ${row.governorate} بدلاً من ${gov}`);
  if(cat&&Number(row.category_id)!==cat||intent.categoryIds.length&&!intent.categoryIds.includes(Number(row.category_id)))return null;
  if(intent.excludePartsByDefault&&(row.is_parts_or_accessories||row.category_slug==='maintenance'))return null;
  if(intent.electricScooterIntent&&!((row.motor_watts>0||/(?:كهرباي|كهرباء|شحن|electric)/.test(index.all))&&(row.category_slug==='scooters'||/(?:سكوتر|scooter)/.test(index.all))))return null;
  if(brand){const aliases=entries.find(e=>e.kind==='brand'&&e.key.toLowerCase()===brand.toLowerCase())?.aliases||[normalizeSearchText(brand)];if(!aliases.some(alias=>index.all.includes(alias)))return null;}
  if(condition&&row.condition!==condition)differences.push(`الحالة ${row.condition==='new'?'جديدة':'مستعملة'} بدلاً من ${condition==='new'?'جديدة':'مستعملة'}`);
  if(intent.engineCc&&Number(row.engine_cc)!==intent.engineCc&&!new RegExp(`(?:^|\\s)${intent.engineCc}\\s*(?:cc|سي سي|سيسي)(?=\\s|$)`).test(index.all))differences.push(`سعة المحرك لا تطابق ${intent.engineCc} سي سي`);
  if(intent.motorWatts&&Number(row.motor_watts)!==intent.motorWatts)differences.push(`قدرة المحرك لا تطابق ${intent.motorWatts} واط`);
  if(intent.modelYear&&Number(row.model_year)!==intent.modelYear)differences.push(`الموديل لا يطابق ${intent.modelYear}`);
  if(min!==null&&(row.price_iqd<min||intent.minPriceExclusive&&row.price_iqd===min)||max!==null&&(row.price_iqd>max||intent.maxPriceExclusive&&row.price_iqd===max))differences.push(`السعر ${new Intl.NumberFormat('en-US').format(row.price_iqd/1000)} ألف دينار خارج الميزانية`);
  let score=100,fuzzy=false,matchedTerms=0;for(const rule of terms){const match=matchTerm(rule,index);if(!match.score){if(rule.literal)return null;differences.push(`الوصف لا يذكر «${rule.token}»`);}else matchedTerms++;score+=match.score;fuzzy||=match.fuzzy;}
  if(intent.keywords.length&&!matchedTerms)return null;
  if(fuzzy)differences.push('تهجئة قريبة وليست مطابقة حرفياً');return {row,score,differences,fuzzy};
 };
 const evaluated=publicRows.map(evaluate).filter((value):value is NonNullable<typeof value>=>!!value);
 const ordered=evaluated.filter(value=>!value.differences.length).sort((a,b)=>input.sort==='price_asc'?a.row.price_iqd-b.row.price_iqd:input.sort==='price_desc'?b.row.price_iqd-a.row.price_iqd:(query?b.score-a.score:0)||String(b.row.published_at||b.row.created_at).localeCompare(String(a.row.published_at||a.row.created_at))||Number(b.row.id)-Number(a.row.id));
 const items=ordered.map(value=>({...value.row,matchTier:'exact' as const}));
 const nearResults=items.length?[]:evaluated.filter(value=>value.differences.length<=2).sort((a,b)=>a.differences.length-b.differences.length||b.score-a.score).slice(0,6).map(value=>({...value.row,matchTier:value.fuzzy?'fuzzy':'synonym',differenceNote:value.differences.join(' · ')}));
 return {items,nearResults,chips,conflicts,clarifications:intent.clarifications,parsedIntent:intent};
}
