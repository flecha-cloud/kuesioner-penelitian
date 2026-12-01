import { deflateSync } from 'node:zlib';
import { Buffer } from 'node:buffer';

const LIKERT = ['STS', 'TS', 'N', 'S', 'SS'];
const LIKERT_LABELS = ['Sangat Tidak Setuju', 'Tidak Setuju', 'Netral', 'Setuju', 'Sangat Setuju'];
const COLORS = ['#D96B5F', '#E99A56', '#AAB7C4', '#4E9ACB', '#21A875'];
const QUESTIONS = [
  'Gaji yang saya terima membantu memenuhi kebutuhan sehari-hari.',
  'Waktu istirahat yang diberikan instansi cukup untuk saya beristirahat selama bekerja.',
  'Saya merasa aman saat bekerja di BPS Provinsi Banten.',
  'Instansi memberikan kepastian mengenai hak dan kewajiban saya sebagai pegawai.',
  'Saya memiliki hubungan yang baik dengan rekan kerja saya.',
  'Saya merasa diterima oleh rekan kerja dalam lingkungan pekerjaan.',
  'Saya merasa kontribusi saya dihargai dalam lingkungan kerja.',
  'Saya mendapatkan penghargaan dari instansi ketika memiliki prestasi kerja.',
  'Saya mendapat kesempatan untuk menggunakan pengetahuan saya dalam menyelesaikan pekerjaan.',
  'Saya dapat menunjukkan kemampuan terbaik saya dalam menyelesaikan target pekerjaan yang diberikan instansi.',
  'Saya datang ke tempat kerja tepat waktu.',
  'Apabila tidak dapat hadir bekerja, saya mengajukan izin sesuai ketentuan yang berlaku.',
  'Saya mengikuti peraturan kerja yang berlaku di BPS Provinsi Banten.',
  'Saya mematuhi ketentuan jam kerja dan tata tertib yang berlaku di instansi.',
  'Saya mengerjakan tugas sesuai dengan petunjuk yang diberikan oleh atasan.',
  'Saya melaksanakan pekerjaan sesuai dengan Standar Operasional Prosedur (SOP) yang berlaku di instansi.',
  'Saya menyelesaikan tugas yang diberikan kepada saya.',
  'Saya tetap menyelesaikan tugas meskipun tidak diingatkan oleh atasan.',
  'Saya bersikap sopan kepada atasan dan rekan kerja.',
  'Saya menerima saran dan kritik dari atasan maupun rekan kerja untuk memperbaiki pekerjaan saya.',
  'Saya menyelesaikan pekerjaan dengan teliti sehingga hasilnya sesuai harapan.',
  'Saya memeriksa kembali hasil pekerjaan sebelum menyerahkannya.',
  'Saya mampu mencapai target jumlah pekerjaan yang ditetapkan instansi.',
  'Saya mampu menangani beban pekerjaan yang diberikan oleh instansi.',
  'Saya menyelesaikan tugas dan tanggung jawab saya sesuai dengan batas waktu yang telah ditentukan.',
  'Saya segera mengerjakan tugas yang diberikan tanpa menunda-nundanya.',
  'Saya dapat menyelesaikan pekerjaan dengan baik menggunakan waktu kerja yang tersedia.',
  'Saya dapat menyelesaikan pekerjaan secara optimal dengan memanfaatkan fasilitas kerja yang tersedia.',
  'Saya dapat menyelesaikan pekerjaan tanpa bergantung pada bantuan orang lain.',
  'Saya dapat mencari solusi atas kendala yang muncul saat bekerja.'
];
const VARIABLES = [
  { name: 'Motivasi Kerja (X1)', short: 'X1', start: 1, end: 10 },
  { name: 'Disiplin Kerja (X2)', short: 'X2', start: 11, end: 20 },
  { name: 'Kinerja Pegawai (Y)', short: 'Y', start: 21, end: 30 }
];
const IDENTITY_OPTIONS = {
  gender: ['Laki-laki', 'Perempuan'],
  age: ['20–30 tahun', '31–40 tahun', '41–50 tahun', '51–60 tahun', 'Di atas 60 tahun'],
  education: ['SMA/SMK', 'Diploma (D1–D3)', 'S1', 'S2', 'S3'],
  tenure: ['Kurang dari 1 tahun', '1–5 tahun', '6–10 tahun', '11–15 tahun', '16–20 tahun', 'Lebih dari 20 tahun']
};
const COOKIE_NAME = '__Host-kuesioner_admin';
const SESSION_SECONDS = 6 * 60 * 60;
const loginAttempts = new Map();

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}
function safeText(value, max = 100) { return typeof value === 'string' && value.length <= max && value.trim() === value; }
function isUuid(value) { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function constantTimeEqual(a, b) {
  const left = new TextEncoder().encode(String(a)); const right = new TextEncoder().encode(String(b));
  let diff = left.length ^ right.length; const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i++) diff |= (left[i] || 0) ^ (right[i] || 0);
  return diff === 0;
}
async function hmacKey(secret) { return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']); }
async function createSession(secret) {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS, nonce: crypto.randomUUID() })).replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const key = await hmacKey(secret); const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
  const sig = btoa(String.fromCharCode(...signature)).replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${payload}.${sig}`;
}
async function validSession(request, secret) {
  if (!secret) return false;
  const cookie = request.headers.get('Cookie') || '';
  const token = cookie.split(';').map(v => v.trim()).find(v => v.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1);
  if (!token || token.length > 1200) return false;
  const [payload, signature] = token.split('.'); if (!payload || !signature) return false;
  try {
    const raw = atob(signature.replace(/-/g, '+').replace(/_/g, '/'));
    const sig = Uint8Array.from(raw, c => c.charCodeAt(0));
    const key = await hmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, sig, new TextEncoder().encode(payload));
    if (!ok) return false;
    const data = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return Number.isInteger(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch { return false; }
}
function sessionCookie(token) { return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_SECONDS}`; }
function clearSessionCookie() { return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`; }
function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
function validateSubmission(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Format data tidak valid.';
  if (!isUuid(body.submission_id)) return 'ID pengiriman tidak valid.';
  for (const [field, allowed] of Object.entries(IDENTITY_OPTIONS)) {
    if (!allowed.includes(body[field])) return `Data ${field === 'gender' ? 'jenis kelamin' : field === 'age' ? 'usia' : field === 'education' ? 'pendidikan terakhir' : 'masa kerja'} tidak valid.`;
  }
  if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) return 'Jawaban kuesioner tidak lengkap.';
  const keys = Object.keys(body.answers);
  if (keys.length !== 30) return 'Seluruh 30 pertanyaan wajib dijawab.';
  for (let n = 1; n <= 30; n++) if (!LIKERT.includes(body.answers[`P${n}`])) return `Jawaban pertanyaan ${n} belum valid.`;
  return null;
}
async function getRows(env) {
  const cols = ['id','submission_id','submitted_at','gender','age','education','tenure', ...Array.from({length:30},(_,i)=>`P${i+1}`)];
  const result = await env.DB.prepare(`SELECT ${cols.join(',')} FROM responses ORDER BY id ASC`).all();
  return result.results || [];
}
function aggregate(rows, start, end) {
  const counts = [0,0,0,0,0]; let total = 0, score = 0;
  for (const row of rows) for (let n=start;n<=end;n++) { const i=LIKERT.indexOf(row[`P${n}`]); if(i>=0){counts[i]++;total++;score+=i+1;} }
  return {counts,total,score,mean:total?score/total:0,positive:counts[3]+counts[4],percentages:counts.map(v=>total?v/total*100:0)};
}
function distribution(values, options) { const counts = options.map(label => values.filter(v => v === label).length); const total=values.length; return {labels:options,counts,total,percentages:counts.map(v=>total?v/total*100:0)}; }
function describeVariable(variable, stats) {
  if (!stats.total) return `Belum terdapat jawaban untuk ${variable.name}.`;
  const positivePct = stats.positive / stats.total * 100;
  const dominantIndex = stats.counts.indexOf(Math.max(...stats.counts));
  return `Dari ${stats.total} jawaban, kategori terbanyak adalah ${LIKERT_LABELS[dominantIndex]} sebanyak ${stats.counts[dominantIndex]} jawaban (${stats.percentages[dominantIndex].toFixed(2)}%). Jawaban Setuju dan Sangat Setuju berjumlah ${stats.positive} (${positivePct.toFixed(2)}%). Rata-rata skor jawaban ${stats.mean.toFixed(2)} dari skala 1–5.`;
}
function conclusionLabel(stats) {
  if (!stats.total) return 'Belum ada data yang dapat disimpulkan.';
  const p = stats.positive / stats.total * 100;
  const dominantIndex = stats.counts.indexOf(Math.max(...stats.counts));
  return `Kategori jawaban terbanyak adalah ${LIKERT_LABELS[dominantIndex]} sebanyak ${stats.counts[dominantIndex]} jawaban (${stats.percentages[dominantIndex].toFixed(2)}%). Jawaban Setuju dan Sangat Setuju secara keseluruhan berjumlah ${stats.positive} jawaban (${p.toFixed(2)}%). Uraian ini bersifat deskriptif dan tidak menyatakan adanya pengaruh antarvariabel.`;
}

// PNG chart renderer (no third-party chart service required).
const FONT = {
'0':['01110','10001','10011','10101','11001','10001','01110'],'1':['00100','01100','00100','00100','00100','00100','01110'],'2':['01110','10001','00001','00010','00100','01000','11111'],'3':['11110','00001','00001','01110','00001','00001','11110'],'4':['00010','00110','01010','10010','11111','00010','00010'],'5':['11111','10000','10000','11110','00001','00001','11110'],'6':['01110','10000','10000','11110','10001','10001','01110'],'7':['11111','00001','00010','00100','01000','01000','01000'],'8':['01110','10001','10001','01110','10001','10001','01110'],'9':['01110','10001','10001','01111','00001','00001','01110'],'%':['11001','11010','00100','01000','10110','00110','00000'],'S':['01111','10000','10000','01110','00001','00001','11110'],'T':['11111','00100','00100','00100','00100','00100','00100'],'N':['10001','11001','10101','10011','10001','10001','10001'],' ':['00000','00000','00000','00000','00000','00000','00000'],'.':['00000','00000','00000','00000','00000','00110','00110']};
function crc32(buf) { let c=0xffffffff; for(const b of buf){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);} return (c^0xffffffff)>>>0; }
function pngChunk(type,data){const name=Bufferless(type);const len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,data.length);const crcInput=new Uint8Array(name.length+data.length);crcInput.set(name);crcInput.set(data,name.length);const crc=new Uint8Array(4);new DataView(crc.buffer).setUint32(0,crc32(crcInput));return concat([len,name,data,crc]);}
function Bufferless(s){return new TextEncoder().encode(s);} function concat(parts){const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let o=0;for(const p of parts){out.set(p,o);o+=p.length;}return out;}
function makeChartPng(stats){const w=760,h=470,pix=new Uint8Array(w*h*4);for(let i=0;i<w*h;i++){pix[i*4]=255;pix[i*4+1]=255;pix[i*4+2]=255;pix[i*4+3]=255;}
 const set=(x,y,c)=>{if(x<0||y<0||x>=w||y>=h)return;const i=(Math.floor(y)*w+Math.floor(x))*4;pix[i]=c[0];pix[i+1]=c[1];pix[i+2]=c[2];pix[i+3]=255;};const rgb=COLORS.map(c=>[parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)]);
 const cx=245,cy=228,r=165;for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){const dx=x-cx,dy=y-cy;if(dx*dx+dy*dy>r*r)continue;let a=(Math.atan2(dy,dx)+Math.PI*2)%(Math.PI*2),sum=0,index=4;for(let i=0;i<5;i++){sum+=stats.percentages[i]/100*Math.PI*2;if(a<=sum){index=i;break;}}if(stats.total===0)index=2;set(x,y,rgb[index]);}
 function text(str,x,y,scale=3,color=[30,59,97]){let xx=x;for(const ch of String(str)){const glyph=FONT[ch]||FONT[' '];for(let gy=0;gy<7;gy++)for(let gx=0;gx<5;gx++)if(glyph[gy][gx]==='1')for(let sy=0;sy<scale;sy++)for(let sx=0;sx<scale;sx++)set(xx+gx*scale+sx,y+gy*scale+sy,color);xx+=6*scale;}}
 let angle=-Math.PI/2;for(let i=0;i<5;i++){const portion=stats.percentages[i]/100;if(portion>0.055){const mid=angle+portion*Math.PI;const x=cx+Math.cos(mid)*r*.59,y=cy+Math.sin(mid)*r*.59;text(`${stats.percentages[i].toFixed(0)}%`,x-24,y-10,2,[255,255,255]);}angle+=portion*Math.PI*2;}
 for(let i=0;i<5;i++){const y=90+i*68;for(let yy=y;yy<y+24;yy++)for(let xx=465;xx<489;xx++)set(xx,yy,rgb[i]);text(`${LIKERT[i]} ${stats.counts[i]}`,505,y+1,3,[24,59,97]);text(`${stats.percentages[i].toFixed(1)}%`,505,y+29,2,[90,110,130]);}
 const raw=new Uint8Array(h*(1+w*4));for(let y=0;y<h;y++){raw[y*(1+w*4)]=0;raw.set(pix.subarray(y*w*4,(y+1)*w*4),y*(1+w*4)+1);}const ihdr=new Uint8Array(13);const dv=new DataView(ihdr.buffer);dv.setUint32(0,w);dv.setUint32(4,h);ihdr[8]=8;ihdr[9]=6;return concat([new Uint8Array([137,80,78,71,13,10,26,10]),pngChunk('IHDR',ihdr),pngChunk('IDAT',deflateSync(raw)),pngChunk('IEND',new Uint8Array())]);}

// Minimal PDF writer: all pages and charts are drawn as vector/text, including wide appendix pages.
function pdfEscape(s){return String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[–—]/g,'-').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[^\x20-\x7E]/g,'?').replace(/([\\()])/g,'\\$1');}
function pdfDocument(pages){const objects=[];const add=o=>(objects.push(o),objects.length);const catalogId=add('');const pagesId=add('');const fontId=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');const fontBoldId=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');const kids=[];
 for(let pageIndex=0;pageIndex<pages.length;pageIndex++){const page=pages[pageIndex];const pageContent=page.content+`\n0.83 0.88 0.92 RG 0.5 w 42 28 m ${page.w-42} 28 l S\n0.4 0.48 0.56 rg BT /F1 7 Tf ${page.w-82} 14 Td (Halaman ${pageIndex+1} dari ${pages.length}) Tj ET`;const contentId=add(`<< /Length ${pageContent.length} >>\nstream\n${pageContent}\nendstream`);const pageId=add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${page.w} ${page.h}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`);kids.push(`${pageId} 0 R`);}
 objects[catalogId-1]=`<< /Type /Catalog /Pages ${pagesId} 0 R >>`;objects[pagesId-1]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
 let out='%PDF-1.4\n%----\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(out.length);out+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}const xref=out.length;out+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(let i=1;i<offsets.length;i++)out+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;out+=`trailer\n<< /Size ${objects.length+1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`;return new TextEncoder().encode(out);}
function pageBuilder(w=595,h=842){let c='';const cmd=s=>{c+=s+'\n';};const text=(x,y,str,size=10,bold=false,color=[.13,.23,.35])=>{cmd(`${color.join(' ')} rg BT /${bold?'F2':'F1'} ${size} Tf ${x} ${y} Td (${pdfEscape(str)}) Tj ET`);};const line=(x1,y1,x2,y2,color=[.83,.88,.92],width=.6)=>cmd(`${color.join(' ')} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);const rect=(x,y,w1,h1,color)=>cmd(`${color.join(' ')} rg ${x} ${y} ${w1} ${h1} re f`);const wrap=(str,maxChars)=>{const words=String(str).split(/\s+/);const lines=[];let line='';for(const word of words){if((line+' '+word).trim().length>maxChars&&line){lines.push(line);line=word;}else line=(line+' '+word).trim();}if(line)lines.push(line);return lines;};const paragraph=(x,y,str,maxChars=82,size=9,leading=13)=>{for(const ln of wrap(str,maxChars)){text(x,y,ln,size);y-=leading;}return y;};const header=(title,subtitle='')=>{rect(0,h-9,w,9,[.09,.45,.77]);text(42,h-48,title,17,true,[.09,.23,.38]);if(subtitle)text(42,h-66,subtitle,9,false,[.4,.48,.56]);line(42,h-78,w-42,h-78);};return {w,h,cmd,text,line,rect,wrap,paragraph,header,get content(){return c;}};}
function piePdf(p,stats){const cx=235,cy=520,r=100;let a=-Math.PI/2;const colors=[[.85,.42,.37],[.91,.60,.34],[.67,.72,.78],[.30,.60,.80],[.13,.66,.46]];if(!stats.total){p.text(cx-30,cy,'Belum ada data',10);return;}for(let i=0;i<5;i++){const portion=stats.counts[i]/stats.total;if(!portion)continue;const end=a+portion*Math.PI*2;let path=`${colors[i].join(' ')} rg ${cx} ${cy} m `;const steps=Math.max(2,Math.ceil(portion*36));for(let s=0;s<=steps;s++){const t=a+(end-a)*s/steps;path+=`${cx+Math.cos(t)*r} ${cy+Math.sin(t)*r} ${s===0?'l':'l'} `;}path+='h f';p.cmd(path);const mid=(a+end)/2;p.text(cx+Math.cos(mid)*r*.57-13,cy+Math.sin(mid)*r*.57,`${stats.percentages[i].toFixed(1)}%`,8,true,[1,1,1]);a=end;}for(let i=0;i<5;i++){const y=355-i*23;p.rect(380,y,10,10,colors[i]);p.text(396,y+1,`${LIKERT[i]} - ${LIKERT_LABELS[i]}`,7.5);p.text(396,y-10,`${stats.counts[i]} jawaban (${stats.percentages[i].toFixed(2)}%)`,6.5,false,[.4,.48,.56]);}}
function buildPdf(rows){const pages=[];const n=rows.length;const demo=[['Jenis Kelamin',distribution(rows.map(r=>r.gender),IDENTITY_OPTIONS.gender)],['Usia',distribution(rows.map(r=>r.age),IDENTITY_OPTIONS.age)],['Pendidikan Terakhir',distribution(rows.map(r=>r.education),IDENTITY_OPTIONS.education)],['Masa Kerja',distribution(rows.map(r=>r.tenure),IDENTITY_OPTIONS.tenure)]];
 let p=pageBuilder();p.header('LAPORAN HASIL KUESIONER','Penelitian pada Badan Pusat Statistik Provinsi Banten');p.text(42,720,'Pengaruh Motivasi Kerja dan Disiplin Kerja terhadap',14,true);p.text(42,700,'Kinerja Pegawai pada Badan Pusat Statistik Provinsi Banten',14,true);p.text(42,662,`Jumlah responden: ${n}`,11,true,[.09,.45,.77]);p.text(42,630,'KARAKTERISTIK RESPONDEN',11,true);let y=608;for(const [name,d] of demo){p.text(48,y,name,9,true);y-=15;if(!n){p.text(65,y,'Belum terdapat data responden.',8);y-=17;continue;}for(let i=0;i<d.labels.length;i++)if(d.counts[i]){p.text(65,y,`${d.labels[i]}: ${d.counts[i]} (${d.percentages[i].toFixed(2)}%)`,8);y-=13;}y-=7;}p.paragraph(42,140,'Laporan ini menyajikan distribusi jawaban secara deskriptif. Persentase dan grafik tidak dengan sendirinya membuktikan pengaruh antarvariabel. Pengujian pengaruh memerlukan analisis statistik tersendiri sesuai metode penelitian.',95,8,12);pages.push(p);
 for(const variable of VARIABLES){const stats=aggregate(rows,variable.start,variable.end);p=pageBuilder();p.header(`HASIL ${variable.name.toUpperCase()}`,`Distribusi ${stats.total} jawaban dari ${n} responden dan 10 pernyataan`);p.text(42,730,`Jumlah jawaban valid: ${stats.total}`,10,true);p.text(42,710,`Rata-rata skor: ${stats.total?stats.mean.toFixed(2):'-'} dari skala 1-5`,9);piePdf(p,stats);p.text(42,370,'REKAPITULASI JAWABAN',10,true);let yy=347;p.text(48,yy,'Kategori',8,true);p.text(245,yy,'Jumlah',8,true);p.text(330,yy,'Persentase',8,true);yy-=15;for(let i=0;i<5;i++){p.text(48,yy,`${LIKERT[i]} - ${LIKERT_LABELS[i]}`,7.5);p.text(245,yy,String(stats.counts[i]),7.5);p.text(330,yy,`${stats.percentages[i].toFixed(2)}%`,7.5);yy-=15;}p.line(42,yy+7,390,yy+7);p.text(48,yy-8,'Total',7.5,true);p.text(245,yy-8,String(stats.total),7.5,true);p.text(330,yy-8,stats.total?'100.00%':'0.00%',7.5,true);p.text(42,yy-35,'PENJELASAN',9,true);p.paragraph(42,yy-51,describeVariable(variable,stats),90,7.5,10);p.text(42,yy-104,'KESIMPULAN DESKRIPTIF',9,true);p.paragraph(42,yy-120,conclusionLabel(stats),90,7.5,10);pages.push(p);}
 p=pageBuilder();p.header('KESIMPULAN UMUM','Ringkasan deskriptif berdasarkan data yang tersimpan');p.text(42,730,`Jumlah responden: ${n}`,11,true);let summaryY=700;for(const v of VARIABLES){const s=aggregate(rows,v.start,v.end);p.text(42,summaryY,v.name,10,true);summaryY-=17;summaryY=p.paragraph(52,summaryY,describeVariable(v,s),88,8,12)-15;}p.text(42,summaryY,'CATATAN METODOLOGIS',10,true);summaryY-=18;p.paragraph(42,summaryY,'Distribusi jawaban dalam laporan ini merupakan statistik deskriptif. Kesimpulan mengenai pengaruh Motivasi Kerja (X1) dan Disiplin Kerja (X2) terhadap Kinerja Pegawai (Y) harus didasarkan pada pengujian statistik yang sesuai dengan rancangan penelitian, bukan hanya pada diagram distribusi.',92,8,12);pages.push(p);
 // Wide appendix on A3 landscape, with all 35 columns. Repeats header on each page.
 const W=1190,H=842,cols=['No','Jenis Kelamin','Usia','Pendidikan','Masa Kerja',...Array.from({length:30},(_,i)=>`P${i+1}`)];const widths=[28,78,65,78,92,...Array(30).fill(25)];const perPage=12;const totalAppendix=Math.max(1,Math.ceil(n/perPage));for(let part=0;part<totalAppendix;part++){p=pageBuilder(W,H);p.header('LAMPIRAN - DATA SELURUH RESPONDEN',`Halaman ${part+1} dari ${totalAppendix} | Seluruh jawaban menggunakan kode STS, TS, N, S, SS`);let x=24,y=H-108;p.rect(24,y-5,W-48,25,[.09,.45,.77]);for(let i=0;i<cols.length;i++){p.text(x+2,y+4,cols[i],5.6,true,[1,1,1]);x+=widths[i];}y-=24;const subset=rows.slice(part*perPage,(part+1)*perPage);for(let ri=0;ri<subset.length;ri++){const row=subset[ri];x=24;if(ri%2===0)p.rect(24,y-5,W-48,22,[.95,.97,.99]);const values=[String(part*perPage+ri+1),row.gender,row.age,row.education,row.tenure,...Array.from({length:30},(_,i)=>row[`P${i+1}`]||'')];for(let i=0;i<values.length;i++){p.text(x+2,y+2,String(values[i]).slice(0,i<5?17:4),5.2,false);x+=widths[i];}p.line(24,y-6,W-24,y-6,[.88,.91,.94],.3);y-=23;}if(!n)p.text(30,y,'Belum terdapat responden.',8);pages.push(p);}
 return pdfDocument(pages);
}

async function exportExcel(rows) {
  const ExcelJS=(await import('exceljs')).default;const wb=new ExcelJS.Workbook();wb.creator='Kuesioner Penelitian';wb.subject='Rekapitulasi kuesioner penelitian';wb.created=new Date();wb.modified=new Date();
  const navy='FF183B61',blue='FF1674C5',green='FF21A875',pale='FFF0F6FC',white='FFFFFFFF';
  function styleTitle(sheet,title,subtitle,lastCol=8){sheet.mergeCells(1,1,1,lastCol);const c=sheet.getCell(1,1);c.value=title;c.font={bold:true,size:16,color:{argb:white}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};c.alignment={horizontal:'center',vertical:'middle'};sheet.getRow(1).height=30;sheet.mergeCells(2,1,2,lastCol);sheet.getCell(2,1).value=subtitle;sheet.getCell(2,1).font={italic:true,color:{argb:'FF60758A'}};sheet.getRow(2).height=22;}
  const data=wb.addWorksheet('Data Responden');const headers=['Nomor','Jenis Kelamin','Usia','Pendidikan Terakhir','Masa Kerja',...Array.from({length:30},(_,i)=>`P${i+1}`)];data.addRow(headers);rows.forEach((r,i)=>data.addRow([i+1,r.gender,r.age,r.education,r.tenure,...Array.from({length:30},(_,j)=>r[`P${j+1}`])]));data.views=[{state:'frozen',ySplit:1,xSplit:5}];data.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,rows.length+1),column:35}};data.columns=headers.map((h,i)=>({header:h,key:h,width:i===0?9:i===1?16:i===2?16:i===3?21:i===4?22:7}));data.getRow(1).font={bold:true,color:{argb:white}};data.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:blue}};data.getRow(1).height=24;data.eachRow((r,n)=>{r.alignment={vertical:'middle',horizontal:n===1?'center':'left'};if(n>1&&n%2===0)r.eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:pale}});});
  for(const v of VARIABLES){const s=aggregate(rows,v.start,v.end);const sh=wb.addWorksheet(v.short==='X1'?'Rekap X1':v.short==='X2'?'Rekap X2':'Rekap Y');styleTitle(sh,`REKAPITULASI ${v.name.toUpperCase()}`,`Jumlah responden: ${rows.length} | Jumlah jawaban dianalisis: ${s.total}`,7);sh.addRow([]);sh.addRow(['Kode','Kategori Jawaban','Jumlah','Persentase']);for(let i=0;i<5;i++)sh.addRow([LIKERT[i],LIKERT_LABELS[i],s.counts[i],s.total?s.counts[i]/s.total:0]);sh.addRow(['TOTAL','Seluruh jawaban',s.total,s.total?1:0]);sh.getRow(4).font={bold:true,color:{argb:white}};sh.getRow(4).fill={type:'pattern',pattern:'solid',fgColor:{argb:blue}};for(let r=5;r<=10;r++){sh.getCell(r,4).numFmt='0.00%';}sh.getRow(10).font={bold:true};sh.getColumn(1).width=12;sh.getColumn(2).width=30;sh.getColumn(3).width=14;sh.getColumn(4).width=16;sh.getColumn(5).width=4;sh.getColumn(6).width=4;sh.getColumn(7).width=4;sh.mergeCells('A12:G12');sh.getCell('A12').value='Grafik distribusi jawaban';sh.getCell('A12').font={bold:true,size:12,color:{argb:navy}};const image=wb.addImage({buffer:Buffer.from(makeChartPng(s)),extension:'png'});sh.addImage(image,{tl:{col:0,row:12},ext:{width:620,height:380}});sh.mergeCells('A33:G33');sh.getCell('A33').value='Penjelasan hasil';sh.getCell('A33').font={bold:true,color:{argb:navy}};sh.mergeCells('A34:G36');sh.getCell('A34').value=describeVariable(v,s);sh.getCell('A34').alignment={wrapText:true,vertical:'top'};sh.mergeCells('A38:G38');sh.getCell('A38').value='Kesimpulan deskriptif';sh.getCell('A38').font={bold:true,color:{argb:navy}};sh.mergeCells('A39:G41');sh.getCell('A39').value=conclusionLabel(s);sh.getCell('A39').alignment={wrapText:true,vertical:'top'};sh.mergeCells('A43:G45');sh.getCell('A43').value='Catatan: distribusi deskriptif tidak membuktikan pengaruh antarvariabel. Pengujian pengaruh memerlukan analisis statistik tersendiri sesuai metode penelitian.';sh.getCell('A43').alignment={wrapText:true,vertical:'top'};sh.views=[{state:'frozen',ySplit:4}];}
  const sum=wb.addWorksheet('Ringkasan');styleTitle(sum,'RINGKASAN HASIL PENELITIAN',`Pengaruh Motivasi Kerja dan Disiplin Kerja terhadap Kinerja Pegawai pada BPS Provinsi Banten | ${rows.length} responden`,8);sum.addRow([]);sum.addRow(['Jumlah Responden',rows.length]);sum.getRow(4).font={bold:true,size:12,color:{argb:blue}};let row=6;for(const [label,field,opts] of [['Jenis Kelamin','gender',IDENTITY_OPTIONS.gender],['Usia','age',IDENTITY_OPTIONS.age],['Pendidikan Terakhir','education',IDENTITY_OPTIONS.education],['Masa Kerja','tenure',IDENTITY_OPTIONS.tenure]]){sum.getCell(row,1).value=label;sum.getCell(row,1).font={bold:true,color:{argb:navy}};row++;sum.getRow(row).values=['Kategori','Jumlah','Persentase'];sum.getRow(row).font={bold:true,color:{argb:white}};sum.getRow(row).fill={type:'pattern',pattern:'solid',fgColor:{argb:blue}};row++;const d=distribution(rows.map(r=>r[field]),opts);for(let i=0;i<opts.length;i++){sum.getCell(row,1).value=opts[i];sum.getCell(row,2).value=d.counts[i];sum.getCell(row,3).value=rows.length?d.counts[i]/rows.length:0;sum.getCell(row,3).numFmt='0.00%';row++;}row+=1;}
  sum.getCell(row,1).value='Ringkasan Variabel';sum.getCell(row,1).font={bold:true,size:12,color:{argb:navy}};row++;sum.getRow(row).values=['Variabel','Total Jawaban','STS','TS','N','S','SS','Rata-rata'];sum.getRow(row).font={bold:true,color:{argb:white}};sum.getRow(row).fill={type:'pattern',pattern:'solid',fgColor:{argb:blue}};row++;for(const v of VARIABLES){const s=aggregate(rows,v.start,v.end);sum.getRow(row).values=[v.name,s.total,...s.counts,s.total?s.mean:null];sum.getCell(row,8).numFmt='0.00';row++;}row+=1;sum.mergeCells(row,1,row,8);sum.getCell(row,1).value='Kesimpulan umum';sum.getCell(row,1).font={bold:true,color:{argb:navy}};row++;const general=VARIABLES.map(v=>`${v.name}: ${conclusionLabel(aggregate(rows,v.start,v.end))}`).join(' ');sum.mergeCells(row,1,row+3,8);sum.getCell(row,1).value=general;sum.getCell(row,1).alignment={wrapText:true,vertical:'top'};row+=5;sum.mergeCells(row,1,row+2,8);sum.getCell(row,1).value='Catatan metodologis: grafik dan rekapitulasi ini menggambarkan distribusi jawaban secara deskriptif dan tidak otomatis membuktikan pengaruh antarvariabel. Analisis pengaruh harus dilakukan melalui pengujian statistik yang sesuai dengan rancangan penelitian.';sum.getCell(row,1).alignment={wrapText:true,vertical:'top'};sum.getColumn(1).width=28;for(let c=2;c<=8;c++)sum.getColumn(c).width=18;sum.views=[{state:'frozen',ySplit:3}];
  return wb.xlsx.writeBuffer();
}

export default {
  async fetch(request, env) {
    const url=new URL(request.url);const path=url.pathname;const method=request.method;
    if(path.startsWith('/api/')){
      if(path==='/api/submit'){
        if(method!=='POST')return json({success:false,error:'Metode tidak diizinkan.'},405,{Allow:'POST'});
        if(!env.DB)return json({success:false,error:'Layanan penyimpanan belum tersedia.'},503);
        if(!sameOrigin(request))return json({success:false,error:'Asal permintaan tidak diizinkan.'},403);
        if(!(request.headers.get('content-type')||'').toLowerCase().includes('application/json'))return json({success:false,error:'Format permintaan tidak valid.'},415);
        const length=Number(request.headers.get('content-length')||0);if(length>30000)return json({success:false,error:'Ukuran data terlalu besar.'},413);
        try{const raw=await request.text();if(new TextEncoder().encode(raw).length>30000)return json({success:false,error:'Ukuran data terlalu besar.'},413);const body=JSON.parse(raw);const invalid=validateSubmission(body);if(invalid)return json({success:false,error:invalid},400);
          const cols=['submission_id','gender','age','education','tenure',...Array.from({length:30},(_,i)=>`P${i+1}`)];const values=[body.submission_id,body.gender,body.age,body.education,body.tenure,...Array.from({length:30},(_,i)=>body.answers[`P${i+1}`])];
          const result=await env.DB.prepare(`INSERT OR IGNORE INTO responses (${cols.join(',')}) VALUES (${cols.map(()=>'?').join(',')})`).bind(...values).run();
          if(result.meta?.changes===0){const existing=await env.DB.prepare(`SELECT gender,age,education,tenure,${Array.from({length:30},(_,i)=>`P${i+1}`).join(',')} FROM responses WHERE submission_id=?`).bind(body.submission_id).first();const identical=existing&&existing.gender===body.gender&&existing.age===body.age&&existing.education===body.education&&existing.tenure===body.tenure&&Array.from({length:30},(_,i)=>existing[`P${i+1}`]===body.answers[`P${i+1}`]).every(Boolean);if(identical)return json({success:true,duplicate:true,message:'Pengiriman ini sudah tersimpan sebelumnya.'});return json({success:false,error:'ID pengiriman sudah digunakan untuk jawaban yang berbeda. Silakan mulai pengisian baru.'},409);}
          return json({success:true,message:'Jawaban berhasil disimpan.'});
        }catch(error){console.error('Submit failed',error);return json({success:false,error:'Jawaban belum dapat disimpan. Silakan coba kembali.'},500);}
      }
      if(path==='/api/admin/login'){
        if(method!=='POST')return json({success:false,error:'Metode tidak diizinkan.'},405,{Allow:'POST'});
        if(!sameOrigin(request))return json({success:false,error:'Asal permintaan tidak diizinkan.'},403);
        if(!env.EXPORT_PASSWORD||!env.ADMIN_SESSION_SECRET)return json({success:false,error:'Konfigurasi akses admin belum lengkap. Hubungi pengelola.'},503);
        const ip=request.headers.get('CF-Connecting-IP')||'unknown';const now=Date.now();const entry=loginAttempts.get(ip)||{count:0,until:now+15*60*1000};if(entry.until<now){entry.count=0;entry.until=now+15*60*1000;}if(entry.count>=8)return json({success:false,error:'Terlalu banyak percobaan. Coba lagi beberapa saat.'},429);
        try{const body=await request.json();const candidate=typeof body.password==='string'&&body.password.length<=256?body.password:'';const valid=constantTimeEqual(await sha256(candidate),await sha256(env.EXPORT_PASSWORD));if(!valid){entry.count++;loginAttempts.set(ip,entry);return json({success:false,error:'Kata sandi tidak benar.'},401);}loginAttempts.delete(ip);const token=await createSession(env.ADMIN_SESSION_SECRET);return json({success:true,message:'Login berhasil.'},200,{'Set-Cookie':sessionCookie(token)});}catch(error){console.error('Admin login error',error);return json({success:false,error:'Login belum dapat diproses.'},400);}
      }
      if(path==='/api/admin/logout'){
        if(method!=='POST')return json({success:false,error:'Metode tidak diizinkan.'},405,{Allow:'POST'});return json({success:true},200,{'Set-Cookie':clearSessionCookie()});
      }
      if(path==='/api/admin/session'){
        if(method!=='GET')return json({success:false,error:'Metode tidak diizinkan.'},405,{Allow:'GET'});return json({success:await validSession(request,env.ADMIN_SESSION_SECRET)});
      }
      if(path==='/api/admin/export.xlsx'||path==='/api/admin/export.pdf'||path==='/api/admin/backup.json'){
        if(method!=='GET')return json({success:false,error:'Metode tidak diizinkan.'},405,{Allow:'GET'});
        if(!await validSession(request,env.ADMIN_SESSION_SECRET))return json({success:false,error:'Sesi admin tidak valid atau telah berakhir. Silakan login kembali.'},401);
        if(!env.DB)return json({success:false,error:'Database belum tersedia.'},503);
        try{const rows=await getRows(env);const date=new Date().toISOString().slice(0,10);
          if(path.endsWith('.xlsx')){const buffer=await exportExcel(rows);return new Response(buffer,{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="Hasil_Kuesioner_${date}.xlsx"`,'Cache-Control':'no-store'}});}
          if(path.endsWith('.pdf')){const buffer=buildPdf(rows);return new Response(buffer,{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="Laporan_Kuesioner_${date}.pdf"`,'Cache-Control':'no-store'}});}
          return new Response(JSON.stringify({generated_at:new Date().toISOString(),respondent_count:rows.length,rows},null,2),{headers:{'Content-Type':'application/json; charset=utf-8','Content-Disposition':`attachment; filename="Backup_Kuesioner_${date}.json"`,'Cache-Control':'no-store'}});
        }catch(error){console.error('Admin export error',error);return json({success:false,error:'File belum dapat dibuat. Periksa konfigurasi Worker dan coba kembali.'},500);}
      }
      return json({success:false,error:'Endpoint tidak ditemukan.'},404);
    }
    if(path==='/admin-download'||path==='/admin-download/'){
      const assetUrl=new URL('/admin-download.html',url);return env.ASSETS?env.ASSETS.fetch(new Request(assetUrl,request)):new Response('Not Found',{status:404});
    }
    if(env.ASSETS)return env.ASSETS.fetch(request);
    return new Response('Not Found',{status:404});
  }
};
async function sha256(value){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(value)));return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');}
