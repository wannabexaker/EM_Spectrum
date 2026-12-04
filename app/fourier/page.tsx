import type { Metadata } from 'next'
import { FourierLab } from '@/components/fourier/FourierLab'
import { siteUrl } from '@/lib/siteUrl'

const title = 'Fourier Lab: build signals from the electromagnetic spectrum | EM Spectrum Visualizer'
const description =
  'Place waves on the real EM spectrum and watch them add up: square waves from HF harmonics, VHF beats, white light. Real frequencies, real time axis.'
// Fully qualified for the same reason as in app/layout.tsx (basePath deployments).
const ogImageUrl = `${siteUrl}/og/og-main.jpg`

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title: 'Fourier Lab | EM Spectrum Visualizer',
    description,
    images: [{ url: ogImageUrl, width: 1200, height: 630, alt: 'The electromagnetic spectrum rendered across eight logarithmic lanes' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Fourier Lab | EM Spectrum Visualizer',
    description,
    images: [ogImageUrl],
  },
}

export default function FourierPage() {
  return <FourierLab />
}
