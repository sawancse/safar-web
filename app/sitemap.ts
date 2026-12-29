import type { MetadataRoute } from 'next';
import { cityPageUrl, storefrontUrl, vendorCities, verifiedListings } from '@/lib/service-seo';
import { PUJAS } from './services/pandit/catalog';

export const revalidate = 3600;

const BASE = 'https://bhramankaro.com';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Static pages
  const staticPages = [
    '', '/search', '/experiences', '/cooks', '/buy', '/buy/search',
    '/aashray', '/aashray/donate', '/aashray/host', '/aashray/ngo',
    '/medical', '/looking-for', '/projects', '/auth', '/whatsapp',
    '/services', '/enquiry', '/supaul', '/tent', '/services/search', '/services/live-music', '/services/pandit',
  ].map((path) => ({
    url: `${BASE}${path}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: path === '' ? 1 : 0.8,
  }));

  // Dynamic listings from API
  let listingUrls: MetadataRoute.Sitemap = [];
  try {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
    const res = await fetch(`${API_URL}/api/v1/listings?size=500&status=VERIFIED`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const data = await res.json();
      const listings = data?.content || [];
      listingUrls = listings.map((l: any) => ({
        url: `${BASE}/listings/${l.id}`,
        lastModified: l.updatedAt || l.createdAt || new Date(),
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }));
    }
  } catch {
    // Silently fail — sitemap still works with static pages
  }

  // Dynamic experiences
  let experienceUrls: MetadataRoute.Sitemap = [];
  try {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
    const res = await fetch(`${API_URL}/api/v1/experiences?size=200`, {
      next: { revalidate: 3600 },
    });
    if (res.ok) {
      const data = await res.json();
      const experiences = data?.content || [];
      experienceUrls = experiences.map((e: any) => ({
        url: `${BASE}/experiences/${e.id}`,
        lastModified: e.createdAt || new Date(),
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      }));
    }
  } catch {}

  // Service vendors: each verified storefront, and one city page per (type, city) they serve.
  const vendors = await verifiedListings();
  const storefrontUrls: MetadataRoute.Sitemap = vendors.map(l => ({
    url: `${BASE}${storefrontUrl(l)}`,
    lastModified: l.updatedAt || l.createdAt || new Date(),
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));
  const cityPages = new Set<string>();
  for (const l of vendors) {
    for (const c of vendorCities(l)) {
      const u = cityPageUrl(l.serviceType, c);
      if (u) cityPages.add(u);
    }
  }
  const cityUrls: MetadataRoute.Sitemap = Array.from(cityPages).map(u => ({
    url: `${BASE}${u}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: 0.8,
  }));

  const pujaUrls: MetadataRoute.Sitemap = PUJAS.map(p => ({
    url: `${BASE}/services/pandit/${p.key}`,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  return [...staticPages, ...pujaUrls, ...cityUrls, ...storefrontUrls, ...listingUrls, ...experienceUrls];
}
