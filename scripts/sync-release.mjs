import fs from 'node:fs';
const {version}=JSON.parse(fs.readFileSync('package.json','utf8'));
const target='src/release.generated.json';
let previous;try{previous=JSON.parse(fs.readFileSync(target,'utf8'));}catch{}
if(previous?.version!==version)fs.writeFileSync(target,JSON.stringify({version,releasedAt:new Date().toISOString()},null,2)+'\n');
