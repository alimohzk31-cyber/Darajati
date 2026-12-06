export type NotificationKind='listing'|'maintenance'|'parts'|'news'|'community'|'trips'|'update';
export interface PublicNotification {id:string;kind:NotificationKind;title:string;createdAt:string;url:string;}
// Notifications may only open public, same-application destinations.
export function safeNotificationPath(value:unknown):string|null{
 if(typeof value!=='string'||value.length>400)return null;
 if(/^\/\?listing=[1-9]\d{0,14}$/.test(value))return value;
 if(/^\/\?section=(news|community|trips)&entry=[a-zA-Z0-9-]{1,100}$/.test(value))return value;
 if(value==='/')return value;
 return null;
}
