import { expect, test } from '@playwright/test';

test('the installed app has an icon that opens, in every size it promises', async ({ page }) => {
  await page.goto('/');
  const icons = await page.evaluate(async () => {
    const address = (rel: string) => document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)!.href;
    const manifest: { icons: { src: string; sizes: string; purpose?: string }[] } = await (await fetch(address('manifest'))).json();
    const files = [...manifest.icons, { src: address('apple-touch-icon'), sizes: '180x180', purpose: 'iPhone' }];
    return Promise.all(files.map(async ({ src, sizes, purpose }) => {
      const image = new Image();
      image.src = src;
      if (await image.decode().catch(() => 'broken')) return { purpose, sizes, opens: false };
      const picture = document.createElement('canvas').getContext('2d')!;
      picture.drawImage(image, 0, 0);
      return { purpose, sizes, opens: `${image.naturalWidth}x${image.naturalHeight}`, fillsCorners: picture.getImageData(0, 0, 1, 1).data[3] === 255 };
    }));
  });
  // Android and the iPhone cut the corners themselves: a corner without color would appear black or white.
  expect(icons).toEqual([
    { purpose: 'any', sizes: '192x192', opens: '192x192', fillsCorners: false },
    { purpose: 'any', sizes: '512x512', opens: '512x512', fillsCorners: false },
    { purpose: 'maskable', sizes: '192x192', opens: '192x192', fillsCorners: true },
    { purpose: 'maskable', sizes: '512x512', opens: '512x512', fillsCorners: true },
    { purpose: 'iPhone', sizes: '180x180', opens: '180x180', fillsCorners: true }
  ]);
});
