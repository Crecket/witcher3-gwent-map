// What My collection reads from a save besides the cards: the decks, and when each card, win and gwent quest came. Also runs in Node, for the tests.
// D comes from tools/build-pages.mjs: items (item name -> card, for random cards), who (first-win fact -> player), bag (item name -> card).
(function (root) {
const node = typeof module !== 'undefined' && module.exports, GwentSave = node ? require('./gwent-save.js') : root.GwentSave, SaveFix = node ? require('./save-fix.js') : root.SaveFix;
function reader(D) {
// readDecks: { selected, decks: [{ leader, cards: [index, ...] }] } in the order Monsters, Nilfgaard, Northern Realms, Scoia'tael, Skellige
function readDecks(b){const {list}=GwentSave.names(b),v=new DataView(b.buffer,b.byteOffset,b.byteLength),find=(n,from)=>{const k=list.indexOf(n);if(k<1)return -1;for(let i=from;i<b.length-40;i++)if(b[i]===66&&b[i+1]===83&&v.getUint16(i+2,true)===k)return i;return -1};
 let o=find('GwintDecks',0);if(o<0)return{decks:[]};const s=find('SBSelectedDeckIndex',0),out=[];for(let d=v.getUint32(o+10,true);d>0;d--){o=find('GwintDeck',o+4);if(o<0)break;const cards=[],n=v.getUint32(o+27,true);if(n>1000)throw new Error('Save file looks damaged.');for(let i=0;i<n;i++)cards.push(v.getInt32(o+31+i*14+10,true));out.push({leader:v.getInt32(o+17,true),cards})}
 return{selected:s<0?'':list[v.getUint16(s+10,true)],decks:out}}
// play time in seconds of every entry of the wanted facts: { name: [seconds, ...] }, without times that no game can have (share.js has the same limit)
function factTimes(b,want){const {list}=GwentSave.names(b),v=new DataView(b.buffer,b.byteOffset,b.byteLength),k=list.indexOf('facts'),set=new Set(want),lens=new Set(want.map(w=>w.length)),out={};let i=0;while(i<b.length-4&&!(b[i]===66&&b[i+1]===83&&v.getUint16(i+2,true)===k))i++;
 for(const end=Math.min(b.length-8,i+3e6);i<end;i++){const m=b[i]&192;if(m!==128&&m!==192)continue;const h=m===128?1:2,n=(b[i]&63)|(h===2?b[i+1]<<6:0);if(!lens.has(n))continue;const q=i+h+n;if(v.getUint16(q,true)!==0)continue;let s='';for(let j=i+h;j<q;j++)s+=String.fromCharCode(b[j]);if(!set.has(s)||out[s])continue;const c=v.getUint16(q+2,true);out[s]=[];for(let e=0;e<c;e++){const t=v.getFloat32(q+6+e*10,true);if(v.getInt16(q+4+e*10,true)&&t>=0&&t<3.6e7)out[s].push(t)}i=q+3+c*10}return out}
const QUESTS=[['Gwent: Velen Players','cg_nml_done'],['Gwent: Big City Players','cg_novigrad_done'],['High Stakes','sq306_defeated_tybalt'],['Gwent: Skellige Style','cg_skellige_done'],['Gwent: Old Pals','cg_old_friends_done'],["Collect 'Em All",'gwint_all_cards_collected']];
function readAll(b){const own=GwentSave.readCollection(b),card=k=>'merchant_card_gwint_card_'+k+'_already_given',f=factTimes(b,['Gwint_Card_Looted',...QUESTS.map(q=>q[1]),...Object.keys(D.items).map(card),...Object.keys(D.who)]),players=Object.keys(D.who).filter(w=>f[w]?.length);
 const won=Object.keys(D.items).filter(k=>f[card(k)]?.length).map(k=>{const t=f[card(k)][0],by=players.filter(w=>f[w][0]===t);return{i:D.items[k],t,by:by.length===1?D.who[by[0]].n.join(' or '):''}}).sort((a,b)=>a.t-b.t);
 return{...readDecks(b),own,log:(f.Gwint_Card_Looted||[]).sort((a,b)=>a-b),quests:QUESTS.filter(q=>f[q[1]]?.length).map(q=>({n:q[0],t:f[q[1]][0]})).sort((a,b)=>a.t-b.t),won,placed:place(b,(f.Gwint_Card_Looted||[]).sort((a,b)=>a-b),won),wins:players.map(w=>({w,t:f[w][0],i:won.find(x=>x.t===f[w][0])?.i})).sort((a,b)=>a.t-b.t),beaten:players.filter(w=>D.who[w].o).length}}
// Which card came when. Geralt's bag keeps his cards in the order he got them, and the log has a time for every one. Random cards also have their own
// time. So each card gets the earliest and the latest time that fits the order: [card index, from, to]. When the two don't fit, only the random cards.
function place(b,log,won){const known=won.map(w=>[w.i,w.t,w.t]);let seq;try{seq=[...SaveFix.cardItems(b)].filter(k=>k in D.bag).map(k=>D.bag[k])}catch{return known}
 const T=new Map(won.map(w=>[w.i,w.t])),n=seq.length,lo=[],hi=[];let p=0;for(let i=0;i<n;i++){const t=T.get(seq[i]);if(t!==undefined)while(p<log.length&&log[p]<t)p++;if(p>=log.length||(t!==undefined&&log[p]!==t))return known;lo[i]=log[p++]}
 p=log.length-1;for(let i=n-1;i>=0;i--){const t=T.get(seq[i]);if(t!==undefined)while(p>=0&&log[p]>t)p--;if(p<0||(t!==undefined&&log[p]!==t))return known;hi[i]=log[p--]}
 return seq.map((c,i)=>[c,lo[i],hi[i]])}
return readAll;
}
if (node) module.exports = { reader }; else root.GwentMine = { reader };
})(typeof window !== 'undefined' ? window : globalThis);
