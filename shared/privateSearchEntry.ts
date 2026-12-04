// Navigation cue only; server-side authentication is always required.
export const entryCode='alimohr$$';
// Pasted RTL text can contain invisible direction/isolation marks. Keep both dollar signs.
export function normalizeEntryText(value:string){return value.normalize('NFKC').replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').replace(/[\u064b-\u065f\u0670\u0640]/g,'').trim().replace(/\s+/g,' ');}
export function isAdminEntryText(value:string){return normalizeEntryText(value)===entryCode;}
export function isReservedSearchText(value:string){const text=normalizeEntryText(value);return text.includes(entryCode);}
