// Administrative UI tests use an explicit authenticated route.
// Public search is never an administration credential or navigation cue.
export async function enterSessionGate(page){await page.goto(new URL('/admin',page.url()).href);}
export async function openSearchEntry(page){const field=page.getByRole('searchbox').first();await field.waitFor();return field;}
