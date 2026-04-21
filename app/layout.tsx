import type { Metadata } from 'next'
import { Noto_Sans_KR, Black_Han_Sans } from 'next/font/google'
import './globals.css'

const notoSansKr = Noto_Sans_KR({
  subsets: ['latin'],
  variable: '--font-body',
  weight: ['400', '500', '700', '900'],
})

const blackHanSans = Black_Han_Sans({
  subsets: ['latin'],
  variable: '--font-display',
  weight: '400',
})

export const metadata: Metadata = {
  title: 'Asset Dashboard',
  description: '자산관리 대시보드',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body className={`${notoSansKr.variable} ${blackHanSans.variable} font-body`}>
        {children}
      </body>
    </html>
  )
}