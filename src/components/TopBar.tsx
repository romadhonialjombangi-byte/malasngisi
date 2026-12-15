interface TopBarProps {
  activeSection: 'all' | 'archive';
  onSelectSection: (section: 'all' | 'archive') => void;
  onNewEntry: () => void;
}

function LazyCharacterLogo() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Cushion / beanbag */}
      <path
        d="M5 27.5C5 23.5 9.5 21 17.5 21C25.5 21 31 23.8 31 27.5C31 30 27.5 31.5 18 31.5C8.5 31.5 5 30 5 27.5Z"
        fill="#E2E8F0"
        stroke="#0F172A"
        strokeWidth="1.5"
      />
      {/* Slouched torso */}
      <path
        d="M11 23.5C11.5 18.5 15 16.5 19.5 17C23.5 17.5 25.5 20 25.5 24"
        fill="#DBEAFE"
        stroke="#0F172A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Head resting lazily */}
      <circle
        cx="17.5"
        cy="12"
        r="5.2"
        fill="#FFFFFF"
        stroke="#0F172A"
        strokeWidth="1.5"
      />
      {/* Messy relaxed hair tuft */}
      <path
        d="M13.5 9.2C14.5 6.8 18.5 6 21 7.6C22 8.2 22.6 9.3 22.6 10.2"
        stroke="#0F172A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Sleepy half-closed eyes */}
      <path
        d="M15.3 12C15.8 12.5 16.5 12.5 17 12"
        stroke="#0F172A"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M18.6 12C19.1 12.5 19.8 12.5 20.3 12"
        stroke="#0F172A"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Tiny yawn / relaxed smile */}
      <path
        d="M17 14.3C17.5 14.7 18.2 14.7 18.7 14.3"
        stroke="#0F172A"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      {/* Hand propping chin */}
      <path
        d="M12.5 20.5L14.2 15.2"
        stroke="#0F172A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Small floating zzz */}
      <path
        d="M25.5 7.5H28L25.5 10.5H28"
        stroke="#2563EB"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TopBar({
  activeSection,
  onSelectSection,
  onNewEntry,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('all');
          }}
          className="inline-flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          <LazyCharacterLogo />
          <span>malasngisi</span>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onSelectSection('all')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'all'
                ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-[#2563EB]'
                : 'hover:text-slate-900'
            }`}
          >
            Semua Workspace
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('archive')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'archive'
                ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-[#2563EB]'
                : 'hover:text-slate-900'
            }`}
          >
            Arsip Harian
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewEntry}
            className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            Catatan Baru
          </button>
        </div>
      </div>
    </header>
  );
}
