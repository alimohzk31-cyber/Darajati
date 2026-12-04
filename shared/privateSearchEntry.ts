// Navigation cue only; server-side authentication is always required.
export const entryCode='alimohr$$';
export function normalizeEntryText(value:string){return value.normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640]/g,'').trim().replace(/\s+/g,' ');}
export function isReservedSearchText(value:string){const text=normalizeEntryText(value);return text.includes(entryCode);}
