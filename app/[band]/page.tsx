import { redirect } from 'next/navigation'
import spectrumData from '@/data/spectrum.json'
import { bandMapUrl } from '@/lib/deeplink/bandLink'
import type { SpectrumBand } from '@/types/spectrum'

const bands = spectrumData as SpectrumBand[]

interface BandPageProps {
  params: Promise<{ band: string }>
}

export async function generateStaticParams() {
  return bands.map(b => ({ band: b.id }))
}

export async function generateMetadata({ params }: BandPageProps) {
  const { band: bandId } = await params
  const band = bands.find(b => b.id === bandId)
  if (!band) return {}

  const title = `${band.label} — EM Spectrum Visualizer`
  const description = band.description.slice(0, 160)
  return {
    title,
    description,
    openGraph: { title, description },
  }
}

export default async function BandPage({ params }: BandPageProps) {
  const { band: bandId } = await params
  const band = bands.find(b => b.id === bandId)

  if (!band) {
    redirect('/spectrum/')
  }

  // Redirect to the map: centred on the band, with the band selected and its panel open.
  redirect(bandMapUrl(band))
}
