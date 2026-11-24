import { Link } from 'react-router-dom'

// VG's terningkast dice, served from public/terningkast/1.svg–6.svg
// size is in pixels, or a CSS length such as '1.4em' to scale with the text around it
export function Terningkast({ grade, size, style }: { grade: number; size: number | string; style?: React.CSSProperties }) {
  if (grade < 1 || grade > 6) return <span style={style}>{grade}</span>
  return (
    <img
      src={`/terningkast/${grade}.svg`}
      alt={`Terningkast ${grade}`}
      title={`Terningkast ${grade}`}
      style={{ width: size, height: size, verticalAlign: 'middle', ...style }}
    />
  )
}

// Points and terningkast from VG's most recent review, linking to the product's page, or nothing when
// VG hasn't reviewed the product
export function VgRating({ productId, score, grade, size = 18, style }: {
  // Vinmonopolet varenummer
  productId: string
  score: number | null
  grade: number | null
  size?: number
  style?: React.CSSProperties
}) {
  if (score == null || grade == null) return null
  return (
    <Link
      to={`/vinanmeldelser/${encodeURIComponent(productId)}`}
      style={{ whiteSpace: 'nowrap', ...style }}
      title={`VG: ${score} poeng, terningkast ${grade}. Se anmeldelsene.`}
    >
      <span style={{ fontWeight: 600 }}>{score}</span>
      <span style={{ color: 'var(--text-muted)', fontSize: '0.8em' }}> p</span>
      <Terningkast grade={grade} size={size} style={{ marginLeft: '0.35rem' }} />
    </Link>
  )
}
