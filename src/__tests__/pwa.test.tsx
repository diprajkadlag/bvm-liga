import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { InstallAppBanner } from '../components/pwa/InstallAppBanner';
import {
  PwaInstallProvider,
  type BeforeInstallPromptEvent,
} from '../context/PwaInstallContext';

describe('PWA manifest, raster PNG icons & install banner', () => {
  it('provides a valid GitHub-Pages-safe web app manifest', () => {
    const manifestPath = path.resolve(
      process.cwd(),
      'public/manifest.webmanifest',
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./#/live');
    expect(manifest.scope).toBe('./');
    expect(manifest.lang).toBe('de');

    const icons: { src: string; sizes: string; type: string; purpose: string }[] =
      manifest.icons;
    expect(icons.some((i) => i.sizes === '192x192' && i.type === 'image/png')).toBe(
      true,
    );
    expect(icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(
      true,
    );
    expect(
      icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'),
    ).toBe(true);
    expect(manifest.shortcuts.length).toBeGreaterThanOrEqual(3);
  });

  it('ships valid PNG files with PNG magic signature for all icon sizes', () => {
    const expectedPngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const files = [
      'icon-192.png',
      'icon-512.png',
      'icon-maskable-512.png',
      'apple-touch-icon-180.png',
    ];

    for (const file of files) {
      const fullPath = path.resolve(process.cwd(), 'public/icons', file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const buf = fs.readFileSync(fullPath);
      expect(buf.length).toBeGreaterThan(500);
      expect(buf.subarray(0, 8).equals(expectedPngMagic)).toBe(true);
    }
  });

  it('shows InstallAppBanner on beforeinstallprompt and calls prompt()', async () => {
    render(
      <PwaInstallProvider>
        <InstallAppBanner />
      </PwaInstallProvider>,
    );

    expect(
      screen.queryByText(/BVM Liga als App installieren/i),
    ).not.toBeInTheDocument();

    const promptSpy = vi.fn().mockResolvedValue(undefined);
    const event = new Event('beforeinstallprompt') as BeforeInstallPromptEvent;
    Object.defineProperty(event, 'platforms', { value: ['web'] });
    Object.defineProperty(event, 'prompt', { value: promptSpy });
    Object.defineProperty(event, 'userChoice', {
      value: Promise.resolve({ outcome: 'accepted', platform: 'web' }),
    });

    act(() => {
      window.dispatchEvent(event);
    });

    expect(
      screen.getByText(/BVM Liga als App installieren/i),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Installieren/i }));

    expect(promptSpy).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText(/BVM Liga als App installieren/i),
    ).not.toBeInTheDocument();
  });
});
