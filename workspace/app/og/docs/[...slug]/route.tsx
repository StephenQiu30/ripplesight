import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { documentTitle, source } from '@/lib/source';
import { notFound } from 'next/navigation';
import { generateOGImage } from 'fumadocs-ui/og';
import { appName, getPageImageUrl } from '@/lib/shared';

export const revalidate = false;

// Supply CJK glyphs locally so Next does not send missing title characters to a remote font provider.
const fonts = [
  {
    name: 'Noto Sans SC',
    data: readFileSync(
      join(process.cwd(), 'assets/og-fonts/noto-sans-sc-400.ttf'),
    ),
    weight: 400 as const,
  },
  {
    name: 'Noto Sans SC',
    data: readFileSync(
      join(process.cwd(), 'assets/og-fonts/noto-sans-sc-700.ttf'),
    ),
    weight: 700 as const,
  },
];

export async function GET(
  _req: Request,
  { params }: RouteContext<'/og/docs/[...slug]'>,
) {
  const { slug } = await params;
  const page = source.getPage(slug.slice(0, -1));
  if (!page) notFound();

  return generateOGImage({
    title: documentTitle(page),
    description: page.data.description,
    site: appName,
    fonts,
  });
}

export function generateStaticParams() {
  return source.getPages().map((page) => ({
    lang: page.locale,
    slug: getPageImageUrl(page).segments,
  }));
}
