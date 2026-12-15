'use client';

import { Info, Lock, Monitor, ShieldAlert, Camera } from 'lucide-react';
import type { ToolRequirement } from '@/tools/_types';
import { useCapabilities } from '@/lib/client/hooks';

/**
 * Honest capability notices (plan section 3 item 6). A tool that needs HTTPS,
 * a camera or a desktop browser says so instead of failing silently.
 */
export function CapabilityNotice({ requires }: { requires?: ToolRequirement[] }) {
  const capabilities = useCapabilities();
  if (!requires || requires.length === 0 || !capabilities.mounted) return null;

  const notices: { tone: 'warning' | 'info'; icon: typeof Info; text: string }[] = [];

  for (const requirement of requires) {
    if (requirement === 'secure-context' && !capabilities.secureContext) {
      notices.push({
        tone: 'warning',
        icon: Lock,
        text: 'This tool needs HTTPS. Over plain HTTP the browser disables Web Crypto, camera, clipboard paste and offline support. Open the app through your HTTPS address to continue.',
      });
    }
    if (requirement === 'camera') {
      if (!capabilities.secureContext) {
        notices.push({
          tone: 'warning',
          icon: Camera,
          text: 'Camera access needs HTTPS (or localhost). Until then, use an image file instead of the live camera.',
        });
      } else if (!capabilities.camera) {
        notices.push({
          tone: 'warning',
          icon: Camera,
          text: 'This browser does not expose a camera API. Image files and pasted images still work.',
        });
      }
    }
    if (requirement === 'desktop' && !window.matchMedia('(min-width: 1024px)').matches) {
      notices.push({
        tone: 'info',
        icon: Monitor,
        text: 'This tool uses screen capture, which is only available in desktop browsers. Everything else works on your phone.',
      });
    }
    if (requirement === 'webcodecs' && capabilities.mounted && typeof (window as unknown as { VideoEncoder?: unknown }).VideoEncoder === 'undefined') {
      notices.push({
        tone: 'info',
        icon: Info,
        text: 'This browser does not support WebCodecs; the tool will fall back to a slower path or refuse the file safely.',
      });
    }
  }

  if (notices.length === 0) return null;
  return (
    <div className="mb-4 space-y-2">
      {notices.map((notice, index) => {
        const Icon = notice.tone === 'warning' ? ShieldAlert : notice.icon;
        return (
          <div
            key={`${notice.text}-${index}`}
            role="status"
            className={
              notice.tone === 'warning'
                ? 'flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-900 dark:text-amber-200'
                : 'flex items-start gap-2.5 rounded-lg border border-sky-500/25 bg-sky-500/8 px-3 py-2.5 text-sm text-sky-900 dark:text-sky-200'
            }
          >
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{notice.text}</p>
          </div>
        );
      })}
    </div>
  );
}
