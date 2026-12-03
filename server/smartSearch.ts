import {db} from './db.ts';
import {listingPriceIQD} from '../shared/listingPrice.ts';
import {createHash} from 'node:crypto';
import {isReservedSearchText} from '../shared/privateSearchEntry';
import {normalizeSearchText,parseLocalQuery,searchLocalListings,editDistance} from '../shared/smartSearch.ts';
import type {SearchCategory,SearchSynonym,ParsedIntent,SearchInput} from '../shared/smartSearch.ts';
export {editDistance};
export const normalizeArabicText=normalizeSearchText;
export const toAsciiDigits=(value:string)=>normalizeSearchText(value);
export type SearchSynonymRow=SearchSynonym;
export type ParsedSearchIntent=ParsedIntent;
export type ListingSearchInput=SearchInput;
let metadata:Promise<{categories:SearchCategory[];synonyms:SearchSynonym[]}>|undefined;
let metadataAt=0;
export function invalidateSearchMetadata(){metadata=undefined;metadataAt=0;}
export function loadActiveCategoriesAndSynonyms(){
 if(metadata&&Date.now()-metadataAt<30000)return metadata;
 metadataAt=Date.now();metadata=Promise.all([
  db.prepare('SELECT * FROM categories ORDER BY sort_order ASC,id ASC').all(),
  db.prepare('SELECT s.*,c.name_ar AS category_name,c.slug AS category_slug FROM search_synonyms s LEFT JOIN categories c ON c.id=s.category_id ORDER BY length(s.term) DESC,s.id').all(),
 ]).then(([categories,synonyms])=>({categories,synonyms:synonyms.filter(s=>!isReservedSearchText(s.term||'')&&!isReservedSearchText(s.canonical_value||''))})).catch(error=>{invalidateSearchMetadata();throw error;});return metadata;
}
export async function parseSmartQuery(raw:string,ignored:string[]=[],data?:Awaited<ReturnType<typeof loadActiveCategoriesAndSynonyms>>){const resolved=data||await loadActiveCategoriesAndSynonyms();return parseLocalQuery(raw,resolved.categories,resolved.synonyms,ignored);}
async function publicRows(searching:boolean){
 // Always recheck live moderation in the database; never cache result rows or authorization.
 const rows=await db.prepare(`SELECT l.*,c.name_ar AS category_name,c.slug AS category_slug,c.is_parts_or_accessories FROM listings l JOIN categories c ON c.id=l.category_id WHERE ${searching?"l.status='approved'":"l.status IN ('approved','sold')"} ORDER BY l.created_at DESC,l.id DESC`).all();
 return rows.map(row=>({...row,price_iqd:listingPriceIQD(row),price_unit:'iqd'}));
}
export async function runSmartSearch(input:SearchInput&{dictionaryVersion?:string},formatRow:(row:any)=>any){
 if(isReservedSearchText(input.q||''))return searchLocalListings({...input,q:''},[],[],[]);
 const [data,rows]=await Promise.all([loadActiveCategoriesAndSynonyms(),publicRows(Boolean(input.q?.trim()))]);const result=searchLocalListings(input,rows,data.categories,data.synonyms);
 const publicSynonyms=data.synonyms.filter(synonym=>synonym.is_active&&synonym.target_type!=='ambiguous').slice(0,500).map(synonym=>({term:synonym.term,target_type:synonym.target_type,canonical_value:synonym.canonical_value,category_id:synonym.category_id,is_active:true}));
 const publicDictionaryVersion=createHash('sha256').update(JSON.stringify(publicSynonyms)).digest('hex');
 return {...result,publicDictionaryVersion,...(input.dictionaryVersion===publicDictionaryVersion?{}:{publicSynonyms}),items:result.items.map(formatRow),nearResults:result.nearResults.map(row=>({...formatRow(row),differenceNote:row.differenceNote}))};
}
export async function getSmartSuggestions(q:string){
 if(!q.trim()||isReservedSearchText(q))return{categories:[],brands:[],listings:[],clarifications:[]};
 const [data,rows]=await Promise.all([loadActiveCategoriesAndSynonyms(),publicRows(true)]);const result=searchLocalListings({q},rows,data.categories,data.synonyms);const normalized=normalizeSearchText(q);
 return {categories:data.categories.filter(category=>result.parsedIntent.categoryIds.includes(category.id)||normalizeSearchText(category.name_ar).includes(normalized)).slice(0,4),brands:[...new Set([result.parsedIntent.brand,...result.items.map(row=>row.brand)].filter(Boolean))].slice(0,4),listings:result.items.slice(0,6).map(row=>{let images=[];try{images=JSON.parse(row.images_json||'[]');}catch{}return{id:row.id,title:row.title,brand:row.brand,category_name:row.category_name,governorate:row.governorate,price_iqd:row.price_iqd,engine_cc:row.engine_cc,image_url:images.find((image:any)=>image.isCover)?.url||images[0]?.url||null};}),clarifications:result.clarifications};
}
