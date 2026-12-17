import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate as judge} from '../scoring.js'

// These tests isolate equivalence. Prompt fit is tested in relevance.test.js.
const evaluate=(question,answers,options)=>judge(question,answers,{...options,relevance:async(_,entries)=>entries.map(()=>true)})

const q='Apa yang selalu kamu cek sudah dibawa sebelum keluar rumah?'
async function checkPair(a,b,expect){
  const {reasons}=await evaluate(q,[a,b])
  assert.deepEqual(reasons,[expect,expect],a+' / '+b)
}
test('everyday slang, synonyms, translations and common spelling mistakes',async()=>{
  for(const group of [
    ['HP','handphone','hape','ponsel','henpon','hpku','smartphone','hand phone','hndphone','handphoen','handpone','handphon'],
    ['ojol','ojek online','ojek onlen','ojek onilne'],['motor','sepeda motor','motorcycle'],
    ['nasi goreng','nasgor','nasi groeng','nasi gorengg','nasigorng'],['es teh','teh dingin','iced tea'],
    ['dompet','dompett','dopmet','wallet'],['kunci','kuncii'],['laptop','lapotp'],['telor','telur','egg'],
    ['mati lampu','listrik padam','listrik mati'],['bubur ayam','bubur ayamm'],['WA','WhatsApp','watsap'],
    ['pulang kampung','mudik'],['bekerja','kerja'],['kamar kos','kamar kost'],['mi ayam','mie ayam'],
    ['main HP','main handphone','main hape'],['gorengan','gorengna'],['ojek daring','ojol'],['petugas parkir','tukang parkir','jukir']
  ])for(const variant of group.slice(1))await checkPair(group[0],variant,'match')
})
test('separate distinct short words, variants, brands, and similar local items',async()=>{
  for(const [a,b] of [
    ['tahu','tabu'],['soto','foto'],['soto','sate'],['tas','gas'],['HP','HPL'],['mobil','motor'],['kelapa','kepala'],
    ['susu','susu cokelat'],['ayam','ayam geprek'],['nasi','nasi goreng'],['bubur','bubur ayam'],
    ['mi goreng','nasi goreng'],['kopi','kopi susu'],['es teh','teh panas'],['motor','sepeda'],['Gojek','Grab'],
    ['kerupuk','keripik'],['kunci rumah','kunci motor'],['HP','charger HP'],['piring','pisang'],['kamar','kamus']
  ])await checkPair(a,b,'unique')
})
test('respect typo matches and timeouts even with inconsistent model IDs',async()=>{
 const {reasons}=await evaluate(q,['HP','handphoen','ponsel','','dompet'],{ai:async()=>[1,2,3,4,4]})
 assert.deepEqual(reasons,['match','match','match','timeout','unique'])
})

test('local AI judges an unfamiliar Indonesian synonym while rules handle known terms',async()=>{
  let calls=0
  const compare=async(_,pairs)=>{
    calls++
    return pairs.map(([a,b])=>[a,b].every(s=>s.endsWith('koran')))
  }
  const result=await evaluate(q,['tukang koran','penjual koran','dompet',''],{compare})
  assert.equal(result.mode,'device')
  assert.equal(calls,1)
  assert.deepEqual(result.reasons,['match','match','unique','timeout'])
  assert.deepEqual((await evaluate(q,['HP','handphone','handphoen','dompet'],{compare})).reasons,['match','match','match','unique'])
  assert.equal(calls,1)
})
test('a confident but wrong model cannot override known different items or merge subsets',async()=>{
  const compare=async(_,pairs)=>pairs.map(()=>true)
  for(const items of [['nasi','nasi goreng'],['ayam','ayam geprek'],['tas','dompet'],['HP','charger HP'],['foto','soto'],['mobil','motor'],['susu','susu stroberi'],['ayam goreng','ayam bakar']]){
    assert.deepEqual((await evaluate(q,items,{compare})).reasons,['unique','unique'],items.join(' / '))
  }
})
test('no fabricated model matches on errors or malformed outputs',async()=>{
  for(const compare of [async()=>['true'],async()=>{throw Error('offline')},async()=>[]]){
    const result=await evaluate(q,['topi hijau','mangga manis'],{compare})
    assert.deepEqual(result.reasons,['unique','unique'])
    assert.equal(result.mode,'fallback')
  }
})

test('transport phrases and real words one letter apart',async()=>{
  for(const [a,b] of [
    ['naik motor','mengendarai sepeda motor'],['naik mobil','mengendarai mobil'],
    ['pesan ojol','pesen ojek online'],['naik angkutan kota','naik angkot']
  ])await checkPair(a,b,'match')
  for(const [a,b] of [
    ['lapangan','layangan'],['keset','kaset'],['keranjang','kerajinan'],['keripik','kerupuk'],
    ['susu','susu kedelai'],['naik motor','naik mobil'],['lapangan','lapangan bola']
  ])await checkPair(a,b,'unique')
})
