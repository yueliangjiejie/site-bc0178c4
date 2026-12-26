// Small illustrations shared by the starter gallery and downloaded pages.
export function poster(offer:string){
  const bread=/bread|bake|pastry|cake/i.test(offer)
  const valve=/valve|steel|plumb/i.test(offer)
  const garden=/garden|landscap/i.test(offer)
  if(!bread&&!valve&&!garden)return ''
  const marks=Array.from({length:16},(_,i)=>'<path transform="rotate('+(i*22.5)+' 170 116)" d="M170 52v12"/>').join('')
  return '<svg viewBox="0 0 340 300" xmlns="http://www.w3.org/2000/svg">'+(bread?
    '<defs><radialGradient id="bread"><stop stop-color="#ffcd74"/><stop offset=".8" stop-color="#c56928"/><stop offset="1" stop-color="#8b3818"/></radialGradient></defs><circle cx="170" cy="150" r="136" fill="#f7b676"/><ellipse cx="173" cy="225" rx="136" ry="30" fill="#b0572d" opacity=".35"/><g transform="rotate(-24 163 150)"><path d="M30 168C30 74 94 53 175 53S309 97 309 170Q309 229 175 229T30 168" fill="url(#bread)"/><path d="M74 165Q56 120 108 71Q87 110 74 165M119 173Q85 94 171 61Q132 112 119 173M174 176Q136 103 232 75Q181 118 174 176M233 170Q212 125 263 103Q240 135 233 170" fill="#ffdc98"/><path d="M48 179Q164 234 296 184M65 200Q163 238 281 203" stroke="#893a13" stroke-width="3" fill="none"/></g>':
    valve?
    '<circle cx="170" cy="150" r="137" fill="#b1cde4"/><g stroke="#234568" stroke-width="3" fill="#f8fbfd"><path d="M25 169h104v-46h82v46h104v55H25Z"/><rect x="53" y="149" width="24" height="95" rx="5"/><rect x="263" y="149" width="24" height="95" rx="5"/><path d="M61 154v85m211-85v85M28 210h24m25 0h185m25 0h27M97 179h144"/><circle cx="170" cy="196" r="50" fill="#6d96b6"/><circle cx="170" cy="196" r="33"/><path d="M120 127h100v14H120Z"/></g><g transform="translate(0 -29)" fill="none" stroke="#b94523" stroke-width="9"><circle cx="170" cy="116" r="52" fill="#d3e9f5"/><path d="M170 64v104m-45-78 90 52m-90 0 90-52"/><circle cx="170" cy="116" r="10" fill="#ffefe2"/>'+marks+'</g>':
    '<path fill="#e7b874" d="M29 282V149a141 141 0 0 1 282 0v133Z"/><circle cx="184" cy="85" r="38" fill="#fff3c1"/><path d="M29 197q137-120 282-27v112H29" fill="#94ab7b"/><path d="M29 153q150 0 282 118v11H29" fill="#638653"/><path d="M29 276q120-103 282-82v88H29" fill="#255e45"/><path d="M187 282q-65-41 72-68-86 30-21 68" fill="#fbde99"/><g fill="#123e33"><ellipse cx="67" cy="151" rx="21" ry="103"/><ellipse cx="106" cy="178" rx="15" ry="75"/><ellipse cx="287" cy="156" rx="17" ry="87"/><path d="M29 282V204q70 16 145 78Z"/></g>')+'</svg>'
}
