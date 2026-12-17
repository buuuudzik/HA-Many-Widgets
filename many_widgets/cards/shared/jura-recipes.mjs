import {svg,html,css} from 'lit'

const units={strength:'',temperature:'',milk_s:' s',milk_foam_s:' s',water_ml:' ml',bypass_ml:' ml',grinder_ratio:''}

export function recipeParams(profile,entity,product) {
  const machine=profile?.machines?.find(m=>m.entities?.status===entity)
  const recipe=machine?.products?.find(p=>p.name.toLowerCase()===product)
  return (recipe?.params ?? []).filter(p=>Object.hasOwn(units,p.field) &&
    (p.items?.length ? p.items.every(item=>Number.isInteger(item.value)) :
      [p.min,p.max,p.step].every(Number.isInteger) && p.step>0 && p.max>=p.min))
}

export function recipeData(entity,drink,values) {
  const data={entity_id:entity,product:drink.product}
  for(const param of drink.params) {
    const value=values[param.field] ?? param.default
    if(value==null) continue
    const n=Number(value)
    const valid=param.items?.length ? param.items.some(i=>i.value===n) :
      n>=param.min && n<=param.max && (n-param.min)%param.step===0
    if (!Number.isInteger(n) || !valid) throw Error('Invalid '+param.field)
    data[param.field]=n
  }
  return data
}

export function controls(drink,values,t,hass,change) {
  return drink.params.map(p=>{
    const value=values[p.field] ?? p.default
    const label=item=>{
      const key='component.jura.entity.select.brew_'+p.field+'.state.'+item.name
      const translated=hass.localize?.(key)
      if (translated && translated!==key) return translated
      const name=item.name.toLowerCase()
      if (['low','normal','high','medium'].includes(name)) return t(name)
      return item.name.replaceAll('_',p.field==='grinder_ratio'?':':' ')
    }
    const update=e=>change(p.field,Number(e.target.value))
    return html`<label class="param">${t(p.field)}
      ${p.items?.length ? html`<select @change=${update}>
        ${value==null ? html`<option value="" disabled selected>—</option>` : ''}
        ${p.items.map(item=>html`<option value=${item.value} .selected=${value!=null && item.value===Number(value)}>${label(item)}</option>`)}
      </select>` : html`<input type="range" min=${p.min} max=${p.max} step=${p.step}
        .value=${String(value ?? p.min)} @input=${update}>
        <output>${value==null?'—':value+units[p.field]}</output>`}
    </label>`
  })
}

// Draw the drink in layers, with a different glass for short, tall and iced recipes.
export function cup(product) {
  const cold=/cold|iced/.test(product)
  const tall=cold || /latte|milk|macchiato|glass/.test(product)
  const short=/espresso|ristretto|cortado/.test(product) && !tall
  const water=/water|tea/.test(product)
  const milk=/milk|latte|cappu|flat|macchiato|cortado/.test(product)
  const foam=/cappu|foam/.test(product)
  const top=tall?5:short?20:13
  const w=tall?13:short?15:19
  const y=top+4
  const layer=foam?7:milk?5:3
  const coffee=/^milk/.test(product)?'#f6e5c7':water?'#98cde2':milk?'#ba7846':'#5d301e'
  return svg`<svg viewBox="0 0 64 50" width="56" height="44" aria-hidden="true">
    <ellipse cx="32" cy="44" rx="26" ry="3" fill="#897567" opacity=".28"/>
    ${!tall ? svg`<path d="M${30+w} ${y+2}q17 -4 10 8q-4 6 -13 5" fill="none" stroke="#ad9481" stroke-width="3"/>` : ''}
    <path d="M${30-w} ${top}H${30+w}L${26+w} 39Q${25+w} 43 ${21+w} 43H${39-w}Q${35-w} 43 ${34-w} 39Z" fill="#f7ede1" stroke="#ac8d74" stroke-width="1.5"/>
    <path d="M${32-w} ${y}H${28+w}L${24+w} 39H${36-w}Z" fill="${coffee}"/>
    ${milk ? svg`<path d="M${35-w} ${short?34:29}Q30 32 ${25+w} ${short?34:29}L${24+w} 39H${36-w}Z" fill="#f6dbac"/>` : ''}
    <path d="M${32-w} ${y}H${28+w}v${layer}q${2-w} 3 ${4-2*w} 0Z" fill="${milk?'#fff9ee':water?'#c5ecfa':'#db914c'}"/>
    <path d="M${35-w} ${y+1}l3 ${35-y}" stroke="#fff" stroke-width="2" opacity=".48"/>
    ${cold ? [0,1,2].map(i=>svg`<rect x=${22+i*5} y=${i===1?10:17} width="7" height="7" rx="2" fill="#d4f4ff" stroke="#87cfe3"/>`) :
      [0,1].map(i=>svg`<path d="M${26+i*7} ${top-2}q3 -3 0 -6" stroke="#b8997f" fill="none" stroke-linecap="round"/>`)}
    ${/double|^2|_2x/.test(product)?svg`<text x="47" y="12" fill="currentColor" font-size="12">×2</text>`:''}
  </svg>`
}

export const recipeStyles=css`
  .drinks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(78px,100%),1fr));gap:6px;margin:10px 0;grid-auto-rows:98px;max-height:202px;overflow:auto;scrollbar-width:thin}
  .drinks button{background:#a77b5010;color:inherit;font-weight:500;line-height:1.2;font-size:13px;padding:5px 3px;min-height:84px;overflow-wrap:anywhere;overflow:auto}
  .drinks svg{display:block;margin:auto}
  .drinks button[aria-pressed=true]{background:#cf914728;border-color:#bf8046;box-shadow:inset 0 0 0 1px #bf8046}
  .drinks button:hover{border-color:#bf8046}
  .param{display:flex;align-items:center;gap:8px;margin:10px 0}
  .param select{flex:0 1 54%;margin-left:auto;padding:6px}
  .param input{flex:1;min-width:40px;width:0;accent-color:#ad6938}
  .param output{min-width:48px;text-align:right;font-variant-numeric:tabular-nums}
  .recipe{display:flex;align-items:center;gap:6px;margin:12px 0}
  .recipe input{accent-color:#ad6938;width:17px;height:17px}
  .start{margin-left:auto}
`
