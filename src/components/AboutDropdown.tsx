import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

interface AboutDropdownProps {
  isOpen: boolean;
  onClose: () => void;
}

type AboutTabId = 'about-revos' | 'about-the-founder' | 'contact';

interface AboutItem {
  title: string;
  description: string;
  link?: string;
}

interface TabContent {
  id: AboutTabId;
  label: string;
  columns: AboutItem[][];
}

const ABOUT_TABS: TabContent[] = [
  {
    id: 'about-revos',
    label: 'About RevOS',
    columns: [
      // Column 1
      [
        {
          title: 'About RevOS',
          description: 'Mission, vision, philosophy, platform, and principles.',
          link: '/about/aboutRevos',
        },
      ],
      // Column 2
      [],
      // Column 3
      [],
    ],
  },
  {
    id: 'about-the-founder',
    label: 'About the Founder',
    columns: [
      // Column 1
      [
        {
          title: 'About Founder',
          description: 'Why the RevOS is created and the thinking behind the RevOS.',
          link: '/about/aboutFounder',
        },
        {
          title: 'Insights',
          description: 'Practical perspectives on revenue growth.',
          link: '/about/founderInsights',
        },
      ],
      // Column 2
      [
        {
          title: 'Founder Profile',
          description: 'Professional history, expertise, and career achievements.',
          link: '/about/founderProfile',
        },
        {
          title: 'Research',
          description: 'Evidence-based research shaping revenue growth.',
          link: '/about/founderResearch',
        },
      ],
      // Column 3
      [
        {
          title: 'Business Impact',
          description: 'Evidence of professional impact and business outcomes.',
          link: '/about/founderImpact',
        },
      ],
    ],
  },
  {
    id: 'contact',
    label: 'Contact',
    columns: [
      // Column 1
      [
        {
          title: 'Contact',
          description: 'Connect with RevOS to explore collaboration opportunities.',
          link: '/about/contact',
        },
      ],
      // Column 2
      [],
      // Column 3
      [],
    ],
  },
];

export const AboutDropdown: React.FC<AboutDropdownProps> = ({ isOpen, onClose }) => {
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<AboutTabId>('about-revos');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.classList.add('about-dropdown-open');
    } else {
      document.body.classList.remove('about-dropdown-open');
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('about-dropdown-open');
    };
  }, [isOpen, onClose]);

  const lineStyle: React.CSSProperties = {
    borderColor: 'color-mix(in srgb, var(--text-hero-primary) 15%, transparent)',
  };

  const currentTabContent = ABOUT_TABS.find(t => t.id === activeTab) || ABOUT_TABS[0];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Background backdrop blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 top-16 bg-black/40 backdrop-blur-sm z-40 pointer-events-auto"
            aria-hidden="true"
          />

          <div className="absolute top-full left-0 right-0 w-full flex justify-center px-3 sm:px-6 lg:px-8 pt-2 pb-4 sm:pb-6 z-50 pointer-events-none">
            <style>{`
              .about-nav-item .about-nav-subtitle {
                color: color-mix(in srgb, var(--text-hero-primary) 70%, transparent);
                transition: color 0.15s ease-in-out;
              }
              .about-nav-item:hover .about-nav-subtitle,
              .about-nav-item:active .about-nav-subtitle {
                color: color-mix(in srgb, var(--text-hero-primary) 100%, transparent);
              }
              .about-nav-item .about-nav-desc {
                color: color-mix(in srgb, var(--text-hero-primary) 35%, transparent);
                transition: color 0.15s ease-in-out;
              }
              .about-nav-item:hover .about-nav-desc,
              .about-nav-item:active .about-nav-desc {
                color: color-mix(in srgb, var(--text-hero-primary) 65%, transparent);
              }
              .about-dropdown-scroll {
                scrollbar-width: thin;
                scrollbar-color: color-mix(in srgb, var(--accent) 30%, transparent) transparent;
              }
              .about-dropdown-scroll::-webkit-scrollbar {
                width: 4px;
              }
              .about-dropdown-scroll::-webkit-scrollbar-track {
                background: transparent;
              }
              .about-dropdown-scroll::-webkit-scrollbar-thumb {
                background: color-mix(in srgb, var(--accent) 30%, transparent);
                border-radius: 9999px;
              }
              .about-dropdown-scroll::-webkit-scrollbar-thumb:hover {
                background: var(--accent);
              }
              .no-scrollbar::-webkit-scrollbar {
                display: none;
              }
              .no-scrollbar {
                -ms-overflow-style: none;
                scrollbar-width: none;
              }
            `}</style>
            <motion.div
              ref={dropdownRef}
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-5xl rounded-2xl sm:rounded-[24px] border-2 border-accent bg-bg-hero-surface p-4 sm:p-6 md:p-8 lg:px-10 lg:py-7 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.5)] backdrop-blur-2xl pointer-events-auto max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain about-dropdown-scroll"
              style={{
                backgroundColor: 'var(--bg-hero-surface)',
                borderColor: 'var(--accent)',
              }}
            >
              {/* Mobile/Tablet Close Button */}
              <button
                type="button"
                onClick={onClose}
                className="md:hidden absolute top-3 right-3 p-1.5 rounded-full text-text-hero-primary/50 hover:text-accent hover:bg-white/5 active:bg-white/10 transition-colors z-10 cursor-pointer"
                aria-label="Close About menu"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Horizontal Category Tabs */}
              <div className="flex items-center gap-2.5 sm:gap-4 w-full mb-6 sm:mb-8 overflow-x-auto no-scrollbar py-1">
                {ABOUT_TABS.map((tab) => {
                  const isActive = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={
                        isActive
                          ? "flex-1 min-w-fit px-4 sm:px-6 py-2 sm:py-2.5 rounded-full bg-accent text-white font-medium text-xs sm:text-sm lg:text-base text-left transition-all duration-300 shadow-sm cursor-pointer whitespace-nowrap"
                          : "flex-shrink-0 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-full border border-accent text-accent font-medium text-xs sm:text-sm lg:text-base text-center transition-all duration-300 hover:bg-accent/10 active:bg-accent/20 cursor-pointer whitespace-nowrap"
                      }
                      style={
                        isActive
                          ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                          : { borderColor: 'var(--accent)', color: 'var(--accent)' }
                      }
                      aria-selected={isActive}
                      role="tab"
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Tab Content: 3 Columns Layout */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 md:gap-7 lg:gap-10 min-h-[140px]"
                >
                  {currentTabContent.columns.map((columnItems, colIdx) => (
                    <div key={colIdx} className="flex flex-col space-y-4 sm:space-y-5">
                      {columnItems.map((item, itemIdx) => (
                        <div key={itemIdx} className="space-y-2">
                          <Link
                            to={item.link || '#'}
                            onClick={(e) => {
                              if (!item.link || item.link === '#') {
                                e.preventDefault();
                              } else {
                                onClose();
                              }
                            }}
                            className="about-nav-item group block p-1 -m-1 sm:p-0 sm:m-0 rounded-lg active:bg-white/5 transition-all cursor-pointer"
                          >
                            <h4 className="about-nav-subtitle text-sm sm:text-base lg:text-lg font-medium font-sans leading-tight">
                              {item.title}
                            </h4>
                            <p className="about-nav-desc text-xs sm:text-xs md:text-xs lg:text-sm font-sans mt-1 leading-normal">
                              {item.description}
                            </p>
                          </Link>
                          {/* Bottom line separator */}
                          <div className="pt-2 border-b" style={lineStyle} />
                        </div>
                      ))}
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
};
