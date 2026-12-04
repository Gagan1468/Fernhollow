import React, { useEffect, useRef, useState } from 'react';
import { ValleyEngine } from './valley/ValleyEngine';
import { ValleyAudioEngine } from './valley/AudioEngine';

type DrawerSection = 'work' | 'about' | 'journal' | 'contact' | null;

const WORK_STUDIES = [
  {
    title: 'Kauri Watershed Atlas',
    discipline: 'Ecological Mapping · Spatial Web',
    year: '2026',
    summary:
      'Interactive canopy restoration telemetry guiding community stewardship across 14,000 hectares of temperate rainforest.',
  },
  {
    title: 'Solstice Seed Archive',
    discipline: 'Living Identity · Digital Herbarium',
    year: '2025',
    summary:
      'Open-pollinated botanical catalog pairing tactile specimen photography with regional climate resilience data.',
  },
  {
    title: 'Tidepool Commons',
    discipline: 'Coastal Regeneration · Service Design',
    year: '2025',
    summary:
      'Low-carbon digital platform coordinating intertidal kelp reforestation cooperatives along the southern coast.',
  },
];

const JOURNAL_NOTES = [
  {
    date: 'Autumn 2026',
    title: 'Designing at the Speed of Soil',
    excerpt:
      'Why regenerative digital systems borrow from forest succession rather than industrial assembly lines.',
  },
  {
    date: 'Winter 2026',
    title: 'Low-Energy Shaders & Quiet WebGL',
    excerpt:
      'Building luminous real-time environments that honor battery life, hardware restraint, and stillness.',
  },
];

export default function App() {
  const valleyRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ValleyEngine | null>(null);
  const audioRef = useRef<ValleyAudioEngine | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [soundPressed, setSoundPressed] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<DrawerSection>(null);
  const [inquirySent, setInquirySent] = useState(false);
  const [inquiryName, setInquiryName] = useState('');
  const [inquiryEmail, setInquiryEmail] = useState('');
  const [inquiryMessage, setInquiryMessage] = useState('');

  useEffect(() => {
    if (!valleyRef.current) return;

    const audio = new ValleyAudioEngine();
    audio.initAudio();
    audioRef.current = audio;

    let introShown = false;
    const engine = new ValleyEngine(
      valleyRef.current,
      () => {
        setLoaded(true);
      },
      () => {
        if (!introShown) {
          introShown = true;
          setIntroDone(true);
        }
      }
    );
    engineRef.current = engine;

    return () => {
      engine.destroy();
      audio.destroy();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeDrawer) {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const openDrawer = (section: DrawerSection) => {
    setInquirySent(false);
    setActiveDrawer(section);
    engineRef.current?.startHoverTransition();
    audioRef.current?.setMuffled(true);
  };

  const closeDrawer = () => {
    setActiveDrawer(null);
    engineRef.current?.stopHoverTransition();
    audioRef.current?.setMuffled(false);
  };

  const handleSoundToggle = () => {
    const audio = audioRef.current;
    if (!audio || !audio.isInitialized) return;
    const muted = audio.toggleMute();
    setSoundPressed(!muted);
  };

  const handleGoEnter = () => {
    engineRef.current?.startHoverTransition();
    audioRef.current?.setMuffled(true);
  };

  const handleGoLeave = () => {
    if (activeDrawer) return;
    engineRef.current?.stopHoverTransition();
    audioRef.current?.setMuffled(false);
  };

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquiryName.trim() || !inquiryEmail.trim()) return;
    setInquirySent(true);
    setInquiryName('');
    setInquiryEmail('');
    setInquiryMessage('');
  };

  return (
    <>
      <div id="valley" ref={valleyRef} aria-hidden="true">
        <div className="js-canvas-container" />
      </div>

      <div className={`ui${introDone ? ' on' : ''}`} id="ui">
        <header>
          <a
            className="logo"
            href="#top"
            aria-label="Fernhollow"
            onClick={(e) => {
              e.preventDefault();
              closeDrawer();
            }}
          >
            Fernhollow
          </a>
          <nav aria-label="Main">
            <a
              href="#work"
              onClick={(e) => {
                e.preventDefault();
                openDrawer('work');
              }}
            >
              Work
            </a>
            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
                openDrawer('about');
              }}
            >
              About
            </a>
            <a
              href="#journal"
              onClick={(e) => {
                e.preventDefault();
                openDrawer('journal');
              }}
            >
              Journal
            </a>
            <a
              className="pill"
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                openDrawer('contact');
              }}
            >
              Let’s talk
            </a>
          </nav>
        </header>

        <section className={`hero${activeDrawer ? ' dimmed' : ''}`}>
          <h1>Grown, not built.</h1>
          <p className="cap">
            Rooted in nature.
            <br />
            Built for what’s next.
          </p>
          <a
            className="go"
            href="#work"
            id="go"
            aria-label="See our work"
            onPointerEnter={handleGoEnter}
            onPointerLeave={handleGoLeave}
            onClick={(e) => {
              e.preventDefault();
              openDrawer('work');
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M4 12h16M14 6l6 6-6 6" />
            </svg>
          </a>
        </section>

        <div className="corner">
          <span>Scroll to wander</span>
          <i />
          <button
            type="button"
            className="sound"
            id="sound"
            aria-pressed={soundPressed}
            aria-label="Ambient sound"
            onClick={handleSoundToggle}
          >
            <svg viewBox="0 0 24 24">
              <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5Z" />
              <path className="w" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
              <path className="x" d="m16 10 4 4m0-4-4 4" />
            </svg>
          </button>
        </div>
      </div>

      <div className={`loader${loaded ? ' gone' : ''}`} id="loader" aria-hidden={loaded}>
        <span />
      </div>

      {activeDrawer && (
        <div
          className="studio-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={activeDrawer}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDrawer();
          }}
        >
          <div className="studio-card">
            <div className="flex items-center justify-between border-b border-[#f5efe2]/15 pb-5 mb-8">
              <span className="text-xs uppercase tracking-[0.18em] text-[#f5efe2]/65">
                Fernhollow — {activeDrawer}
              </span>
              <button
                type="button"
                onClick={closeDrawer}
                className="text-xs uppercase tracking-[0.16em] text-[#f5efe2]/80 hover:text-[#f5efe2] px-3 py-1.5 border border-[#f5efe2]/25 transition-colors"
              >
                Close
              </button>
            </div>

            {activeDrawer === 'work' && (
              <div className="space-y-8">
                <h2
                  className="text-4xl font-normal tracking-tight"
                  style={{ fontFamily: 'Antonio, sans-serif' }}
                >
                  Selected Work
                </h2>
                <div className="divide-y divide-[#f5efe2]/12">
                  {WORK_STUDIES.map((item) => (
                    <article key={item.title} className="py-6 first:pt-2 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                        <h3 className="text-lg font-medium text-[#f5efe2]">{item.title}</h3>
                        <span className="text-xs text-[#f5efe2]/60">
                          {item.discipline} · {item.year}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-[#f5efe2]/75">{item.summary}</p>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {activeDrawer === 'about' && (
              <div className="space-y-6">
                <h2
                  className="text-4xl font-normal tracking-tight"
                  style={{ fontFamily: 'Antonio, sans-serif' }}
                >
                  A Regenerative Design Studio
                </h2>
                <p className="text-base leading-relaxed text-[#f5efe2]/80">
                  Fernhollow partners with ecological stewards, climate researchers, and cultural
                  institutions to craft living digital experiences, spatial interfaces, and
                  biomimetic brand systems.
                </p>
                <p className="text-sm leading-relaxed text-[#f5efe2]/65">
                  Every project begins with observation—listening to the rhythm of the terrain,
                  minimizing computational waste, and shaping interfaces that feel grown rather than
                  extruded.
                </p>
              </div>
            )}

            {activeDrawer === 'journal' && (
              <div className="space-y-8">
                <h2
                  className="text-4xl font-normal tracking-tight"
                  style={{ fontFamily: 'Antonio, sans-serif' }}
                >
                  Field Notes
                </h2>
                <div className="divide-y divide-[#f5efe2]/12">
                  {JOURNAL_NOTES.map((note) => (
                    <article key={note.title} className="py-6 first:pt-2 last:pb-0">
                      <p className="text-xs uppercase tracking-[0.14em] text-[#f5efe2]/55 mb-2">
                        {note.date}
                      </p>
                      <h3 className="text-lg font-medium text-[#f5efe2] mb-2">{note.title}</h3>
                      <p className="text-sm leading-relaxed text-[#f5efe2]/75">{note.excerpt}</p>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {activeDrawer === 'contact' && (
              <div className="space-y-6">
                <h2
                  className="text-4xl font-normal tracking-tight"
                  style={{ fontFamily: 'Antonio, sans-serif' }}
                >
                  Let’s Talk
                </h2>
                {inquirySent ? (
                  <div className="py-6 space-y-4">
                    <p className="text-base text-[#f5efe2]">
                      Thank you. Your note has been received by the studio.
                    </p>
                    <button
                      type="button"
                      onClick={closeDrawer}
                      className="inline-flex items-center px-6 py-2.5 rounded-full bg-[#f5efe2] text-[#151510] text-xs font-medium uppercase tracking-[0.14em]"
                    >
                      Return to the valley
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleInquirySubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block space-y-1.5 text-xs uppercase tracking-[0.14em] text-[#f5efe2]/70">
                        <span>Name</span>
                        <input
                          type="text"
                          required
                          value={inquiryName}
                          onChange={(e) => setInquiryName(e.target.value)}
                          placeholder="Your name"
                          className="w-full px-3.5 py-2.5 bg-black/50 border border-[#f5efe2]/20 text-sm text-[#f5efe2] placeholder:text-[#f5efe2]/35"
                        />
                      </label>
                      <label className="block space-y-1.5 text-xs uppercase tracking-[0.14em] text-[#f5efe2]/70">
                        <span>Email</span>
                        <input
                          type="email"
                          required
                          value={inquiryEmail}
                          onChange={(e) => setInquiryEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className="w-full px-3.5 py-2.5 bg-black/50 border border-[#f5efe2]/20 text-sm text-[#f5efe2] placeholder:text-[#f5efe2]/35"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1.5 text-xs uppercase tracking-[0.14em] text-[#f5efe2]/70">
                      <span>Project or inquiry</span>
                      <textarea
                        rows={3}
                        value={inquiryMessage}
                        onChange={(e) => setInquiryMessage(e.target.value)}
                        placeholder="Tell us what you are cultivating..."
                        className="w-full px-3.5 py-2.5 bg-black/50 border border-[#f5efe2]/20 text-sm text-[#f5efe2] placeholder:text-[#f5efe2]/35"
                      />
                    </label>
                    <button
                      type="submit"
                      className="inline-flex items-center px-7 py-3 rounded-full bg-[#f5efe2] text-[#151510] text-xs font-medium uppercase tracking-[0.16em] hover:-translate-y-0.5 transition-transform"
                    >
                      Send note
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
