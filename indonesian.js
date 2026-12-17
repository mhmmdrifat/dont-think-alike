import questions from './questions.json' with {type:'json'}

import {normalize} from './round.js'
export {normalize}
export const groups = [
  ['HP','ponsel','handphone','hape','henpon','hapenya','gawai seluler','telpon genggam','telepon genggam','telepon seluler','hpku','hp saya','hape saya','smartphone','smart phone','ponsel pintar','cell phone','mobile phone','phone','handpon','henfon'],
  ['main HP','main hape','main handphone','main ponsel','mainan hp','maen hp','main hp aja'],
  ['cek HP','cek hape','cek handphone','cek ponsel','lihat hp','liat hp'],
  ['charger','casan','charger hp','cas hp','pengisi daya','pengecas','cesan','cassan','carjer','charger handphone','phone charger'],
  ['power bank','pauerbank','pengisi daya portabel'],['laptop','notebook komputer'],['komputer','computer','pc'],
  ['WA','whatsapp','watsap','whatsap','wasap','wa messenger'],['ig','instagram'],['fb','facebook'],['youtube','yt'],
  ['pulsa','kredit telepon'],['paket data','kuota','kuota internet','paket internet','data seluler'],
  ['mati lampu','mati listrik','listrik padam','listrik mati','pemadaman listrik','power outage','blackout'],
  ['sinyal jelek','sinyal buruk','sinyal lemot','koneksi jelek','sinyal lemah','sinyal gak bagus'],
  ['baterai habis','batre habis','baterai abis','batere abis','batre abis','lowbat','lowbatt','low battery'],
  ['ojol','ojek online','ojek onlen','ojek daring','ojek aplikasi'],['naik ojol','naik ojek online','pake ojol','pakai ojek online'],
  ['pesan ojol','pesen ojol','order ojol','pesan ojek online','pesen ojek online','order ojek online'],
  ['naik motor','naik sepeda motor','mengendarai sepeda motor','mengendarai motor','bawa motor','pakai motor','pake motor','naek motor','motoran'],
  ['naik mobil','mengendarai mobil','nyetir mobil','bawa mobil','pakai mobil','pake mobil','naek mobil'],
  ['naik angkot','naik angkutan kota','naek angkot'],['naik sepeda','mengendarai sepeda','sepedaan','gowes'],
  ['motor','motorcycle','sepeda motor','motorbike'],['mobil','car'],['sepeda','bike','bicycle','sepedah'],
  ['mobil online','taksi online','taxi online','taksol'],['angkot','angkutan kota'],['bus','bis'],
  ['kereta api','kereta','train'],['KRL','commuter line','kereta listrik','kereta rel listrik'],
  ['bensin','petrol','gasoline'],['helm','helmet'],['jas hujan','mantel hujan','raincoat'],['payung','umbrella'],
  ['dompet','wallet'],['kunci','keys','key'],['kunci motor','kunci sepeda motor'],['tas','bag'],['sepatu','shoes'],
  ['sandal','sendal','sandals'],['kacamata','eyeglasses'],['jam tangan','arloji','watch'],['uang','duit','money'],
  ['uang tunai','cash','uang cash','duit tunai'],['ktp','kartu tanda penduduk'],['sim','surat izin mengemudi'],
  ['rumah','home','house'],['kos','kost','kosan','kostan','indekos'],['kamar kos','kamar kost','kamar kosan','kamar kostan'],
  ['kulkas','lemari es','fridge','refrigerator'],['kipas angin','kipas','fan'],['tv','televisi','television'],
  ['lampu senter','senter','flashlight'],['tisu','tissue'],['pulpen','bolpoin','bolpen','pena','pen'],
  ['struk','setruk','struk belanja','bon belanja','receipt'],['remote','remot','remote control'],
  ['makanan ringan','snack','cemilan','camilan','kudapan'],['warteg','warung tegal'],['burjo','bubur kacang ijo','bubur kacang hijau'],
  ['martabak manis','terang bulan','martabak bangka'],['bakwan','bala bala','bakwan sayur','ote ote'],
  ['bakso','baso','meatball','meatballs'],['mi ayam','mie ayam','chicken noodles'],
  ['mi instan','mie instan','instant noodles','mie instant'],['mi goreng','mie goreng','migor','fried noodles'],
  ['nasi goreng','nasgor','fried rice'],['nasi','rice'],['nasi padang','naspad'],['nasi kuning','naskun'],
  ['ayam','chicken'],['ayam goreng','fried chicken','ayam fried chicken'],['telur','telor','egg','eggs'],
  ['tempe','tempeh'],['tahu','tofu'],['cabai','cabe','chili','chilli'],['sambal','sambel'],['saus','saos'],
  ['sayur','sayuran','vegetables'],['pisang','banana','bannana'],['indomie','indomei'],['cokelat','coklat','chocolate','choclate'],
  ['es krim','ice cream'],['keju','cheese'],['mentega','butter'],['apel','apple'],['yogurt','yoghurt'],['roti','bread'],
  ['susu','milk'],['susu cokelat','susu coklat','chocolate milk'],['kopi','coffee'],['teh','tea'],
  ['air putih','water','air minum'],['es teh','teh dingin','iced tea'],['es teh manis','teh manis dingin','sweet iced tea'],
  ['es jeruk','jeruk dingin'],['es kelapa muda','es degan'],['kopi susu','milk coffee'],
  ['kucing','cat','meong'],['anjing','dog'],['ikan','fish'],['cicak','cecak'],['kecoa','kecoak','cockroach'],
  ['rapat','meeting','miting'],['kantor','office'],['pekerjaan','kerjaan','job'],['bekerja','kerja','work'],
  ['tukang parkir','petugas parkir','jukir','juru parkir'],['atasan','bos','boss'],['satpam','security','petugas keamanan','sekuriti'],['rekan kerja','teman kerja','temen kantor','teman kantor'],
  ['macet','kemacetan','kena macet','jalan macet','macet di jalan','terjebak macet','traffic jam','stuck in traffic'],
  ['kesiangan','bangun kesiangan','telat bangun','bangun telat','overslept'],['telat','terlambat','late'],
  ['lembur','kerja lembur','overtime'],['otw','on the way','dalam perjalanan','lagi di jalan','sedang di jalan'],
  ['mudik','pulang kampung','pulkam'],['bukber','buka bersama','buka puasa bersama'],
  ['lebaran','idul fitri','eid al fitr'],['hujan','ujan','rain'],['nyapu','menyapu','sapu lantai','menyapu lantai'],
  ['cuci baju','mencuci baju','cuci pakaian','nyuci baju','mencuci pakaian'],['nyetrika','setrika baju','menyetrika'],
  ['ngopi','minum kopi','minum coffee'],['ngobrol','mengobrol','ngobrol bareng'],['nyanyi','bernyanyi'],
  ['swafoto','selfie'],['jempol','👍','thumbs up'],['doa','🙏'],['hati','❤️','love','heart'],
  ['lapangan'],['lapangan bola'],['kaset'],['kerajinan'],['keranjang'],['kambing'],['sapi'],['susu kedelai'],['laptop kantor'],
  ['gorengan'],['kelapa'],['kepala'],['piring'],['foto'],['soto'],['sate'],['kerupuk'],['keripik'],
  ['ayam bakar'],['ayam rebus'],['ayam penyet'],['jam'],['kambing'],['kuda'],['uang receh','uang koin','uang logam'],
  ['kartu uang elektronik','kartu emoney','kartu e money'],['mie','mi','noodles'],['buah','buah buahan','fruit'],
  ['bakso goreng','basreng'],['bubur ayam','burayam','chicken porridge'],['nasi uduk'],['ayam geprek'],['bubur'],['teh panas'],['jaket'],['paket'],['Gojek'],['Grab']
]
const aliases=new Map()
const display=new Map()
for(const group of groups){
  const key=normalize(group[0])
  display.set(key,group[0])
  for(const term of group)aliases.set(normalize(term),key)
}
for(const row of questions){
  for(const term of row.examples){
    const key=normalize(term)
    if(!aliases.has(key)){aliases.set(key,key);display.set(key,term)}
  }
}

// One insertion/deletion or adjacent swap. Substitutions go to the semantic judge.
function edit(a,b){
  if(Math.abs(a.length-b.length)>1)return false
  if(a.length>b.length)return edit(b,a)
  let i=0
  while(i<a.length&&a[i]===b[i])i++
  if(a.length!==b.length)return a.slice(i)===b.slice(i+1)
  if(a[i]===b[i+1]&&a[i+1]===b[i])return a.slice(i+2)===b.slice(i+2)
  // Avoid blindly substituting letters in unrelated real words.
  return false
}
export function canonical(text){
  const raw=normalize(text)
  return spellingKey(raw,aliases)
}
export function spellingKey(raw,terms){
  if(terms.has(raw))return terms.get(raw)
  if(raw.length<5||!/^[a-z]+$/.test(raw))return raw
  let best
  for(const [term,key] of terms){
    if(term.length<5||!edit(raw,term))continue
    if(best&&best!==key)return raw
    best=key
  }
  return best??raw
}
export function known(key){return display.has(key)}
export function label(key){return display.get(key)}
