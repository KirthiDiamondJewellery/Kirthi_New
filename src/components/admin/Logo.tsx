import Image from 'next/image'

export function Logo() {
  return (
    <span style={{ display: 'grid', justifyItems: 'center', gap: 12 }}>
      <Image src="/logo.png" alt="" width={507} height={640} style={{ height: 120, width: 'auto' }} priority />
      <span style={{ fontSize: 22, fontWeight: 500, letterSpacing: '-0.02em' }}>Kirthi Diamond Jewellery</span>
    </span>
  )
}
export function Icon() {
  return <Image src="/logo.png" alt="Kirthi" width={507} height={640} style={{ height: 28, width: 'auto' }} />
}
