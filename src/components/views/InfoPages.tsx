import React from 'react';

export const REPO_CONTACT_URL = 'https://github.com/abhineet-26/HIve/issues';
export const REPO_URL = 'https://github.com/abhineet-26/HIve';

interface InfoPageProps {
  onNavigate: (path: string) => void;
}

interface NotFoundViewProps extends InfoPageProps {
  pathname: string;
}

export const NotFoundView: React.FC<NotFoundViewProps> = ({ pathname, onNavigate }) => {
  return (
    <div className="flex-1 h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-2xl border border-[#2A384A] bg-[#151F2D] p-8 shadow-2xl text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F06B72]/15 border border-[#F06B72]/40 flex items-center justify-center">
          <span className="material-symbols-outlined text-3xl text-[#F06B72]" aria-hidden="true">wrong_location</span>
        </div>
        <div className="space-y-1.5">
          <div className="font-mono text-xs font-bold tracking-widest text-[#F06B72] uppercase">
            HTTP 404 · Sector Not Found
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Route Outside Mission Bounds
          </h1>
          <p className="text-sm text-[#9BAABD] leading-relaxed">
            No cockpit view or corridor exists at{' '}
            <code className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-[#8ad2ff] font-mono text-xs">
              {pathname}
            </code>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-4 py-2 rounded-lg bg-[#51dea3] hover:bg-[#43bd8a] text-[#0B131E] font-mono text-xs font-bold transition-colors cursor-pointer"
          >
            Return to 3D Cockpit
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/scenarios')}
            className="px-4 py-2 rounded-lg bg-[#101925] hover:bg-[#1C2C3F] border border-[#2A384A] text-[#EAF1F8] font-mono text-xs font-semibold transition-colors cursor-pointer"
          >
            Browse Scenarios
          </button>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-center gap-4 text-[11px] font-mono text-[#9BAABD]">
          <button type="button" onClick={() => onNavigate('/privacy')} className="hover:text-[#8ad2ff] cursor-pointer">
            Privacy Notice
          </button>
          <button type="button" onClick={() => onNavigate('/terms')} className="hover:text-[#8ad2ff] cursor-pointer">
            Terms &amp; Disclaimer
          </button>
          <a href={REPO_CONTACT_URL} target="_blank" rel="noreferrer" className="hover:text-[#8ad2ff]">
            Report Issue (GitHub)
          </a>
        </div>
      </div>
    </div>
  );
};

export const PrivacyView: React.FC<InfoPageProps> = ({ onNavigate }) => {
  return (
    <div className="flex-1 h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6 pb-16">
        <header className="border-b border-[#2A384A] pb-4 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs text-[#51dea3] font-bold">
            <span className="material-symbols-outlined text-base" aria-hidden="true">shield</span>
            <span>LOCAL-FIRST PRIVACY NOTICE</span>
          </div>
          <h1 className="text-2xl font-bold text-white">Privacy Policy</h1>
          <p className="text-xs font-mono text-[#9BAABD]">Last updated: 2026-12-29 · Applies to the HIVE web cockpit &amp; Express backend.</p>
        </header>

        <section className="rounded-xl border border-[#2A384A] bg-[#151F2D] p-5 space-y-2 text-sm text-[#CBD5E1] leading-relaxed">
          <h2 className="text-base font-semibold text-white font-mono">1. Zero Third-Party Tracking Cookies</h2>
          <p>
            HIVE does <strong>not</strong> use advertising trackers, third-party analytics pixels, or cross-site tracking cookies.
            Browser storage (<code className="text-[#8ad2ff]">localStorage</code>) is used strictly to remember UI acknowledgments
            (such as dismissing the local storage notice).
          </p>
        </section>

        <section className="rounded-xl border border-[#2A384A] bg-[#151F2D] p-5 space-y-2 text-sm text-[#CBD5E1] leading-relaxed">
          <h2 className="text-base font-semibold text-white font-mono">2. Server-Side API Keys &amp; AI Mission Planner</h2>
          <p>
            Provider credentials (<code className="text-[#8ad2ff]">GEMINI_API_KEY</code>) are stored exclusively on the server
            (<code className="text-[#8ad2ff]">.env.local</code> / environment variables) and are never included in browser bundles.
            When a Gemini API key is configured and you submit a command in the Copilot, your prompt and summarized swarm telemetry
            are sent to the configured Gemini model. Without a key, requests run locally using the deterministic fallback parser.
          </p>
        </section>

        <section className="rounded-xl border border-[#2A384A] bg-[#151F2D] p-5 space-y-2 text-sm text-[#CBD5E1] leading-relaxed">
          <h2 className="text-base font-semibold text-white font-mono">3. Opt-In Local In-Memory Analytics</h2>
          <p>
            Only after you acknowledge the local privacy banner does the frontend send anonymous, cookieless route-view counts to
            <code className="text-[#8ad2ff]"> POST /api/analytics/event</code>. Counters stay strictly in bounded server RAM,
            store <strong>no IP addresses or personal data</strong>, and reset when the server restarts. You can inspect aggregate
            counts at <code className="text-[#8ad2ff]">GET /api/analytics/summary</code>.
          </p>
        </section>

        <section className="rounded-xl border border-[#2A384A] bg-[#151F2D] p-5 space-y-2 text-sm text-[#CBD5E1] leading-relaxed">
          <h2 className="text-base font-semibold text-white font-mono">4. Contact &amp; Source Repository</h2>
          <p>
            HIVE is an open-source simulator project without a commercial office address. For privacy questions, security disclosures,
            or bug reports, open an issue directly on{' '}
            <a href={REPO_CONTACT_URL} target="_blank" rel="noreferrer" className="text-[#8ad2ff] underline hover:text-white">
              github.com/abhineet-26/HIve/issues
            </a>
            .
          </p>
        </section>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-4 py-2 rounded-lg bg-[#51dea3] text-[#0B131E] font-mono text-xs font-bold cursor-pointer"
          >
            Back to 3D Cockpit
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/terms')}
            className="px-4 py-2 rounded-lg bg-[#101925] border border-[#2A384A] text-[#EAF1F8] font-mono text-xs font-semibold cursor-pointer"
          >
            View Terms &amp; Disclaimer
          </button>
        </div>
      </div>
    </div>
  );
};

export const TermsView: React.FC<InfoPageProps> = ({ onNavigate }) => {
  return (
    <div className="flex-1 h-[calc(100vh-3.5rem)] overflow-y-auto bg-[#0e141c] text-[#EAF1F8] p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-6 pb-16">
        <header className="border-b border-[#2A384A] pb-4 space-y-2">
          <div className="flex items-center gap-2 font-mono text-xs text-[#F5B84B] font-bold">
            <span className="material-symbols-outlined text-base" aria-hidden="true">gavel</span>
            <span>OPEN-SOURCE &amp; SIMULATION DISCLAIMER</span>
          </div>
          <h1 className="text-2xl font-bold text-white">Terms of Use</h1>
          <p className="text-xs font-mono text-[#9BAABD]">Last updated: 2026-12-29 · License: Apache-2.0</p>
        </header>

        <section className="rounded-xl border border-[#F5B84B]/40 bg-[#F5B84B]/10 p-5 space-y-2 text-sm text-[#FDE68A] leading-relaxed">
          <h2 className="text-base font-semibold text-[#F5B84B] font-mono">1. Simulation Only — Not for Real Flight</h2>
          <p>
            HIVE is a software simulation, visualization, and research sandbox. It is <strong>not</strong> flight-certified
            and must <strong>not</strong> be connected directly to physical aircraft, autonomous vehicles, or safety-critical systems
            without independent engineering certification and regulatory approval.
          </p>
        </section>

        <section className="rounded-xl border border-[#2A384A] bg-[#151F2D] p-5 space-y-2 text-sm text-[#CBD5E1] leading-relaxed">
          <h2 className="text-base font-semibold text-white font-mono">2. License &amp; Warranty Disclaimer</h2>
          <p>
            Source code and bundled low-poly GLB assets generated by HIVE are provided under the <strong>Apache-2.0</strong> license
            on an <strong>&ldquo;AS IS&rdquo;</strong> basis, without warranties of any kind. See{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-[#8ad2ff] underline hover:text-white">
              github.com/abhineet-26/HIve
            </a>{' '}
            for full source history and asset provenance (<code className="text-[#8ad2ff]">blender/ASSET_LICENSES.md</code>).
          </p>
        </section>

        <section className="rounded-xl border border-[#2A384A] bg-[#151F2D] p-5 space-y-2 text-sm text-[#CBD5E1] leading-relaxed">
          <h2 className="text-base font-semibold text-white font-mono">3. Project Contact</h2>
          <p>
            Questions or issue reports can be submitted via{' '}
            <a href={REPO_CONTACT_URL} target="_blank" rel="noreferrer" className="text-[#8ad2ff] underline hover:text-white">
              GitHub Issues
            </a>
            .
          </p>
        </section>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="px-4 py-2 rounded-lg bg-[#51dea3] text-[#0B131E] font-mono text-xs font-bold cursor-pointer"
          >
            Back to 3D Cockpit
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/privacy')}
            className="px-4 py-2 rounded-lg bg-[#101925] border border-[#2A384A] text-[#EAF1F8] font-mono text-xs font-semibold cursor-pointer"
          >
            View Privacy Notice
          </button>
        </div>
      </div>
    </div>
  );
};
