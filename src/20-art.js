const paths={
  desk:'M3 4h18v13H3z M7 21h10 M12 17v4 M6 11h3l2-4 2 7 2-3h3',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  stats:'M4 20V10h4v10z M10 20V4h4v16z M16 20v-7h4v7z',
  prompt:'M3 4h18v16H3z M7 9l3 3-3 3 M13 15h4',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9 9a3 3 0 1 1 4.6 2.5C12.4 12.2 12 13 12 14 M12 17h.01',
  cloud:'M7 18H6a4 4 0 0 1-1-7.9A7 7 0 0 1 18.5 9a4.6 4.6 0 0 1 .6 9h-1 M9 15l2 2 4-5',
  play:'M6 4l13 8-13 8z',pause:'M7 5v14 M17 5v14',fast:'M3 5l8 7-8 7z M13 5l8 7-8 7z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  rewind:'M3 11a9 9 0 1 1 3 7 M3 5v6h6 M12 7v5l3 2',
  battery:'M2 6h17v12H2z M22 10v4 M6 10v4 M10 10v4 M14 10v4',
  more:'M5 12h.01 M12 12h.01 M19 12h.01',
  down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',right:'M9 6l6 6-6 6',
  arrow:'M4 12h16 M14 6l6 6-6 6',back:'M20 12H4 M10 6l-6 6 6 6',
  pulse:'M2 12h5l3-8 4 16 3-8h5',info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v5 M12 7h.01',
  overview:'M9 3h6v5H9z M2 16h6v5H2z M16 16h6v5h-6z M12 8v4 M5 16v-4h14v4',
  logs:'M4 3h16v18H4z M8 8h8 M8 12h8 M8 16h5',
  traces:'M4 3v13q0 2 2 2h3 M4 7h5 M9 4h9v6H9z M9 15h12v6H9z',
  jvm:'M5 5h14v14H5z M9 9h6v6H9z M9 2v3 M15 2v3 M9 19v3 M15 19v3 M2 9h3 M2 15h3 M19 9h3 M19 15h3',
  db:'M4 6a8 3 0 1 1 16 0 8 3 0 1 1-16 0 M4 6v12c0 4 16 4 16 0V6 M4 12c0 4 16 4 16 0',
  cache:'M13 2L4 14h7l-1 8 10-13h-8z',
  mq:'M4 4h14v4H4z M6 10h14v4H6z M4 16h14v4H4z',
  pods:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7 5l10 5',
  note:'M6 3h14v18H6z M3 7h5 M3 12h5 M3 17h5 M11 8h5 M11 12h5',
  pin:'M9 3h6l-1 2v5l4 4v1H6v-1l4-4V5z M12 15v6',
  check:'M4 12l5 5L20 6',verified:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-5',
  plus:'M5 12h14 M12 5v14',close:'M6 6l12 12 M6 18L18 6',
  bulb:'M9 17q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4z M10 21h4',
  tools:'M14 6a5 5 0 0 0-5 6l-6 6 3 3 6-6a5 5 0 0 0 6-6l-3 3-3-3z M4 3l4 4 M16 16l5 5',
  alert:'M12 3L2 21h20z M12 10v4 M12 17h.01',bell:'M5 9a7 7 0 1 1 14 0v5l2 3H3l2-3z M10 21h4',
  target:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 12l8-8',
  search:'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0 M15 15l6 6',
  link:'M10 8l2-2c6-6 12 0 6 6l-2 2 M8 10l-2 2c-6 6 0 12 6 6l2-2 M8 16l8-8',
  download:'M12 3v12 M7 10l5 5 5-5 M4 15v6h16v-6',
  upload:'M12 15V3 M7 8l5-5 5 5 M4 15v6h16v-6',
  server:'M3 4h18v6H3z M3 14h18v6H3z M7 7h.1 M7 17h.1',
  eye:'M2 12q10-15 20 0-10 15-20 0 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  flag:'M5 22V4q4-3 8-1t7 0v10q-3 2-7 0t-8 1',
  bolt:'M4 7h16 M4 17h16 M8 4v6 M16 14v6',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21q0-7 8-7t8 7'
};
function icon(name,size=17){
  return '<svg class="ic ic-'+name+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" aria-hidden="true" fill="'+(['play'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(name==='more'?4:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paths[name]||paths.info)+'"/></svg>';
}
const brandArt='<svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true"><g fill="#63e5c4"><path d="M1 7l11 3v3L1 16zm34 0-11 3v3l11 3zM18 1l6 6H12z"/><path d="M13 15h10l1 6-12 3zm-2 12 14-4 1 7H10z"/><path d="M6 32h24v2H6z"/></g><path fill="#fff" d="M15 9h6v4h-6z"/></svg>';
// 原创的夜航信标。全部为内联矢量几何，不加载字体、图片或远端资源。
function beaconArt(){
  return `<svg class="beacon" viewBox="0 0 360 152" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="1" y2=".7"><stop stop-color="#112c40"/><stop offset=".62" stop-color="#17445b"/><stop offset="1" stop-color="#24657a"/></linearGradient>
      <linearGradient id="ray"><stop stop-color="#78fbe8" stop-opacity="0"/><stop offset="1" stop-color="#a0fff1" stop-opacity=".68"/></linearGradient>
      <linearGradient id="sea" x2=".1" y2="1"><stop stop-color="#23818a"/><stop offset="1" stop-color="#123b52"/></linearGradient>
    </defs>
    <path fill="url(#sky)" d="M0 0h360v152H0z"/>
    <circle cx="311" cy="55" r="33" fill="#a3edd9" opacity=".075"/>
    <circle cx="311" cy="55" r="22" fill="#a3edd9" opacity=".09"/>
    <g fill="#b2f2ef"><circle cx="251" cy="20" r="1.1"/><circle cx="282" cy="66" r="1.2"/><circle cx="341" cy="24" r=".9"/><circle cx="198" cy="33" r="1"/><circle cx="222" cy="81" r=".8"/><circle cx="265" cy="43" r=".7"/></g>
    <path fill="url(#ray)" d="M167 20l141 33v5L167 70z"/>
    <path fill="#247080" d="M152 116l72-16 15 4 39-15 12 4 52-18 18 3v74H130z"/>
    <path fill="#174b61" d="M180 117l40-14 11 5 25-5 7 2 28-8 41 4 28-9v53H174z"/>
    <path fill="url(#sea)" d="M0 115h360v37H0z"/>
    <g fill="none" stroke-linecap="round"><path stroke="#53b8bb" opacity=".52" d="M172 118h105m-44 3h42m-8 3h22m-67 7h36m14 5h12m-43 5h25"/><path stroke="#8ce9d7" d="M283 117h14m-19 4h9m-38 7h16m72-9h23"/></g>
    <path fill="#112f42" d="M310 101l18-1 12 7 20 3v19l-42-1-24-7-18-3 19-9z"/>
    <path fill="#0d293d" d="M254 150l20-12 30-6 12-9 20-5 24 4v30z"/>
    <path fill="#ecf5e8" d="M305 66h12l6 40h-24z"/>
    <path fill="#338797" d="M304 74h14l1 8h-16zm-2 16h18l2 8h-21z"/>
    <path fill="#1b465d" opacity=".56" d="M312 65h5l6 41h-10z"/>
    <path fill="#0c2a3c" d="M302 49l9-7 9 7zm0 13h18v5h-18zm2-12h14v11h-14z M310 38h2v6h-2zM297 105h28v4h-28z"/>
    <path fill="#feebb4" d="M306 51h9v8h-9z"/>
    <path fill="none" stroke="#102e43" stroke-width="1.4" d="M301 62v-4h20v4m-10-11v10"/>
    <g fill="none" stroke="#9fe3de" opacity=".85" stroke-width="1.2" stroke-linecap="round"><path d="M250 76q4-2 7 1 1-4 5-5m-29-4q3-1 6 1 2-3 5-3"/></g>
    <path fill="#122e43" d="M0 125l70 8 70-7 55 14 47 12H0z"/>
  </svg>`;
}
