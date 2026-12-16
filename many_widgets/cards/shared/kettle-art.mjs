import {svg,css} from 'lit'

const body='M111 56 Q110 68 101 92 Q79 150 98 174 Q107 186 160 186 Q213 186 222 174 Q241 150 219 92 Q210 68 209 56Z'
const handle='M207 63 C269 45 280 72 258 115 Q246 141 222 151'
const wave='M-50 0 q20 -5 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 v125 h-440Z'

export function kettleArt(temperature,unit,level){
  const surface=level==null?104:178-104*Math.min(1,level)
  return svg`<svg class="kettle" viewBox="0 0 320 214" aria-hidden="true">
    <defs>
      <linearGradient id="glass">
        <stop stop-color="#6b8491" stop-opacity=".63"/><stop offset=".09" stop-color="#ebfbff" stop-opacity=".86"/>
        <stop offset=".23" stop-color="#f8ffff" stop-opacity=".64"/><stop offset=".5" stop-color="#e5f4fb" stop-opacity=".35"/>
        <stop offset=".82" stop-color="#e8f5fb" stop-opacity=".65"/><stop offset="1" stop-color="#8296a0" stop-opacity=".72"/>
      </linearGradient>
      <linearGradient id="metal">
        <stop stop-color="#754225"/><stop offset=".05" stop-color="#c18159"/><stop offset=".18" stop-color="#ffdab1"/>
        <stop offset=".32" stop-color="#ffedcf"/><stop offset=".53" stop-color="#e4a77a"/><stop offset=".8" stop-color="#ac5c36"/>
        <stop offset=".92" stop-color="#f3b581"/><stop offset="1" stop-color="#77391e"/>
      </linearGradient>
      <linearGradient id="ink" x2=".16" y2="1">
        <stop stop-color="#5a626b"/><stop offset=".24" stop-color="#303843"/><stop offset=".8" stop-color="#101720"/><stop offset="1" stop-color="#333b43"/>
      </linearGradient>
      <linearGradient id="water" x2="0" y2="1">
        <stop stop-color="var(--aqua)"/><stop offset="1" stop-color="var(--deep)"/>
      </linearGradient>
      <radialGradient id="shine"><stop stop-color="#fff" stop-opacity=".46"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="shadow"><stop stop-color="#1b1622" stop-opacity=".35"/><stop offset="1" stop-color="#1b1622" stop-opacity="0"/></radialGradient>
      <clipPath id="bowl"><path d=${body}/></clipPath>
      <clipPath id="liquid"><rect x="88" y=${surface+2} width="145" height="110"/></clipPath>
    </defs>
    <ellipse cx="161" cy="197" rx="114" ry="11" fill="url(#shadow)"/>
    <g class="vapour" fill="none" stroke="var(--mist)" stroke-linecap="round">
      ${[0,1,2].map(i=>svg`<path style=${'--delay:'+(-i*1.16)+'s'} stroke-width=${i===1?3:2}
        d=${'M'+(45+i*10)+' 47 q-9 -8 0 -18 t-1 -19'}/>`)}
    </g>
    <g fill="none" stroke-linecap="round">
      <path d=${handle} stroke="#141921" stroke-width="19"/>
      <path d=${handle} stroke="url(#ink)" stroke-width="16"/>
      <path d="M225 55 C255 48 271 55 268 78" stroke="#fff" opacity=".27" stroke-width="2.4"/>
      <path d="M262 100 l-5 -2" stroke="#da9e74" stroke-width="12"/>
    </g>
    <path d="M112 63 Q87 49 48 52 L63 61 Q72 88 95 113 L111 104Z" fill="url(#glass)" stroke="#81959d" stroke-width="1.8"/>
    <path d="M56 54 Q83 52 106 64 Q74 64 56 54" fill="url(#ink)"/>
    <path d="M67 64 L91 100 Q78 74 78 66Z" fill="#fff" opacity=".68"/>
    <path d=${body} fill="url(#glass)" stroke="#8d9ba4" stroke-width="2"/>
    <g clip-path="url(#bowl)">
      <ellipse cx="155" cy="64" rx="65" ry="9" fill="#42454a" opacity=".17"/>
      <g opacity=${level===null?0:1} class="fill" style=${"transform:translateY("+surface+"px)"}>
        <path class="wave rear" d=${wave} fill="var(--deep)" opacity=".56"/>
        <path class="wave" d=${wave} fill="url(#water)" stroke="#fff" stroke-opacity=".78" stroke-width="1.7"/>
      </g>
      <ellipse cx="151" cy="130" rx="78" ry="49" fill="url(#shine)"/>
      <g clip-path="url(#liquid)" class="bubbles" visibility=${level===null?"hidden":"visible"}>
        ${Array.from({length:26},(_,i)=>svg`<circle cx=${104+i*37%112} cy="178" r=${1.1+i%5*.53}
          fill="#fff" fill-opacity=".29" stroke="#fff" stroke-width=".8"
          style=${'--delay:-'+(i*.83)+'s;--speed:'+(1.5+(i%7)*.21)+'s;--drift:'+((i%3-1)*7)+'px'}/>`)}
      </g>
      <path d="M123 67 C103 131 93 161 117 176 C100 144 123 99 131 67Z" fill="white" opacity=".61"/>
      <path d="M114 81 Q91 147 104 160" fill="none" stroke="white" stroke-width="2" opacity=".74"/>
      <path d="M194 67 Q225 146 207 174 Q237 162 202 66Z" fill="#fff" opacity=".43"/>
      <g stroke="#223343" opacity=".45" stroke-width="1.25" stroke-linecap="round">
        ${Array.from({length:7},(_,i)=>svg`<path d=${'M'+(200+Math.min(i*2,8))+' '+(85+i*10)+'h'+(i%3===0?8:4)}/>`)}
      </g>
      <ellipse cx="160" cy="180" rx="70" ry="10" fill="var(--deep)" opacity=".7"/>
    </g>
    <path d="M111 51 Q113 40 145 38 H175 Q207 40 209 51Z" fill="url(#ink)"/>
    <rect x="147" y="31" width="26" height="10" rx="5" fill="url(#metal)"/>
    <rect x="106" y="49" width="108" height="13" rx="6" fill="url(#ink)"/>
    <rect x="107" y="56" width="106" height="5" rx="2.5" fill="url(#metal)"/>
    <path d="M96 170 Q160 177 224 170 L222 183 Q220 192 160 192 Q100 192 98 183Z" fill="url(#metal)"/>
    <rect x="91" y="186" width="138" height="12" rx="6" fill="url(#ink)"/>
    <path class="led" d="M106 189 H214" stroke="var(--deep)" stroke-width="2.6" stroke-linecap="round"/>
    ${level!==undefined?svg`<rect x="106" y="108" width="106" height="45" rx="14" fill="#ffffff" opacity=".58"/>`:''}
    <text x="159" y="143" text-anchor="middle" fill="#142936" font-weight="680" font-size=${temperature.length>3?29:36}
      letter-spacing="-1.5">${temperature}<tspan font-size="16" dx="2" dy="-12" letter-spacing="-.5">${unit}</tspan></text>
  </svg>`
}

export const artStyles=css`
  .kettle {width:100%;height:100%;display:block;overflow:visible}
  @media(prefers-reduced-motion:no-preference){.fill {transition:transform 1s ease}}
  .wave {animation:flow 7s linear infinite}
  .rear {animation-direction:reverse;animation-duration:5.2s}
  .vapour,.bubbles,.led {opacity:0;transition:opacity .7s}
  .heating .vapour,.warm .vapour,.cooling.hot .vapour,.heating .led,.warm .led {opacity:1}
  .heating .wave {animation-duration:3.4s}
  .heating .rear {animation-duration:2.4s}
  .heating .bubbles {opacity:.85}
  .warm .bubbles {opacity:.3}
  .vapour path {animation:steam 3.5s ease-in-out var(--delay) infinite}
  .warm .vapour,.cooling.hot .vapour {opacity:.48}
  .warm .vapour path,.cooling .vapour path {animation-duration:5s}
  .bubbles circle {animation:rise var(--speed) ease-in var(--delay) infinite}
  .led {filter:drop-shadow(0 0 3px var(--deep))}
  .heating .led {animation:pulse 2s ease-in-out infinite alternate}
  @keyframes flow {to {transform:translateX(-80px)}}
  @keyframes steam {
    0% {transform:translate(0,7px) scaleY(.85);opacity:0}
    42% {opacity:.78}
    100% {transform:translate(-5px,-13px) scaleY(1.05);opacity:0}
  }
  @keyframes rise {
    from {opacity:0;transform:translateY(0)}
    23% {opacity:.8}
    75% {opacity:.6}
    to {transform:translate(var(--drift),-77px);opacity:0}
  }
  @keyframes pulse {from {opacity:.43}to {opacity:1}}
  @media(prefers-reduced-motion:reduce){
    .wave,.vapour path,.bubbles circle,.heating .led {animation:none}
    .bubbles {display:none}
  }
`
