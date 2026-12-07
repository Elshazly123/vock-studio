import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const formats = {jpeg: 'jpg', png: 'png', webp: 'webp'};
function hasHeader(mime,b) {
  if(mime==='jpeg') return b.length>=4 && b[0]===255 && b[1]===216 && b[2]===255 && b.at(-2)===255 && b.at(-1)===217;
  if(mime==='png') return b.length>=20 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  return mime==='webp' && b.length>=12 && b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP';
}
// Input contains only Set.images or SiteSettings.heroImages exported privately from an isolated copy.
export function planImages(rows, maxBytes) {
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>100*1024*1024||!Array.isArray(rows)||rows.length>1000) throw Error('Invalid bounded inventory');
  const assets=new Map(), fields=[], seen=new Set(); let total=0;
  for(const row of rows){
    if(!row||typeof row.id!=='string'||!row.id||row.id.length>200||typeof row.original!=='string'||row.original.length>maxBytes*2+1000||!['Set.images','SiteSettings.heroImages'].includes(row.field)||(row.field==='SiteSettings.heroImages'&&row.id!=='main'))throw Error('Unexpected field');
    const key=JSON.stringify([row.field,row.id]);if(seen.has(key))throw Error('Duplicate field');seen.add(key);
    const arr=JSON.parse(row.original);if(!Array.isArray(arr)||arr.length>1000||arr.some(x=>typeof x!=='string'))throw Error('Invalid image array');
    const entries=arr.map(value=>{
      if(!/^data:/i.test(value))return {original:value};
      const m=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
      if(!m)throw Error('Unsupported inline image');
      const b=Buffer.from(m[2],'base64');if(!b.length||b.length>10*1024*1024||b.toString('base64')!==m[2]||!hasHeader(m[1],b))throw Error('Invalid inline image bytes');
      const hash=sha(b), pathname=`catalog-images/${hash}.${formats[m[1]]}`;
      if(!assets.has(pathname)){total+=b.length;if(total>maxBytes)throw Error('Byte budget exceeded');assets.set(pathname,{pathname,mime:`image/${m[1]}`,bytes:b.length,sha256:hash,data:b});}
      return {pathname};
    });
    fields.push({field:row.field,id:row.id,originalSha256:sha(row.original),original:row.original,entries});
  }
  return {fields,assets:[...assets.values()],totalBytes:total};
}
export function verifyBytes(asset, bytes, contentType){
  if(contentType?.split(';')[0].trim().toLowerCase()!==asset.mime||bytes.length!==asset.bytes||sha(bytes)!==asset.sha256)throw Error('Remote image mismatch');
}
export function replacements(plan, verified, origin){
  const u=new URL(origin);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Invalid asset origin');
  if(plan.assets.some(a=>!verified.has(a.pathname)))throw Error('Incomplete verification');
  return plan.fields.map(f=>({field:f.field,id:f.id,expectedSha256:f.originalSha256,original:f.original,replacement:JSON.stringify(f.entries.map(e=>'original' in e?e.original:new URL(e.pathname,u).href))}));
}
// Operator-only dry-run: no network or database access. Creates a new private directory.
async function main(){
  const [mode,input,dir,max]=process.argv.slice(2);if(mode!=='--plan'||!input||!dir||!max||process.env.VERCEL==='1'||process.env.CI==='true')throw Error('Usage: node scripts/catalog-image-migration.mjs --plan private-input.json new-private-dir MAX_BYTES');
  const budget=Number(max);if(!Number.isSafeInteger(budget)||budget<1||budget>100*1024*1024)throw Error('Invalid budget');
  const raw=await readFile(input);if(raw.length>budget*4+1024*1024)throw Error('Input too large');
  const plan=planImages(JSON.parse(raw.toString('utf8')),budget);
  await mkdir(dir,{mode:0o700});await mkdir(join(dir,'catalog-images'),{mode:0o700});
  for(const asset of plan.assets)await writeFile(join(dir,asset.pathname),asset.data,{flag:'wx',mode:0o600});
  await writeFile(join(dir,'private-plan.json'),JSON.stringify({...plan,assets:plan.assets.map(({data,...a})=>a)},null,2),{flag:'wx',mode:0o600});
  console.log(JSON.stringify({fields:plan.fields.length,uniqueImages:plan.assets.length,totalBytes:plan.totalBytes}));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(()=>{console.error('Image planning stopped; no database or storage was changed. Inspect private inputs.');process.exitCode=1;});
