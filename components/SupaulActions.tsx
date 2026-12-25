'use client';

import { TEAM_PHONE, trackedLink } from '@/lib/supaul';
import { track } from '@/lib/track';

/** Send the page to family on WhatsApp, or ask the team there. */
export default function SupaulActions() {
  const share = `शादी या पूजा की तैयारी कर रहे हैं? सुपौल और त्रिवेणीगंज के टेंट, गाड़ी, पंडित जी, सजावट और मेकअप के दाम यहाँ देखिए:\n${trackedLink('whatsapp', '', 'family')}`;
  const ask = 'नमस्ते, मुझे सुपौल / त्रिवेणीगंज में शादी या पूजा के लिए मदद चाहिए।';
  return (
    <div className="flex flex-wrap gap-3">
      <a href="#enquiry" className="inline-flex min-h-12 items-center rounded-xl bg-[#003B95] px-4 sm:px-6 text-lg font-bold text-white hover:bg-[#002b6e]">कॉल मँगवाइए</a>
      <a href={`https://wa.me/91${TEAM_PHONE}?text=${encodeURIComponent(ask)}`} target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-12 items-center rounded-xl bg-[#5B0F24] px-4 sm:px-6 text-lg font-bold text-white hover:bg-[#430a1a]">WhatsApp पर पूछिए</a>
      <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" onClick={() => track('share', { method: 'whatsapp', page: '/supaul' })}
        className="inline-flex min-h-12 items-center px-1 text-lg font-bold text-[#5B0F24] underline underline-offset-4">परिवार को भेजिए</a>
    </div>
  );
}
