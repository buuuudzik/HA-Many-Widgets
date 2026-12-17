import {html,svg,css,LitElement} from 'lit'

export const shapes=['espresso','mug','glass','latte','travel']
export function validCup(c) {
  return typeof c?.name==='string' && c.name.trim().length>0 && c.name.length<=40 &&
    Number.isSafeInteger(c.ml) && c.ml>0 && shapes.includes(c.icon)
}

function icon(shape) {
  const mug=shape==='mug' || shape==='espresso'
  const top={espresso:20,mug:10,glass:14,latte:4,travel:7}[shape]
  const x={espresso:8,mug:7,glass:9,latte:12,travel:10}[shape]
  const end=mug?35:48-x
  const bottom=shape==='mug'?1:4
  return svg`<svg viewBox="0 0 48 46" width="46" height="44" aria-hidden="true">
    <ellipse cx="24" cy="41" rx="19" ry="2.5" fill="#946844" opacity=".23"/>
    ${mug?svg`<path d="M34 ${top+3}Q47 ${top} 43 ${top+9}Q40 ${top+14} 33 ${top+14}" fill="none" stroke="#ad8059" stroke-width="3"/>`:''}
    <path d="M${x} ${top}H${end}L${end-bottom} 37Q${end-bottom} 40 ${end-bottom-3} 40H${x+bottom+3}Q${x+bottom} 40 ${x+bottom} 37Z"
      stroke="${mug?'#a16c43':'#7096a2'}" stroke-width="1.7" fill="${mug?'#e7b87f':'#9cd4e655'}"/>
    <path d="M${x+4} ${top+4}L${x+bottom+4} 34" stroke="white" opacity=".75" stroke-width="2"/>
    ${shape==='travel'?svg`<rect x="8" y="4" width="32" height="6" rx="2" fill="#594438"/><path d="M12 17H36L34 30H14Z" fill="#bd8353"/>`:''}
    ${mug?svg`<ellipse cx="21" cy=${top} rx=${(end-x)/2} ry="3" fill="#7d4624" stroke="#f0c992"/>`:''}
  </svg>`
}

class JuraCups extends LitElement {
  static properties={storageKey:{attribute:false},presets:{attribute:false},capacity:{attribute:false},
    t:{attribute:false},saved:{state:true},draft:{state:true},error:{state:true},selected:{state:true}}
  willUpdate(changed){
    if(!changed.has('storageKey')) return
    this.saved=[]
    this.draft=null
    this.selected=null
    this.error=false
    try {
      const data=JSON.parse(localStorage.getItem(this.storageKey) || '[]')
      if(Array.isArray(data)) this.saved=data.filter(validCup)
    } catch {this.error=true}
  }
  choose(c){
    this.selected=c
    this.dispatchEvent(new CustomEvent('resize-cup',{detail:c.ml}))
  }
  commit(remove=false){
    const {index,...c}=this.draft
    c.name=c.name.trim()
    if(!remove && !validCup(c)) return
    const next=[...this.saved]
    if(remove) next.splice(index,1)
    else next[index]=c
    try {
      localStorage.setItem(this.storageKey,JSON.stringify(next))
      this.error=false
    } catch {this.error=true}
    this.saved=next
    this.draft=null
    if(!remove) this.choose(c)
  }
  render(){
    const t=this.t,d=this.draft
    const tile=c=>html`<button class="tile" aria-pressed=${String(this.capacity===c.ml && this.selected===c)}
      @click=${()=>this.choose(c)}>${icon(c.icon)}<span>${c.name}</span><b>${c.ml} ml</b></button>`
    return html`<div class="grid">
      ${this.presets.map(c=>html`<div>${tile(c)}</div>`)}
      ${this.saved.map((c,index)=>html`<div>${tile(c)}
        <button class="edit" @click=${()=>{this.draft={...c,index}}}>✎ ${t('edit')}</button></div>`)}
    </div>
    ${!d ? html`<button class="add" @click=${()=>{
      this.draft={index:this.saved.length,name:'',icon:'glass',ml:this.capacity || 250}
    }}>＋ ${t('addCup')}</button>` : html`
      <div class="editor">
        <label>${t('cupName')}<input maxlength="40" .value=${d.name}
          @input=${e=>{this.draft={...this.draft,name:e.target.value}}}></label>
        <label>ml<input type="number" min="1" step="1" inputmode="numeric" .value=${String(d.ml || '')}
          @input=${e=>{this.draft={...this.draft,ml:e.target.valueAsNumber}}}></label>
      </div>
      <div class="icons">${shapes.map(shape=>html`<button aria-label=${t(shape==='glass'?'tumbler':shape)} aria-pressed=${String(d.icon===shape)}
        @click=${()=>{this.draft={...this.draft,icon:shape}}}>${icon(shape)}</button>`)}</div>
      <div class="actions">
        <button class="save" ?disabled=${!validCup(d)} @click=${()=>this.commit()}>${t('save')}</button>
        <button @click=${()=>{this.draft=null}}>${t('cancel')}</button>
        ${d.index<this.saved.length?html`<button @click=${()=>{if(window.confirm(t('remove')+' '+this.saved[d.index].name+'?')) this.commit(true)}}>${t('remove')}</button>`:''}
      </div><small>${t('local')}</small>`}
    ${this.error?html`<small role="alert">${t('storageError')}</small>`:''}`
  }
  static styles=css`
    :host{display:block;margin:10px 0}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(80px,100%),1fr));gap:6px}
    .grid>div{display:flex;flex-direction:column}
    button,input{color:inherit;background:transparent;font:inherit;border:1px solid #9996;border-radius:10px;padding:7px;min-width:0}
    button{cursor:pointer;font-size:13px}
    button:hover{border-color:#b67d45}
    button[aria-pressed=true]{background:#cf914728;border-color:#bf8046;box-shadow:inset 0 0 0 1px #bf8046}
    button:disabled{opacity:.5}
    .tile{display:grid;justify-items:center;align-content:center;flex:1;overflow-wrap:anywhere;padding:4px}
    svg{max-width:100%}
    .edit{border:0;font-size:12px}
    .editor,.icons,.actions{display:flex;gap:5px;margin:8px 0}
    .actions{flex-wrap:wrap}
    label{min-width:0;flex:2}
    label+label{flex:1}
    input{box-sizing:border-box;width:100%;display:block}
    .add{width:100%;margin-top:5px}
    .icons button{flex:1;padding:2px}
    .save{background:#804721;color:white}
  `
}
if(!customElements.get('manywidgets-jura-cups')) customElements.define('manywidgets-jura-cups',JuraCups)
