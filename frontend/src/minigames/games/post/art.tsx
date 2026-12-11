import type { CustomerKind, GiftValue, Parcel } from './model.ts'
import { paperOf, ribbonOf, stampOf } from './model.ts'

export type Mood = 'waiting' | 'happy' | 'upset'

const INK = '#3b2a22'

function Face({ x, y, mood, eye = INK, cheek = '#f0a08f', scale = 1, mouth = 0 }: { x: number; y: number; mood: Mood; eye?: string; cheek?: string; scale?: number; mouth?: number }) {
  const s = scale
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {mood === 'upset' && <path d="M-15-13l9 3M15-13l-9 3" stroke={eye} strokeWidth="2.4" strokeLinecap="round" />}
      {mood === 'happy'
        ? <path d="M-14-4q4-5 8 0M6-4q4-5 8 0" fill="none" stroke={eye} strokeWidth="2.6" strokeLinecap="round" />
        : <><circle cx="-10" cy="-4" r="3.2" fill={eye} /><circle cx="10" cy="-4" r="3.2" fill={eye} /><circle cx="-9" cy="-5.2" r="1" fill="#fff" /><circle cx="11" cy="-5.2" r="1" fill="#fff" /></>}
      <ellipse cx="-17" cy="5" rx="5" ry="3.2" fill={cheek} opacity="0.55" />
      <ellipse cx="17" cy="5" rx="5" ry="3.2" fill={cheek} opacity="0.55" />
      <g transform={`translate(0 ${mouth})`}>
        {mood === 'happy' && <path d="M-8 7q8 9 16 0Z" fill="#7d2f2a" stroke={eye} strokeWidth="1.6" strokeLinejoin="round" />}
        {mood === 'waiting' && <path d="M-5 8q5 4 10 0" fill="none" stroke={eye} strokeWidth="2.2" strokeLinecap="round" />}
        {mood === 'upset' && <path d="M-6 11q6-6 12 0" fill="none" stroke={eye} strokeWidth="2.4" strokeLinecap="round" />}
      </g>
    </g>
  )
}

function Scarf({ color, y = 118, stripe = '#fbf3e4' }: { color: string; y?: number; stripe?: string }) {
  return (
    <g>
      <path d={`M30 ${y}q30 12 60 0l2 12q-32 12-64 0Z`} fill={color} />
      <path d={`M74 ${y + 8}l4 34h12l-4-36Z`} fill={color} />
      <path d={`M77 ${y + 26}h11M78 ${y + 34}h11`} stroke={stripe} strokeWidth="3" />
    </g>
  )
}

/** Die Kundschaft am Schalter – nur der Oberkörper, der Rest steckt hinter der Theke. */
export function Customer({ kind, mood }: { kind: CustomerKind; mood: Mood }) {
  return (
    <svg className="post-customer__art" viewBox="0 0 120 170" aria-hidden="true">
      {kind === 'girl' && <g>
        <path d="M18 170q0-50 42-50t42 50Z" fill="#c8524a" />
        <path d="M60 120v50" stroke="#a94038" strokeWidth="2" />
        <circle cx="60" cy="146" r="3" fill="#f3d98c" /><circle cx="60" cy="160" r="3" fill="#f3d98c" />
        <path d="M24 66q-14 26 2 44M96 66q14 26-2 44" stroke="#8a4a2a" strokeWidth="11" strokeLinecap="round" fill="none" />
        <circle cx="60" cy="78" r="35" fill="#f6c9a6" />
        <path d="M25 74q2-40 35-40t35 40q-12-14-35-16-22 2-35 16Z" fill="#8a4a2a" />
        <path d="M24 62q4-34 36-34t36 34q-36-12-72 0Z" fill="#e7a83b" />
        <path d="M22 62h76v9H22Z" fill="#fbf3e4" rx="4" />
        <circle cx="60" cy="26" r="8" fill="#fbf3e4" />
        <Face x={60} y={86} mood={mood} />
        <Scarf color="#3f8a5a" />
      </g>}
      {kind === 'boy' && <g>
        <path d="M18 170q0-50 42-50t42 50Z" fill="#3d74b8" />
        <path d="M44 128l-4 42M76 128l4 42" stroke="#2b5590" strokeWidth="3" />
        <circle cx="60" cy="80" r="35" fill="#e9b48f" />
        <path d="M27 70q6-16 33-18 27 2 33 18-14-6-33-6t-33 6Z" fill="#5a3a24" />
        <path d="M24 64q2-38 36-38t36 38Z" fill="#c8443f" />
        <path d="M22 60h76v10H22Z" fill="#fbf3e4" />
        <path d="M36 32l8 6M52 28l4 8M68 28l-4 8M84 32l-8 6" stroke="#fbf3e4" strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="22" r="9" fill="#fbf3e4" />
        <Face x={60} y={88} mood={mood} cheek="#e88d74" />
        <Scarf color="#e0ad3c" stripe="#c8443f" />
      </g>}
      {kind === 'penguin' && <g>
        <path d="M14 170q-2-70 22-110 24-34 48 0 24 40 22 110Z" fill="#2f3542" />
        <path d="M30 170q-2-50 30-84 32 34 30 84Z" fill="#fbf7ee" />
        <ellipse cx="60" cy="76" rx="24" ry="20" fill="#fbf7ee" />
        <path d="M51 90l9 9 9-9q-9-4-18 0Z" fill="#f0a13c" stroke="#c97a22" strokeWidth="1.5" strokeLinejoin="round" />
        <Face x={60} y={80} mood={mood} cheek="#f6a3b0" scale={0.8} />
        <path d="M14 116q-10 20-4 38M106 116q10 20 4 38" stroke="#2f3542" strokeWidth="12" strokeLinecap="round" fill="none" />
        <Scarf color="#c8443f" y={112} />
        <path d="M38 42q22-22 44 0-22-8-44 0Z" fill="#3d74b8" />
        <circle cx="60" cy="27" r="6" fill="#fbf3e4" />
      </g>}
      {kind === 'squirrel' && <g>
        <path d="M84 170q46-26 30-86-8-30-30-30-14 0-14 16 18 0 20 24 2 34-22 76Z" fill="#c8703a" />
        <path d="M92 70q10 4 12 22" stroke="#e8a06a" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M22 170q0-48 36-52t36 52Z" fill="#c8703a" />
        <path d="M40 170q0-34 18-36t18 36Z" fill="#f4d9b4" />
        <path d="M30 50l4-24 14 18ZM90 50l-4-24-14 18Z" fill="#b25f2e" />
        <path d="M34 28l-2-8M86 28l2-8" stroke="#8a4520" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="60" cy="80" rx="34" ry="32" fill="#c8703a" />
        <ellipse cx="60" cy="94" rx="20" ry="15" fill="#f4d9b4" />
        <ellipse cx="60" cy="88" rx="5" ry="3.6" fill={INK} />
        <Face x={60} y={80} mood={mood} />
        <path d="M44 128q4-10 12-6M76 128q-4-10-12-6" stroke="#a5582a" strokeWidth="6" strokeLinecap="round" fill="none" />
        <ellipse cx="60" cy="130" rx="8" ry="10" fill="#9b6a3a" />
        <path d="M54 124q6-6 12 0" stroke="#6e4524" strokeWidth="2.5" fill="none" />
      </g>}
      {kind === 'snowman' && <g>
        <circle cx="60" cy="176" r="56" fill="#f7f9fb" stroke="#d6e0ea" strokeWidth="3" />
        <circle cx="60" cy="144" r="3.6" fill={INK} /><circle cx="60" cy="160" r="3.6" fill={INK} />
        <circle cx="60" cy="84" r="34" fill="#f7f9fb" stroke="#d6e0ea" strokeWidth="3" />
        <Face x={60} y={80} mood={mood} cheek="#f6b3c0" mouth={15} />
        <path d="M60 83q-4 4 0 8l24-3q2-1 0-2Z" fill="#ec8a33" stroke="#c96a1e" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M30 56h60l-4-36H34Z" fill="#2f3542" />
        <path d="M24 56h72v7H24Z" fill="#2f3542" />
        <path d="M33 46h54v6H33Z" fill="#c8443f" />
        <path d="M14 126l-12-20M106 126l12-20M4 110l-6 2M116 110l6 2" stroke="#7b5233" strokeWidth="4" strokeLinecap="round" />
        <Scarf color="#3d74b8" y={110} />
      </g>}
      {kind === 'polarbear' && <g>
        <path d="M14 170q0-56 46-56t46 56Z" fill="#f4f1e8" stroke="#d9d3c3" strokeWidth="3" />
        <circle cx="30" cy="52" r="12" fill="#f4f1e8" stroke="#d9d3c3" strokeWidth="3" />
        <circle cx="90" cy="52" r="12" fill="#f4f1e8" stroke="#d9d3c3" strokeWidth="3" />
        <circle cx="30" cy="52" r="6" fill="#e8c6b8" /><circle cx="90" cy="52" r="6" fill="#e8c6b8" />
        <ellipse cx="60" cy="82" rx="38" ry="34" fill="#f4f1e8" stroke="#d9d3c3" strokeWidth="3" />
        <ellipse cx="60" cy="98" rx="16" ry="12" fill="#fbf9f3" stroke="#d9d3c3" strokeWidth="2" />
        <ellipse cx="60" cy="92" rx="6" ry="4.4" fill={INK} />
        <Face x={60} y={80} mood={mood} cheek="#f6b3c0" />
        <Scarf color="#8a5aa8" y={116} />
      </g>}
    </svg>
  )
}

/** Der Postbote am Ende: ein Rentier mit Postsack. */
export function Courier() {
  return (
    <svg className="post-customer__art" viewBox="0 0 120 170" aria-hidden="true">
      <g stroke="#8a5a34" strokeWidth="4.5" strokeLinecap="round" fill="none">
        <path d="M40 46Q24 36 22 14M31 34l-15-4M24 22l-10-9" />
        <path d="M80 46Q96 36 98 14M89 34l15-4M96 22l10-9" />
      </g>
      <path d="M16 170q0-56 44-56t44 56Z" fill="#a8723f" />
      <path d="M78 116q40 0 38 54H70Z" fill="#c8a46a" stroke="#9a7a46" strokeWidth="3" />
      <text x="94" y="152" textAnchor="middle" fontSize="12" fontWeight="900" fill="#7a5a2a">POST</text>
      <path d="M26 62q-16-6-20 4 10 8 22 2M94 62q16-6 20 4-10 8-22 2" fill="#a8723f" />
      <ellipse cx="60" cy="80" rx="31" ry="35" fill="#a8723f" />
      <ellipse cx="60" cy="98" rx="19" ry="15" fill="#d9b48a" />
      <Face x={60} y={70} mood="happy" cheek="#e88d74" mouth={30} />
      <ellipse cx="60" cy="88" rx="8" ry="6" fill="#c8443f" />
      <ellipse cx="57" cy="86" rx="2.4" ry="1.6" fill="#fff" opacity="0.6" />
      <path d="M32 48h56v-8q-28-10-56 0Z" fill="#2b5590" />
      <path d="M30 48h60v6H30Z" fill="#e0ad3c" />
    </svg>
  )
}

/** Ein Geschenk aus dem Regal. */
export function GiftArt({ gift, x, y, size }: { gift: GiftValue; x?: number; y?: number; size?: number }) {
  return (
    <svg className="post-gift" viewBox="0 0 60 60" x={x} y={y} width={size} height={size} aria-hidden="true">
      {gift === 'penguin' && <g>
        <ellipse cx="30" cy="36" rx="16" ry="19" fill="#2f3542" />
        <ellipse cx="30" cy="40" rx="10" ry="13" fill="#fbf7ee" />
        <circle cx="30" cy="20" r="11" fill="#2f3542" />
        <circle cx="26" cy="19" r="2" fill="#fff" /><circle cx="34" cy="19" r="2" fill="#fff" />
        <path d="M27 23l3 3 3-3Z" fill="#f0a13c" />
        <path d="M22 55h7M31 55h7" stroke="#f0a13c" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M19 30h22l-2 4H21Z" fill="#c8443f" />
      </g>}
      {gift === 'teddy' && <g>
        <circle cx="19" cy="13" r="6" fill="#a8723f" /><circle cx="41" cy="13" r="6" fill="#a8723f" />
        <ellipse cx="30" cy="42" rx="15" ry="15" fill="#a8723f" />
        <ellipse cx="30" cy="44" rx="8" ry="9" fill="#d9b48a" />
        <circle cx="30" cy="22" r="12" fill="#a8723f" />
        <ellipse cx="30" cy="26" rx="5.5" ry="4" fill="#d9b48a" />
        <circle cx="25.5" cy="20" r="1.8" fill={INK} /><circle cx="34.5" cy="20" r="1.8" fill={INK} /><circle cx="30" cy="25" r="1.8" fill={INK} />
        <path d="M24 33l6 3 6-3-6 5Z" fill="#c8443f" />
      </g>}
      {gift === 'paints' && <g>
        <rect x="6" y="18" width="48" height="28" rx="4" fill="#2b5590" />
        <rect x="9" y="21" width="42" height="22" rx="2" fill="#fbf7ee" />
        {['#c8443f', '#e0ad3c', '#3f8a5a', '#3d74b8', '#8a5aa8', '#ec8a33'].map((color, i) => <ellipse key={color} cx={15 + (i % 3) * 15} cy={i < 3 ? 27 : 37} rx="5" ry="3.6" fill={color} />)}
        <path d="M40 4l12 14" stroke="#a8723f" strokeWidth="3" strokeLinecap="round" /><path d="M52 18l3 4" stroke="#3b2a22" strokeWidth="3" strokeLinecap="round" />
      </g>}
      {gift === 'crayons' && <g>
        {['#c8443f', '#e0ad3c', '#3f8a5a', '#3d74b8', '#8a5aa8'].map((color, i) => <g key={color} transform={`translate(${10 + i * 9} ${8 + (i % 2) * 4})`}><path d="M0 10l3.5-9 3.5 9Z" fill="#f4d9b4" /><path d="M2 4l1.5-3 1.5 3Z" fill={color} /><rect y="10" width="7" height="34" fill={color} /><rect y="18" width="7" height="3" fill="#fbf7ee" opacity="0.6" /></g>)}
        <rect x="6" y="36" width="48" height="20" rx="3" fill="#e0ad3c" stroke="#b8862a" strokeWidth="2" />
        <path d="M14 46h32" stroke="#fbf7ee" strokeWidth="3" strokeLinecap="round" />
      </g>}
      {gift === 'drum' && <g>
        <path d="M8 22v22q22 12 44 0V22Z" fill="#c8443f" />
        <path d="M8 26l11 18 11-18 11 18 11-18" stroke="#e0ad3c" strokeWidth="2.5" fill="none" />
        <ellipse cx="30" cy="22" rx="22" ry="8" fill="#f4ecd8" stroke="#b8862a" strokeWidth="2.5" />
        <path d="M14 4l14 14M46 4L32 18" stroke="#a8723f" strokeWidth="3" strokeLinecap="round" />
        <circle cx="14" cy="4" r="3.4" fill="#fbf7ee" /><circle cx="46" cy="4" r="3.4" fill="#fbf7ee" />
      </g>}
      {gift === 'flute' && <g transform="rotate(-35 30 30)">
        <rect x="26" y="2" width="8" height="56" rx="3" fill="#d9a066" stroke="#a8723f" strokeWidth="1.5" />
        <path d="M26 6h8l-1 6h-6Z" fill="#a8723f" />
        {[20, 27, 34, 41, 48].map((y) => <circle key={y} cx="30" cy={y} r="1.6" fill="#5a3a24" />)}
      </g>}
      {gift === 'sled' && <g>
        <path d="M6 44h40q10 0 10-8" stroke="#c8443f" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <path d="M14 44v-8M38 44v-8" stroke="#c8443f" strokeWidth="3" />
        <rect x="8" y="28" width="38" height="8" rx="2" fill="#a8723f" />
        <path d="M8 31h38" stroke="#8a5a34" strokeWidth="1.5" />
        <path d="M46 30q8-4 8-12" stroke="#e0ad3c" strokeWidth="2" fill="none" />
      </g>}
      {gift === 'skates' && <g>
        {[0, 1].map((i) => <g key={i} transform={`translate(${i * 22} ${i * 6})`}><path d="M8 10h12v20h10q4 0 4 6v4H8Z" fill={i ? '#fbf7ee' : '#f4ecd8'} stroke="#c8b89a" strokeWidth="1.5" /><path d="M10 14h8M10 19h8M10 24h8" stroke="#c8443f" strokeWidth="1.5" /><path d="M6 46h30" stroke="#9aa6b2" strokeWidth="2.5" strokeLinecap="round" /><path d="M12 40v6M30 40v6" stroke="#9aa6b2" strokeWidth="2" /></g>)}
      </g>}
      {gift === 'telescope' && <g>
        <path d="M12 56l12-20 12 20M24 36v20" stroke="#5a3a24" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <g transform="rotate(-28 30 30)">
          <rect x="8" y="24" width="20" height="10" rx="2" fill="#2b5590" />
          <rect x="26" y="22" width="22" height="14" rx="2" fill="#3d74b8" />
          <rect x="46" y="20" width="6" height="18" rx="2" fill="#e0ad3c" />
          <rect x="4" y="25.5" width="5" height="7" rx="1" fill="#e0ad3c" />
        </g>
        <path d="M50 6l1.5 3 3 1.5-3 1.5L50 15l-1.5-3-3-1.5 3-1.5Z" fill="#e0ad3c" />
      </g>}
      {gift === 'rocket' && <g transform="rotate(20 30 30)">
        <path d="M30 2q12 12 10 36H20Q18 14 30 2Z" fill="#fbf7ee" stroke="#c8b89a" strokeWidth="1.5" />
        <path d="M30 2q7 6 9 14H21q2-8 9-14Z" fill="#c8443f" />
        <circle cx="30" cy="24" r="5" fill="#3d74b8" stroke="#2b5590" strokeWidth="2" />
        <path d="M20 30l-8 12h8ZM40 30l8 12h-8Z" fill="#c8443f" />
        <path d="M24 40q6 16 12 0Z" fill="#ec8a33" />
      </g>}
    </svg>
  )
}

/** Das Päckchen auf der Theke – so weit, wie es schon gepackt ist. */
export function ParcelArt({ parcel, gift }: { parcel: Parcel; gift: GiftValue | null }) {
  const paper = paperOf(parcel.paper)
  const ribbon = ribbonOf(parcel.ribbon)
  const stamp = stampOf(parcel.stamp)
  if (!paper) {
    return (
      <svg className="post-parcel" viewBox="0 0 160 130" aria-hidden="true">
        <ellipse cx="80" cy="118" rx="54" ry="7" fill="#00000022" />
        {gift && <GiftArt gift={gift} x={36} y={22} size={90} />}
      </svg>
    )
  }
  return (
    <svg className="post-parcel" viewBox="0 0 160 130" aria-hidden="true">
      <ellipse cx="80" cy="120" rx="62" ry="7" fill="#00000026" />
      <path d="M24 46h112v70H24Z" fill={paper.color} />
      <path d="M24 46l12-14h112l-12 14Z" fill={paper.color} style={{ filter: 'brightness(1.15)' }} />
      <path d="M136 46l12-14v70l-12 14Z" fill={paper.dark} />
      <g fill="#ffffff" opacity="0.28">
        {[[40, 62], [70, 90], [104, 60], [118, 100], [52, 104], [90, 66]].map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y - 6}l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6Z`} />)}
      </g>
      {ribbon && <g>
        <path d="M74 46v70h12V46Z" fill={ribbon.color} />
        <path d="M24 75h112v11H24Z" fill={ribbon.color} />
        <path d="M136 75l12-14v11l-12 14Z" fill={ribbon.color} style={{ filter: 'brightness(0.85)' }} />
        <path d="M74 46l12-14h12l-12 14Z" fill={ribbon.color} style={{ filter: 'brightness(1.08)' }} />
        <path d="M27 42.5h112l3-4H30Z" fill={ribbon.color} style={{ filter: 'brightness(1.08)' }} />
        {ribbon.value === 'candy' && <path d="M74 52l12-6M74 64l12-6M74 98l12-6M74 110l12-6M32 86l8-11M48 86l8-11M100 86l8-11M116 86l8-11" stroke={ribbon.stripe} strokeWidth="3" />}
        <path d="M84 40q-26-24-30-6 2 12 30 6ZM88 40q26-24 30-6-2 12-30 6Z" fill={ribbon.color} stroke={ribbon.stripe} strokeWidth="2" />
        <circle cx="86" cy="40" r="6" fill={ribbon.color} stroke={ribbon.stripe} strokeWidth="2" />
      </g>}
      {parcel.name && <g transform="rotate(-8 34 96)">
        <path d="M84 84q-30 4-44 10" stroke="#b9a37b" strokeWidth="1.5" fill="none" />
        <path d="M14 88h40l8 8-8 8H14Z" fill="#fbf3dd" stroke="#c8b08a" strokeWidth="1.5" />
        <circle cx="56" cy="96" r="2" fill="#c8b08a" />
        <text x="34" y="100" textAnchor="middle" fontSize={parcel.name.length > 7 ? 8.5 : 11} fontWeight="700" fill="#2b4a7a" fontFamily="var(--font-display)">{parcel.name}</text>
      </g>}
      {stamp && <g transform="translate(116 104) rotate(-14)" opacity="0.9">
        <circle r="17" fill="none" stroke="#b02f2f" strokeWidth="2.2" />
        <circle r="13" fill="none" stroke="#b02f2f" strokeWidth="1" />
        <text y="2.5" textAnchor="middle" fontSize={stamp.label.length > 8 ? 5 : 6.4} fontWeight="900" fill="#b02f2f">{stamp.label.toUpperCase()}</text>
        <text y="-6" textAnchor="middle" fontSize="3.6" fill="#b02f2f">✦ NORDPOL ✦</text>
      </g>}
    </svg>
  )
}

export function PaperRoll({ color, dark }: { color: string; dark: string }) {
  return (
    <svg className="post-tool-art" viewBox="0 0 60 40" aria-hidden="true">
      <rect x="6" y="8" width="44" height="22" rx="3" fill={color} />
      <path d="M10 8v22M22 8v22M34 8v22" stroke="#ffffff33" strokeWidth="2" />
      <ellipse cx="50" cy="19" rx="5" ry="11" fill={dark} />
      <ellipse cx="50" cy="19" rx="2" ry="4" fill="#e8dcc0" />
      <path d="M6 30q-4 6 4 8h24" fill={color} stroke={dark} strokeWidth="1" />
    </svg>
  )
}

export function Spool({ color, stripe }: { color: string; stripe: string }) {
  return (
    <svg className="post-tool-art" viewBox="0 0 60 40" aria-hidden="true">
      <rect x="18" y="4" width="24" height="32" rx="3" fill="#a8723f" />
      <rect x="20" y="8" width="20" height="24" fill={color} />
      <path d="M20 12h20M20 18h20M20 24h20M20 30h20" stroke={stripe} strokeWidth="1.8" />
      <path d="M40 22q10 4 12 14" stroke={color} strokeWidth="4" fill="none" />
    </svg>
  )
}

export function RubberStamp({ label }: { label: string }) {
  return (
    <svg className="post-tool-art" viewBox="0 0 60 40" aria-hidden="true">
      <circle cx="30" cy="20" r="17" fill="#fff8ea" stroke="#b02f2f" strokeWidth="2" />
      <circle cx="30" cy="20" r="13" fill="none" stroke="#b02f2f" strokeWidth="0.8" strokeDasharray="2 2" />
      <text x="30" y="23" textAnchor="middle" fontSize={label.length > 8 ? 5.4 : 7} fontWeight="900" fill="#b02f2f">{label.toUpperCase()}</text>
    </svg>
  )
}
