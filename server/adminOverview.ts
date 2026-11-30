import {db} from './postgres.ts';
export async function adminOverview(days:7|30){
 const since=new Date(Date.now()-(days-1)*86400000).toISOString().slice(0,10)+' 00:00:00';
 // One database round trip. The range predicate can use a plain created_at index.
 const row=await db.prepare(`SELECT
 (SELECT count(*) FROM site_visits) AS "totalVisits",
 (SELECT count(*) FROM listings WHERE status IN ('approved','sold')) AS "publishedListings",
 (SELECT count(*) FROM listings WHERE status='pending') AS "pendingListings",
 (SELECT count(*) FROM listings WHERE status='rejected') AS "rejectedListings",
 (SELECT count(*) FROM categories) AS "totalCategories",
 (SELECT count(*) FROM reports WHERE status='open') AS "openReports",
 (SELECT count(*) FROM admin_notifications WHERE is_read=0) AS "unreadNotifications",
 (SELECT coalesce(json_agg(a),'[]'::json) FROM (SELECT date(created_at) AS day,count(*) AS cnt FROM listings WHERE created_at>=? GROUP BY date(created_at) ORDER BY day) a) AS activity,
 (SELECT coalesce(json_agg(d),'[]'::json) FROM (SELECT c.id,c.name_ar,count(l.id) AS count FROM categories c LEFT JOIN listings l ON l.category_id=c.id AND l.status!='rejected' GROUP BY c.id ORDER BY c.sort_order,c.id) d) AS "categoryDistribution"`).get(since);
 const map=new Map<string,number>(row.activity.map((r:any)=>[String(r.day).slice(0,10),Number(r.cnt)]));
 const weekdays=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
 const today=new Date();const activitySeries=Array.from({length:days},(_,index)=>{
  const d=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-(days-1-index)));const date=d.toISOString().slice(0,10);
  return{date,label:days===7?weekdays[d.getUTCDay()]:`${d.getUTCDate()}/${d.getUTCMonth()+1}`,count:map.get(date)||0};
 });
 const {activity,...summary}=row;return{...summary,activitySeries};
}
