import {entryCode,entryName} from '../shared/privateSearchEntry.ts';
export async function openSearchEntry(page){await page.getByRole('searchbox').first().fill(entryCode);const field=page.getByRole('textbox',{name:'إدخال إضافي',exact:true});await field.waitFor();return field;}
export async function enterSessionGate(page){const field=await openSearchEntry(page);await field.fill(entryName);}
