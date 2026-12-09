import { events as staticEvents } from '../data/events';
import type { EventItem, EventStatus } from '../types/content';

const VALID_STATUSES: ReadonlySet<string> = new Set(['planned', 'active', 'past']);

export function normalizeEventStatus(raw: unknown): EventStatus {
  const s = String(raw || '').toLowerCase();
  return VALID_STATUSES.has(s) ? (s as EventStatus) : 'planned';
}

export function normalizeApiEvent(e: any): EventItem {
  const rawImg = typeof e?.image_url === 'string' && e.image_url.trim()
    ? e.image_url.trim()
    : '/images/events/coffeetalk.png';
  return {
    id: String(e?.id ?? e?.slug ?? ''),
    slug: String(e?.slug ?? '').trim(),
    title: {
      tr: String(e?.title_tr || ''),
      en: String(e?.title_en || e?.title_tr || ''),
    },
    summary: {
      tr: String(e?.summary_tr || ''),
      en: String(e?.summary_en || e?.summary_tr || ''),
    },
    description: {
      tr: String(e?.description_tr || ''),
      en: String(e?.description_en || e?.description_tr || ''),
    },
    category: {
      tr: String(e?.category_tr || 'Etkinlik'),
      en: String(e?.category_en || e?.category_tr || 'Event'),
    },
    date: typeof e?.date === 'string' && e.date.trim() ? e.date.trim() : undefined,
    location: {
      tr: String(e?.location_tr || 'Konum güncellenecek'),
      en: String(e?.location_en || e?.location_tr || 'To be announced'),
    },
    image: rawImg,
    status: normalizeEventStatus(e?.status),
    isFeatured: Boolean(e?.is_featured),
    showDetails: Boolean(e?.show_details),
    applicationUrl: typeof e?.application_url === 'string' && e.application_url.trim()
      ? e.application_url.trim()
      : undefined,
  };
}

export async function getAllBuildEvents(): Promise<EventItem[]> {
  const bySlug = new Map<string, EventItem>();
  for (const item of staticEvents) {
    bySlug.set(item.slug, item);
  }

  try {
    const res = await fetch('https://admin.sastek.org/api/events', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const apiEvents = await res.json();
      if (Array.isArray(apiEvents)) {
        for (const raw of apiEvents) {
          if (raw?.is_active === 0 || raw?.is_active === false) continue;
          const normalized = normalizeApiEvent(raw);
          if (!normalized.slug) continue;
          const existing = bySlug.get(normalized.slug);
          bySlug.set(normalized.slug, {
            ...existing,
            ...normalized,
            date: normalized.date ?? existing?.date,
            applicationUrl: normalized.applicationUrl ?? existing?.applicationUrl,
          });
        }
      }
    }
  } catch {
    // Fallback to static events when API is unreachable at build time
  }

  return Array.from(bySlug.values());
}
