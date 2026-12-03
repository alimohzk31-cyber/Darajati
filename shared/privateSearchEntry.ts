// Navigation cues only. Neither value authenticates a user or grants a role.
export const entryCode='199$444';
export const entryName='علي الخزعلي';
export function normalizeEntryText(value:string){return value.normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').trim().replace(/\s+/g,' ');}
export function isReservedSearchText(value:string){const text=normalizeEntryText(value);return text.includes(entryCode)||text.includes(entryName);}
