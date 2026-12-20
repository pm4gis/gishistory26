import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const recordPath='src/content/records/marlborough-subdivision-trends-model.json';
const record=JSON.parse(await fs.readFile(recordPath,'utf8'));
const base='public/assets/historical/documents';
await fs.mkdir(base,{recursive:true});
await fs.mkdir('docs/verification',{recursive:true});
const files=[
 {label:'Marlborough Variation 38 section 32 report',from:'https://www.marlborough.govt.nz/repository/libraries/id:2ifzri1o01cxbymxkvwz/hierarchy/documents/your-council/environmental-policy-and-plans/warmp-variation-38-list/B%20Section_32_Report.pdf',target:'marlborough-subdivision-variation38-section32.pdf',cover:'marlborough-subdivision-variation38-section32-cover.jpg'},
 {label:'Marlborough State of the Environment 2008 Land section',from:'https://www.marlborough.govt.nz/repository/libraries/id:2ifzri1o01cxbymxkvwz/hierarchy/documents/environment/state-of-the-environment-reporting-2008-section-3-list/SOE_2008_Sec3_Land.pdf',target:'marlborough-soe-2008-land.pdf',cover:'marlborough-soe-2008-land-cover.jpg'}
];
const results=[];
for(const f of files){
 const path=base+'/'+f.target, jpg=base+'/'+f.cover;
 try {
  let bytes;
  try {
    const sourceUrl=f.from.replace('/id:','/id%3A');
    const response=await fetch(sourceUrl,{headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.marlborough.govt.nz/','Accept':'application/pdf,*/*'},signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    bytes=Buffer.from(await response.arrayBuffer());
  }catch(error){
    const transfer=spawnSync('curl',['--fail','--location','--retry','2','--retry-delay','2','--max-time','45','--silent','--show-error','-A','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36','-e','https://www.marlborough.govt.nz/',f.from.replace('/id:','/id%3A')],{timeout:70000,maxBuffer:25*1024*1024});
    if(transfer.status!==0)throw Error('Unable to retrieve original: '+transfer.stderr.toString().slice(0,220));
    bytes=transfer.stdout;
  }
  if(bytes.length<2000 || bytes.length>=24*1024*1024 || bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Original is not a valid-size PDF');
  await fs.writeFile(path,bytes);
  const info=spawnSync('pdfinfo',[path],{encoding:'utf8',timeout:30000});
  if(info.status!==0)throw Error('Original PDF structure unreadable');
  const pages=Number((info.stdout.match(/^Pages:\s*(\d+)/m)||[])[1]);
  if(!pages)throw Error('PDF page count missing');
  const cover=spawnSync('pdftoppm',['-f','1','-l','1','-singlefile','-scale-to','960','-jpeg','-jpegopt','quality=82',path,base+'/'+f.cover.replace(/\.jpg$/,'')],{encoding:'utf8',timeout:45000});
  if(cover.status!==0)throw Error('Unable to render original PDF cover');
  const local='/assets/historical/documents/'+f.target;
  const fix=(sources)=>{for(const s of sources||[]){if(!s.url)continue;const baseUrl=s.url.split('#')[0];if(baseUrl===f.from)s.url=local+(s.url.includes('#')?s.url.slice(s.url.indexOf('#')):'');}};
  fix(record.sources);for(const p of record.paragraphSources||[])fix(p);
  record.contextLinks=record.contextLinks||[];
  if(!record.contextLinks.some(s=>s.url===f.from))record.contextLinks.push({label:f.label+' (publisher original and provenance)',url:f.from});
  record.photoGallery.items.push({assetPath:'/assets/historical/documents/'+f.cover,alt:'First page of '+f.label,caption:'Locally archived original PDF cover; open the full document through the Sources section.',width:960,height:960});
  results.push({title:f.label,status:'archived',local,pages,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),source:f.from});
 } catch(error){
  await fs.rm(path,{force:true});await fs.rm(jpg,{force:true});
  results.push({title:f.label,status:'unavailable',source:f.from,error:String(error)});
 }
}
await fs.writeFile(recordPath,JSON.stringify(record,null,2)+'\n');
await fs.writeFile('docs/verification/marlborough-subdivision-originals-20261221.json',JSON.stringify({results,contributedImage:'/assets/historical/documents/marlborough-subdivision-trends-mdc-excerpt-2008.jpg'},null,2)+'\n');
console.log(JSON.stringify(results,null,2));
