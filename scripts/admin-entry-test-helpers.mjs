import {entryCode} from '../shared/privateSearchEntry.ts';
export async function enterSessionGate(page){await page.getByRole('searchbox').first().fill(entryCode);}
export async function openSearchEntry(page){await enterSessionGate(page);const field=page.locator('input[type=password]');await field.waitFor();return field;}
