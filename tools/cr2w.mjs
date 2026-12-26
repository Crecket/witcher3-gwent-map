// Reads CR2W files, the game's own format for spawn trees (.spawntree), spawn sets (.w2comm), layers (.w2l) and quest graphs (.w2phase).
// parse(buffer) gives { names, imps, ch }: every object with its number `i`, class `cls`, `parent` and properties `p`.
// In the properties "#12" points to object 12 and "@path" to another file. Kinds of value it doesn't know stay as "hex:..."; an object it can't read has p.err.
export function parse(b){
 if(b.toString('latin1',0,4)!=='CR2W')return null;
 const T=[];for(let i=0;i<10;i++){const p=40+i*12;T.push([b.readUInt32LE(p),b.readUInt32LE(p+4)])}
 const str=o=>{let e=T[0][0]+o,z=b.indexOf(0,e);return b.toString('latin1',e,z)};
 const names=[],imps=[],ch=[];
 for(let i=0;i<T[1][1];i++)names.push(str(b.readUInt32LE(T[1][0]+i*8)));
 for(let i=0;i<T[2][1];i++)imps.push(str(b.readUInt32LE(T[2][0]+i*8)));
 for(let i=0;i<T[4][1];i++){const p=T[4][0]+i*24;ch.push({i:i+1,cls:names[b.readUInt16LE(p)],parent:b.readUInt32LE(p+4),size:b.readUInt32LE(p+8),off:b.readUInt32LE(p+12)})}
 const vl=p=>{let v=b[p++],s=v&0x3f,sh=6;if(v&0x40){for(;;){const n=b[p++];s|=(n&0x7f)<<sh;sh+=7;if(!(n&0x80))break}}return[s,p,v&0x80]};
 function val(t,p,e){
  if(t.startsWith('array:')||t.startsWith('static:')||/^\[\d+\]/.test(t)){
   const it=t.replace(/^array:\d+,\d+,/,'').replace(/^static:\d+,/,'').replace(/^\[\d+\]/,'');const n=b.readUInt32LE(p);p+=4;const r=[];
   const fs={CName:2,Uint32:4,Int32:4,Float:4,Uint64:8,Uint16:2,Bool:1,Uint8:1}[it]??(/^(ptr|handle|soft):/.test(it)?(it.startsWith('soft')?2:4):0);
   if(it==='String'){for(let i=0;i<n;i++){const[s,q,a]=vl(p);r.push(b.toString(a?'latin1':'utf16le',q,q+s*(a?1:2)));p=q+s*(a?1:2)}return r}
   if(fs){for(let i=0;i<n;i++){r.push(val(it,p,p+fs));p+=fs}return r}
   for(let i=0;i<n&&p<e;i++){const[o,q]=props(p,e);r.push(o);p=q}return r}
  if(/^(ptr|handle):/.test(t)){const v=b.readInt32LE(p);return v>0?'#'+v:v<0?'@'+imps[-v-1]:null}
  if(t.startsWith('soft:')){const v=b.readUInt16LE(p);return v?'@'+imps[v-1]:null}
  switch(t){case'Bool':return !!b[p];case'Uint8':case'Int8':return b[p];case'Uint16':return b.readUInt16LE(p);case'Int32':return b.readInt32LE(p);case'Uint32':return b.readUInt32LE(p);case'Float':return +b.readFloatLE(p).toFixed(3);case'CName':return names[b.readUInt16LE(p)];
   case'Uint64':return b.readBigUInt64LE(p).toString();case'CGUID':return b.toString('hex',p,p+16);
   case'String':case'StringAnsi':{const[s,q,a]=vl(p);return b.toString(a?'latin1':'utf16le',q,q+s*(a?1:2))}
   case'TagList':{let[s,q]=vl(p);const r=[];for(let i=0;i<s;i++)r.push(names[b.readUInt16LE(q+2*i)]);return r}
   case'EngineTransform':{const f=b[p++];const r=[];if(f&1){for(let i=0;i<3;i++)r.push(+b.readFloatLE(p+4*i).toFixed(2))}return r}
   case'LocalizedString':return b.readUInt32LE(p)}
  if(e-p===2&&b[p]!==0||(/^E[A-Z]/.test(t)&&e-p===2))return names[b.readUInt16LE(p)];
  if(b[p]===0)try{return props(p,e)[0]}catch{}
  return 'hex:'+t+':'+b.toString('hex',p,Math.min(e,p+48))}
 function props(p,e){const o={};if(b[p]!==0)throw 0;p++;for(;;){if(p+2>e)break;const n=b.readUInt16LE(p);p+=2;if(!n)break;const t=names[b.readUInt16LE(p)];const s=b.readUInt32LE(p+2);if(t===undefined||s<4||p+2+s>e)throw 0;o[names[n]]=val(t,p+6,p+2+s);p+=2+s}return[o,p]}
 for(const c of ch){try{const[o,q]=props(c.off,c.off+c.size);c.p=o;c.rest=c.off+c.size-q}catch{c.p={err:1}}}
 return{names,imps,ch}}
