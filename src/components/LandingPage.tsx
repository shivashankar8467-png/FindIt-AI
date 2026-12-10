import { ArrowRight, CheckCircle2, Lock, Search, Sparkles } from 'lucide-react';
import { HERO_ATRIUM_IMAGE } from '../lib/demoData.ts';
import type { LostFoundItem } from '../shared/types.ts';
import { ItemCard } from './ItemCard.tsx';

interface LandingPageProps {
  items: LostFoundItem[];
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onEnterWorkspace: (demoMode: boolean) => void;
  onSelectItem: (item: LostFoundItem) => void;
}

export function LandingPage({
  items,
  onOpenAuth,
  onEnterWorkspace,
  onSelectItem,
}: LandingPageProps) {
  const previewItems = items.slice(0, 4);
  const openCount = items.filter((i) => i.status !== 'resolved' && i.status !== 'archived').length;
  const matchedCount = items.filter((i) => i.status === 'matched' || i.status === 'claimed').length;

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            FindIt AI
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#how-it-works"
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#recent-items"
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Browse Items
            </a>
            <a
              href="#matching-engine"
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Smart Matching
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onEnterWorkspace(true)}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Open Workspace
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="border-b border-slate-200 bg-slate-50/50">
          <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <p className="text-sm font-semibold text-blue-700 tracking-tight">
                AI-Assisted Lost &amp; Found Recovery
              </p>
              <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] max-w-xl">
                Reunite lost belongings with verified owners faster.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Upload a photograph or short description. FindIt AI analyzes visual traits,
                computes weighted matches across dates and venues, and verifies true ownership
                before handoff.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  Report Lost or Found Item
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:border-blue-400 hover:text-blue-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  Explore Demonstration Mode
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] lg:min-h-[380px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={HERO_ATRIUM_IMAGE}
                  alt="University commons and transit atrium with lost and found service signage"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 4-Column KPI Strip directly below hero split */}
        <section className="border-b border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="text-xs font-medium text-slate-500">Active Catalog Reports</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {openCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">Lost and found items indexed</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Paired &amp; Claimed</p>
              <p className="text-2xl font-bold text-blue-700 font-mono tabular-nums mt-1">
                {matchedCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">Active matches under review</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Scoring Signals</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                4 Factors
              </p>
              <p className="text-xs text-slate-500 mt-1">Visual, text, venue, and date</p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Ownership Security</p>
              <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                Private Key
              </p>
              <p className="text-xs text-slate-500 mt-1">Hidden clue verification</p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-16 border-b border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-6 space-y-10">
            <div className="max-w-2xl">
              <h2 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
                Structured intake from report to verified handoff
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Every submission captures clear physical details while keeping private ownership
                proof isolated from public browse listings.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-6 border border-slate-200 rounded-xl bg-slate-50/40 space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-blue-700">
                  <span>01. Multimodal Intake</span>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Gemini image and text extraction
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Upload a photo to extract category, primary color, brand, distinguishing marks,
                  and a structured verification prompt automatically.
                </p>
              </div>

              <div className="p-6 border border-slate-200 rounded-xl bg-slate-50/40 space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-blue-700">
                  <span>02. Weighted Matching</span>
                  <Search className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Explainable 100-point scoring
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Candidates are scored across category and visual traits, description overlap,
                  location proximity, and incident dates with real-time alerts.
                </p>
              </div>

              <div className="p-6 border border-slate-200 rounded-xl bg-slate-50/40 space-y-3">
                <div className="flex items-center justify-between text-xs font-medium text-blue-700">
                  <span>03. Verified Handoff</span>
                  <Lock className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Zero-leak ownership proof
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Finders store a hidden detail only visible to them and admins. Claimants answer
                  the prompt to prove ownership before item release.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Smart Matching Weight Transparency */}
        <section id="matching-engine" className="py-16 border-b border-slate-200 bg-slate-50/60">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-4">
              <h2 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
                Transparent weighted match scoring
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Rather than opaque guesswork, FindIt AI combines deterministic attribute checks
                with Gemini semantic comparison so reporters see exactly why two items paired.
              </p>
              <ul className="space-y-2.5 text-sm text-slate-700 pt-1">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  <span>Instant alerts when new opposite-type reports cross 55%</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  <span>Date-direction logic prioritizes items found on or after loss date</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                  <span>Admin audit queue for escalated or disputed ownership claims</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Match Score Allocation (100 Points)
              </h3>
              <div className="space-y-4">
                {[
                  {
                    label: 'Description, Tags & Gemini Semantic Alignment',
                    weight: 35,
                    detail: 'Compares visual descriptors, unique marks, and AI summaries.',
                  },
                  {
                    label: 'Category, Brand & Primary Color',
                    weight: 30,
                    detail: 'Exact category match plus brand and color verification.',
                  },
                  {
                    label: 'Location & Venue Overlap',
                    weight: 20,
                    detail: 'Building, hall, transit platform, or campus zone matching.',
                  },
                  {
                    label: 'Incident Date Proximity',
                    weight: 15,
                    detail: 'Same-day and multi-day decay curve between lost and found.',
                  },
                ].map((factor) => (
                  <div key={factor.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{factor.label}</span>
                      <span className="font-mono tabular-nums font-semibold text-blue-700">
                        {factor.weight}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-700 rounded-full"
                        style={{ width: `${factor.weight}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500">{factor.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Recent Items Preview */}
        <section id="recent-items" className="py-16 bg-white">
          <div className="max-w-7xl mx-auto px-6 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
                  Recent Lost &amp; Found reports
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Browse active items or open the workspace to search, filter, and submit reports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Browse Full Catalog
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {previewItems.map((item) => (
                <ItemCard key={item.id} item={item} onSelect={onSelectItem} />
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span className="font-semibold text-slate-700">FindIt AI</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onEnterWorkspace(true)}
              className="hover:text-slate-800 transition-colors"
            >
              Demonstration Workspace
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-800 transition-colors"
            >
              Account Sign In
            </button>
          </div>
          <span>Powered by Google Gemini &amp; Firebase</span>
        </div>
      </footer>
    </div>
  );
}
