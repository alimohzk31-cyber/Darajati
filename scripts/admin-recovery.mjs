// Creates local operator material only. No password is printed or sent anywhere.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import readline from 'node:readline';
const argv=process.argv.slice(2),folder=path.resolve('private-backups/admin-access-'+new Date().toISOString().replace(/[:.]/g,'-'));
let password;
if(argv.includes('--generate'))password=crypto.randomBytes(24).toString('base64url');
else{
 if(!process.stdin.isTTY)throw Error('Use an interactive terminal or --generate');
 async function hidden(label){return new Promise(resolve=>{process.stdout.write(label);readline.emitKeypressEvents(process.stdin);process.stdin.setRawMode(true);let value='';const key=(text,event={})=>{if(event.ctrl&&event.name==='c'){process.stdin.setRawMode(false);process.exit(1);}if(event.name==='return'){process.stdin.off('keypress',key);process.stdin.setRawMode(false);process.stdout.write('\n');resolve(value);}else if(event.name==='backspace')value=value.slice(0,-1);else if(text&&!event.ctrl&&!event.meta)value+=text;};process.stdin.on('keypress',key);process.stdin.resume();});}
 password=await hidden('New administrator passphrase (hidden): ');const confirm=await hidden('Repeat passphrase (hidden): ');process.stdin.pause();if(password!==confirm)throw Error('Passphrases do not match');
}
if(password.length<16||password.length>128||password.includes('alimohr'))throw Error('Use a distinct passphrase of 16–128 characters');
const salt=crypto.randomBytes(16).toString('hex'),passwordHash=salt+':'+crypto.scryptSync(password,salt,64).toString('hex');fs.mkdirSync(folder,{recursive:true});
fs.writeFileSync(path.join(folder,'ADMIN-ACCESS.txt'),'Darajati administrator passphrase (private; do not upload):\n'+password+'\n',{mode:0o600});fs.writeFileSync(path.join(folder,'server-recovery.json'),JSON.stringify({version:1,resetId:crypto.randomUUID(),passwordHash}),{mode:0o600});
console.log('Private operator files created in: '+folder);console.log('Set Railway ADMIN_RECOVERY to the contents of server-recovery.json, deploy once, then remove that variable. Never upload either file.');
