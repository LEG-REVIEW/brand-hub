'use client'
import dynamic from 'next/dynamic'

const ContentHub = dynamic(() => import('../../components/content/ContentHub'), { ssr: false })

export default function ContentPage() {
  return <ContentHub />
}
