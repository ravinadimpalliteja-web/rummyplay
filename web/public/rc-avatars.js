/* Ambaro avatars: six people and six animals, original drawings (shared by the app and the game pages).
   window.rcAvatars.list           -> [{id, name, kind}]
   window.rcAvatars.svg(id, size)  -> SVG markup for that avatar (a round badge)
   window.rcAvatars.mine()         -> this player's avatar id (picked at random the first time)
   window.rcAvatars.setMine(id)    -> save a new choice (fires the "rc-avatar" event)
   Avatar ids are short and stable ("p0".."p5" people, "a0".."a5" animals), so rooms can pass them between players. */
(function () {
  'use strict';

var PEOPLE=[
 {n:"Raja",g:"Male",bg:"#7a1f2b",skin:"#d9a574",shirt:"#e9b73c",hair:"short",extra:["mus"]},
 {n:"Veer",g:"Male",bg:"#1f6b4a",skin:"#c68a5a",shirt:"#f2f2f2",hair:"turban",extra:["beard"]},
 {n:"Kabir",g:"Male",bg:"#2a4f8f",skin:"#e2b48a",shirt:"#e0561b",hair:"curly",extra:["glasses"]},
 {n:"Meera",g:"Female",bg:"#8b2f6b",skin:"#d9a574",shirt:"#2fb36a",hair:"long",extra:["bindi","ear"]},
 {n:"Ananya",g:"Female",bg:"#b8862b",skin:"#c68a5a",shirt:"#7a1f2b",hair:"bun",extra:["bindi","flower","ear"]},
 {n:"Tara",g:"Female",bg:"#1f7a8c",skin:"#e8bf98",shirt:"#f5c542",hair:"bob",extra:["hoop"]}
];
function person(a,s,uid){
  const H="#2a1a12",back={long:'<path d="M26 50Q24 18 50 18Q76 18 74 50L77 86Q50 94 23 86Z" fill="'+H+'"/>',bob:'<path d="M27 50Q26 20 50 20Q74 20 73 50L73 68Q50 72 27 68Z" fill="'+H+'"/>',bun:'<circle cx="50" cy="19" r="10" fill="'+H+'"/>'}[a.hair]||"";
  const front={
    short:'<path d="M29 46Q28 21 50 21Q72 21 71 46Q67 31 50 31Q34 31 29 46Z" fill="'+H+'"/>',
    turban:'<path d="M27 42Q28 14 50 14Q73 14 73 42Q61 30 50 34Q39 30 27 42Z" fill="#f28c28"/><path d="M33 30Q50 18 68 30" stroke="#c9601a" stroke-width="2.5" fill="none"/><circle cx="50" cy="27" r="3.2" fill="#e9b73c" stroke="#7a1f2b" stroke-width="1"/>',
    curly:[[32,36],[38,28],[46,24],[54,24],[62,28],[68,36],[50,30],[41,33],[59,33]].map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="7" fill="'+H+'"/>').join(""),
    long:'<path d="M30 44Q33 23 52 23Q67 25 70 44Q61 31 48 33Q38 35 30 44Z" fill="'+H+'"/>',
    bun:'<path d="M29 46Q29 24 50 24Q71 24 71 46Q66 33 50 33Q34 33 29 46Z" fill="'+H+'"/>',
    bob:'<path d="M29 44Q29 23 50 23Q71 23 71 44L71 40Q50 30 29 40Z" fill="'+H+'"/><path d="M30 40Q50 31 70 40L70 36Q50 26 30 36Z" fill="'+H+'"/>'
  }[a.hair];
  const ex={
    mus:'<path d="M42 57Q50 53 58 57Q54 59.5 50 58Q46 59.5 42 57Z" fill="'+H+'"/>',
    beard:'<path d="M30 50Q31 74 50 76Q69 74 70 50Q65 63 50 63Q35 63 30 50Z" fill="'+H+'"/><path d="M42 57Q50 54 58 57" stroke="'+H+'" stroke-width="3" fill="none" stroke-linecap="round"/>',
    glasses:'<g fill="none" stroke="#1a1a1a" stroke-width="1.8"><circle cx="42" cy="48" r="6"/><circle cx="58" cy="48" r="6"/><path d="M48 48h4"/></g>',
    bindi:'<circle cx="50" cy="39" r="1.8" fill="#d62828"/>',
    ear:'<circle cx="30" cy="58" r="2.6" fill="#f5c542"/><circle cx="70" cy="58" r="2.6" fill="#f5c542"/>',
    hoop:'<circle cx="30" cy="59" r="3.5" fill="none" stroke="#f5c542" stroke-width="1.6"/><circle cx="70" cy="59" r="3.5" fill="none" stroke="#f5c542" stroke-width="1.6"/>',
    flower:'<g fill="#ffb703"><circle cx="61" cy="17" r="2.6"/><circle cx="64" cy="20" r="2.6"/><circle cx="60" cy="21" r="2.6"/></g><circle cx="61.6" cy="19.4" r="1.4" fill="#fb5607"/>'
  };
  return '<svg width="'+s+'" height="'+s+'" viewBox="0 0 100 100" role="img" aria-label="'+a.n+'"><defs><clipPath id="c'+a.n+s+'"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#c'+a.n+s+')">'+
   '<rect width="100" height="100" fill="'+a.bg+'"/><circle cx="50" cy="40" r="34" fill="#fff" opacity=".08"/>'+back+
   '<path d="M14 100Q18 74 50 72Q82 74 86 100Z" fill="'+a.shirt+'"/><path d="M42 72L50 82L58 72" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="2"/>'+
   '<rect x="43" y="62" width="14" height="12" rx="4" fill="'+a.skin+'" style="filter:brightness(.9)"/>'+
   '<circle cx="30" cy="50" r="4.5" fill="'+a.skin+'"/><circle cx="70" cy="50" r="4.5" fill="'+a.skin+'"/>'+
   '<ellipse cx="50" cy="48" rx="20" ry="22" fill="'+a.skin+'"/>'+front+
   '<path d="M38 42.5Q42 40.5 46 42.5M54 42.5Q58 40.5 62 42.5" stroke="#2a1a12" stroke-width="1.6" fill="none" stroke-linecap="round"/>'+
   '<circle cx="42" cy="48" r="2.6" fill="#1a1a1a"/><circle cx="58" cy="48" r="2.6" fill="#1a1a1a"/><circle cx="42.8" cy="47.2" r=".8" fill="#fff"/><circle cx="58.8" cy="47.2" r=".8" fill="#fff"/>'+
   '<circle cx="37" cy="55" r="3.2" fill="#ff7a7a" opacity=".3"/><circle cx="63" cy="55" r="3.2" fill="#ff7a7a" opacity=".3"/>'+
   '<path d="M44 60Q50 65 56 60" stroke="#7a2e1e" stroke-width="1.8" fill="none" stroke-linecap="round"/>'+
   a.extra.map(e=>ex[e]).join("")+'</g></svg>';
}

var ANIMALS=[
 {n:"Gaja",g:"Elephant",bg:"#7a1f2b",d:()=>`
  <ellipse cx="24" cy="50" rx="17" ry="22" fill="#b9b2a8"/><ellipse cx="76" cy="50" rx="17" ry="22" fill="#b9b2a8"/>
  <ellipse cx="26" cy="51" rx="10" ry="14" fill="#e8a7b0"/><ellipse cx="74" cy="51" rx="10" ry="14" fill="#e8a7b0"/>
  <ellipse cx="50" cy="48" rx="22" ry="23" fill="#d8d1c7"/>
  <path d="M43 58Q40 80 50 88Q58 91 61 84Q53 82 56 60Z" fill="#d8d1c7"/><path d="M47 66h8M46 72h8M48 78h7" stroke="#b9b2a8" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M39 60Q35 66 38 70" stroke="#fffaf0" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M61 60Q65 66 62 70" stroke="#fffaf0" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <path d="M33 33Q50 18 67 33L62 39Q50 30 38 39Z" fill="#e9b73c" stroke="#a8741f" stroke-width="1"/><circle cx="50" cy="29" r="3.4" fill="#1fa35a" stroke="#fff6c8" stroke-width=".8"/>
  <circle cx="41" cy="47" r="2.8" fill="#1a1a1a"/><circle cx="59" cy="47" r="2.8" fill="#1a1a1a"/><circle cx="41.8" cy="46.2" r=".9" fill="#fff"/><circle cx="59.8" cy="46.2" r=".9" fill="#fff"/>
  <circle cx="35" cy="55" r="3.4" fill="#ff8a8a" opacity=".35"/><circle cx="65" cy="55" r="3.4" fill="#ff8a8a" opacity=".35"/>`},
 {n:"Sher",g:"Tiger",bg:"#1f6b4a",d:()=>`
  <circle cx="28" cy="28" r="10" fill="#f28c28"/><circle cx="72" cy="28" r="10" fill="#f28c28"/><circle cx="28" cy="29" r="5" fill="#fff1dc"/><circle cx="72" cy="29" r="5" fill="#fff1dc"/>
  <ellipse cx="50" cy="52" rx="28" ry="26" fill="#f28c28"/>
  <path d="M50 28v9M43 29l2 7M57 29l-2 7" stroke="#2a1a12" stroke-width="3" stroke-linecap="round"/>
  <path d="M22 48l9 3M22 56l9 0M78 48l-9 3M78 56l-9 0" stroke="#2a1a12" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="50" cy="64" rx="16" ry="12" fill="#fff4e0"/><ellipse cx="36" cy="58" rx="6" ry="5" fill="#fff4e0"/><ellipse cx="64" cy="58" rx="6" ry="5" fill="#fff4e0"/>
  <circle cx="40" cy="47" r="3.6" fill="#f7d34a"/><circle cx="60" cy="47" r="3.6" fill="#f7d34a"/><ellipse cx="40" cy="47" rx="1.3" ry="3" fill="#1a1a1a"/><ellipse cx="60" cy="47" rx="1.3" ry="3" fill="#1a1a1a"/>
  <path d="M45 58h10l-5 5z" fill="#c2455a"/><path d="M50 63v3M44 68Q50 72 56 68" stroke="#2a1a12" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <circle cx="42" cy="66" r=".9" fill="#2a1a12"/><circle cx="58" cy="66" r=".9" fill="#2a1a12"/>`},
 {n:"Mayur",g:"Peacock",bg:"#b8862b",d:()=>{let f="";for(let i=0;i<9;i++){const a=(-160+i*17.5)*Math.PI/180,x=50+38*Math.cos(a),y=62+38*Math.sin(a);f+=`<ellipse cx="${x}" cy="${y}" rx="8" ry="11" transform="rotate(${-70+i*17.5} ${x} ${y})" fill="#1f8a4c"/><circle cx="${x}" cy="${y}" r="4.6" fill="#1aa3a3"/><circle cx="${x}" cy="${y}" r="2.4" fill="#1e3fbf"/>`;}return f+`
  <path d="M38 100Q36 72 50 66Q64 72 62 100Z" fill="#1e5fbf"/>
  <ellipse cx="50" cy="50" rx="15" ry="17" fill="#1e5fbf"/>
  <path d="M50 33l-6-11M50 33v-13M50 33l6-11" stroke="#1e3fbf" stroke-width="1.5"/><circle cx="44" cy="21" r="2.6" fill="#1aa3a3"/><circle cx="50" cy="19" r="2.6" fill="#1aa3a3"/><circle cx="56" cy="21" r="2.6" fill="#1aa3a3"/>
  <path d="M38 46Q43 43 47 47Q43 50 38 46Z" fill="#fff"/><path d="M62 46Q57 43 53 47Q57 50 62 46Z" fill="#fff"/>
  <circle cx="44" cy="47" r="2.2" fill="#1a1a1a"/><circle cx="56" cy="47" r="2.2" fill="#1a1a1a"/>
  <path d="M46 54h8l-4 7z" fill="#f2b33c"/>`}},
 {n:"Ashwa",g:"Horse",bg:"#8b2f6b",d:()=>`
  <path d="M33 30l4-14 8 12zM67 30l-4-14-8 12z" fill="#8a5126"/>
  <ellipse cx="50" cy="52" rx="19" ry="27" fill="#a0632f"/>
  <path d="M33 34Q40 18 56 22Q48 26 52 34Q44 28 40 40Z" fill="#3a2214"/><path d="M62 26Q70 30 70 44" stroke="#3a2214" stroke-width="5" fill="none" stroke-linecap="round"/>
  <path d="M50 34Q47 52 50 64Q53 52 50 34Z" fill="#fff3e2"/>
  <ellipse cx="50" cy="70" rx="15" ry="11" fill="#c98a52"/>
  <ellipse cx="44" cy="70" rx="2" ry="3" fill="#3a2214"/><ellipse cx="56" cy="70" rx="2" ry="3" fill="#3a2214"/>
  <path d="M45 76Q50 79 55 76" stroke="#3a2214" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  <circle cx="40" cy="47" r="2.8" fill="#1a1a1a"/><circle cx="60" cy="47" r="2.8" fill="#1a1a1a"/><circle cx="40.8" cy="46.2" r=".9" fill="#fff"/><circle cx="60.8" cy="46.2" r=".9" fill="#fff"/>
  <path d="M20 96Q26 82 36 76M80 96Q74 82 64 76" stroke="#e9b73c" stroke-width="4" fill="none"/>`},
 {n:"Kapi",g:"Monkey",bg:"#1f7a8c",d:()=>`
  <circle cx="25" cy="50" r="10" fill="#7a4a2a"/><circle cx="75" cy="50" r="10" fill="#7a4a2a"/><circle cx="25" cy="50" r="5.5" fill="#e8c39a"/><circle cx="75" cy="50" r="5.5" fill="#e8c39a"/>
  <circle cx="50" cy="48" r="25" fill="#7a4a2a"/><path d="M42 24Q50 18 58 24Q52 22 50 28Q48 22 42 24Z" fill="#5a3218"/>
  <circle cx="42" cy="45" r="10" fill="#e8c39a"/><circle cx="58" cy="45" r="10" fill="#e8c39a"/><ellipse cx="50" cy="59" rx="17" ry="12" fill="#e8c39a"/>
  <circle cx="42" cy="45" r="3" fill="#1a1a1a"/><circle cx="58" cy="45" r="3" fill="#1a1a1a"/><circle cx="42.9" cy="44.1" r="1" fill="#fff"/><circle cx="58.9" cy="44.1" r="1" fill="#fff"/>
  <circle cx="47" cy="55" r="1.3" fill="#5a3218"/><circle cx="53" cy="55" r="1.3" fill="#5a3218"/>
  <path d="M41 60Q50 68 59 60" stroke="#5a3218" stroke-width="2" fill="none" stroke-linecap="round"/>`},
 {n:"Uluka",g:"Owl",bg:"#3d2391",d:()=>`
  <path d="M27 30l6 14 8-8zM73 30l-6 14-8-8z" fill="#6e4428"/>
  <ellipse cx="50" cy="58" rx="27" ry="30" fill="#8a5a3a"/>
  <ellipse cx="50" cy="76" rx="16" ry="14" fill="#e6c79a"/><path d="M42 72q3 3 6 0M52 72q3 3 6 0M47 80q3 3 6 0" stroke="#b08458" stroke-width="1.4" fill="none"/>
  <circle cx="39" cy="50" r="12" fill="#f3e2c0"/><circle cx="61" cy="50" r="12" fill="#f3e2c0"/>
  <circle cx="39" cy="50" r="7.5" fill="#f7c235"/><circle cx="61" cy="50" r="7.5" fill="#f7c235"/>
  <circle cx="39" cy="50" r="4.4" fill="#1a1a1a"/><circle cx="61" cy="50" r="4.4" fill="#1a1a1a"/><circle cx="40.4" cy="48.6" r="1.4" fill="#fff"/><circle cx="62.4" cy="48.6" r="1.4" fill="#fff"/>
  <path d="M46 58h8l-4 7z" fill="#f28c28"/>`}
];

  var seq = 0;
  function animal(a, s, uid) {
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 100 100" role="img" aria-label="' + a.g + '"><defs><clipPath id="' + uid + '"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#' + uid + ')"><rect width="100" height="100" fill="' + a.bg + '"/><circle cx="50" cy="40" r="34" fill="#fff" opacity=".08"/>' + a.d() + '</g></svg>';
  }
  var LIST = PEOPLE.map(function (a, i) { return { id: 'p' + i, name: a.n, kind: a.g === 'Male' ? 'male' : 'female' }; })
    .concat(ANIMALS.map(function (a, i) { return { id: 'a' + i, name: a.n, kind: 'animal', animal: a.g }; }));
  var KEY = 'rc-avatar';
  function valid(id) { return typeof id === 'string' && /^[pa][0-5]$/.test(id); }
  function svg(id, size) {
    size = size || 48;
    if (!valid(id)) id = 'a0';
    var uid = 'rcav' + (++seq);
    var i = +id[1];
    return id[0] === 'p' ? person(PEOPLE[i], size, uid) : animal(ANIMALS[i], size, uid);
  }
  function mine() {
    var v = null;
    try { v = window.localStorage.getItem(KEY); } catch (e) { /* storage off */ }
    if (valid(v)) return v;
    v = LIST[Math.floor(Math.random() * LIST.length)].id;
    try { window.localStorage.setItem(KEY, v); } catch (e) { /* storage off */ }
    return v;
  }
  function setMine(id) {
    if (!valid(id)) return;
    try { window.localStorage.setItem(KEY, id); } catch (e) { /* storage off */ }
    try { window.dispatchEvent(new CustomEvent('rc-avatar', { detail: id })); } catch (e) { /* old browser */ }
  }
  window.rcAvatars = { list: LIST, svg: svg, mine: mine, setMine: setMine, valid: valid };
})();
