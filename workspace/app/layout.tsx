import { RootProvider } from 'fumadocs-ui/provider/next';
import localFont from 'next/font/local';
import './global.css';

// Use the Geist assets bundled with the pinned Next.js release for offline builds.
const geist = localFont({
  src: '../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2',
  weight: '100 900',
});
const mono = localFont({
  src: '../node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2',
  weight: '100 900',
  variable: '--font-geist-mono',
});
export const metadata = {
  icons: { icon: '/ripplesight.png', apple: '/ripplesight.png' },
  metadataBase: new URL('http://127.0.0.1:1130'),
};

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="zh-CN"
      className={[geist.className, mono.variable].join(' ')}
      suppressHydrationWarning
    >
      <body className="flex flex-col min-h-screen">
        <RootProvider>{children}</RootProvider>
      </body>
    </html>
  );
}
