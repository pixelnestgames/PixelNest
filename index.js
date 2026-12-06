'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const admin=require('firebase-admin');admin.initializeApp();
const db=admin.firestore(),C=require('./chess-core'),REGION='asia-south1',R=()=>db.collection('chessRooms');
// Every function needs a signed-in user. Thrown strings from chess-core become readable client errors.
const fn=h=>onCall({region:REGION,maxInstances:20},async req=>{
  if(!req.auth)throw new HttpsError('unauthenticated','Sign in to PixelNest first');
  try{return await h(req.auth.uid,req.data||{})}
  catch(e){if(e instanceof HttpsError)throw e;if(typeof e==='string')throw new HttpsError('failed-precondition',e);console.error(e);throw new HttpsError('internal','Server error')}});
const nameOf=async u=>{const s=await db.doc('public/'+u).get();return String(s.exists&&s.data().name||'Player').slice(0,20)};
const tcOf=d=>{const b=+d.base,i=+d.inc;if(!C.tcOk(b,i))throw'Unknown time control';return[b,i]};
const code=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<6;i++)s+=a[Math.random()*a.length|0];return s};
const wantOf=c=>['w','b','r'].includes(c)?c:'r';
async function clean(uid){const q=await R().where('cr','==',uid).where('status','==','waiting').get();await Promise.all(q.docs.map(d=>d.ref.delete()))}
async function join(ref,uid,check){const nm=await nameOf(uid);
  return db.runTransaction(async tx=>{const s=await tx.get(ref);if(!s.exists)throw'Room not found';const r=s.data();
    if(r.status!=='waiting')throw'This room is no longer open';if(r.cr===uid)throw'You created this room';
    if(check)check(r);const now=Date.now();tx.update(ref,C.join(r,uid,nm,now));return{id:ref.id,now}})}

// Private room: returns a 6-letter code to share.
exports.chessCreate=fn(async(uid,d)=>{const tc=tcOf(d);await clean(uid);
  const ref=R().doc(),c=code();await ref.set(C.newRoom(uid,await nameOf(uid),tc,{code:c,want:wantOf(d.color)}));return{id:ref.id,code:c,now:Date.now()}});
// Join by code.
exports.chessJoinCode=fn(async(uid,d)=>{const c=String(d.code||'').toUpperCase().trim();if(!/^[A-Z0-9]{6}$/.test(c))throw'Enter the 6-letter code';
  const q=await R().where('code','==',c).where('status','==','waiting').limit(1).get();if(q.empty)throw'No open room with that code';
  if(q.docs[0].data().cr===uid)throw'You created this room';
  await clean(uid);return join(q.docs[0].ref,uid)});
// Accept a friend challenge.
exports.chessAccept=fn(async(uid,d)=>join(R().doc(String(d.id)),uid,r=>{if(r.inv!==uid)throw'This challenge is not for you'}));
// Random matchmaking: join someone waiting with the same time control, or wait as an open room.
exports.chessQuick=fn(async(uid,d)=>{const tc=tcOf(d),nm=await nameOf(uid);await clean(uid);
  return db.runTransaction(async tx=>{const now=Date.now(),
    q=await tx.get(R().where('open','==',true).where('tcs','==',tc.join('+')).orderBy('ts').limit(8)),
    hit=q.docs.find(x=>x.data().cr!==uid&&x.data().ts>now-120000);
    if(hit){tx.update(hit.ref,C.join(hit.data(),uid,nm,now));return{id:hit.id,now}}
    const ref=R().doc();tx.set(ref,C.newRoom(uid,nm,tc,{open:true}));return{id:ref.id,now}})});
// Challenge a friend (accepted friendship) or a public player.
exports.chessChallenge=fn(async(uid,d)=>{const to=String(d.to||'');if(!to||to===uid)throw'Pick a player';const tc=tcOf(d);
  const fr=await db.doc('friendships/'+[uid,to].sort().join('_')).get();
  if(!(fr.exists&&fr.data().status==='accepted')){const p=await db.doc('public/'+to).get();
    if(!(p.exists&&p.data().vis==='public'&&p.data().searchable===true))throw'You can only challenge friends or public players'}
  await clean(uid);const ref=R().doc();await ref.set(C.newRoom(uid,await nameOf(uid),tc,{inv:to}));return{id:ref.id,now:Date.now()}});
// Cancel your waiting room, or decline a challenge sent to you.
exports.chessCancel=fn(async(uid,d)=>{const ref=R().doc(String(d.id)),s=await ref.get();
  if(s.exists&&s.data().status==='waiting'&&(s.data().cr===uid||s.data().inv===uid))await ref.delete();return{ok:1}});
// THE trusted move: legality, turn, clock, result are all decided here, in one transaction.
exports.chessMove=fn(async(uid,d)=>db.runTransaction(async tx=>{const ref=R().doc(String(d.id)),s=await tx.get(ref);
  if(!s.exists)throw'Game not found';const r=s.data();if(!r.players.includes(uid))throw'Not your game';
  const now=Date.now();tx.update(ref,C.applyMove(r,d,uid,now));return{now}}));
exports.chessResign=fn(async(uid,d)=>db.runTransaction(async tx=>{const ref=R().doc(String(d.id)),s=await tx.get(ref);
  if(!s.exists)throw'Game not found';const now=Date.now();tx.update(ref,C.resign(s.data(),uid,now));return{now}}));
// Either player may claim a timeout; the server checks its own clock.
exports.chessFlag=fn(async(uid,d)=>db.runTransaction(async tx=>{const ref=R().doc(String(d.id)),s=await tx.get(ref);
  if(!s.exists)throw'Game not found';const r=s.data();if(!r.players.includes(uid))throw'Not your game';
  const now=Date.now(),p=C.flag(r,now);if(!p)throw'Not out of time';tx.update(ref,p);return{now}}));
// Rematch: when both players ask, the server creates the new game with colours swapped.
exports.chessRematch=fn(async(uid,d)=>db.runTransaction(async tx=>{const ref=R().doc(String(d.id)),s=await tx.get(ref);
  if(!s.exists)throw'Game not found';const r=s.data();if(!r.players.includes(uid)||r.status!=='done')throw'No finished game';
  const now=Date.now();if(r.next)return{id:r.next,now};const rm={...(r.rm||{}),[uid]:true};
  if(r.players.every(p=>rm[p])){const nr=R().doc();tx.set(nr,C.rematch(r,now));tx.update(ref,{rm,next:nr.id})}else tx.update(ref,{rm});return{now}}));
// Housekeeping: finish games whose clock ran out while nobody was connected; drop stale waiting rooms.
exports.chessSweep=onSchedule({schedule:'every 2 minutes',region:REGION},async()=>{const now=Date.now();
  const q=await R().where('status','==','active').where('dl','<',now).limit(50).get();
  for(const d of q.docs)await db.runTransaction(async tx=>{const s=await tx.get(d.ref),p=s.exists&&C.flag(s.data(),now);if(p)tx.update(d.ref,p)});
  const old=await R().where('status','==','waiting').where('ts','<',now-600000).limit(100).get();await Promise.all(old.docs.map(d=>d.ref.delete()))});
