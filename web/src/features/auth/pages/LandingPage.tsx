import {useEffect, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {IoArrowForward} from 'react-icons/io5';
import {routes} from '@/app/routes';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import {getUser, homeRouteFor} from '../store/session';
import logo from '@/assets/images/Icon.png';
import cover from '@/assets/images/hagiangImage1.jpg';

// Entry screen of the site, shown on every visit and after logging out.
// "Start" opens the home page (the admin panel for an admin) when signed in,
// the sign-in page otherwise.
export default function LandingPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();

  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Play a short exit (content slides up and fades, the photo eases out) before
  // leaving; skipped for people who prefer reduced motion.
  const handleGetStart = () => {
    if (leaving) return;
    const user = getUser();
    const target = user ? homeRouteFor(user) : routes.Login;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      navigate(target);
      return;
    }
    setLeaving(true);
    timer.current = setTimeout(() => navigate(target), 450);
  };

  return (
    <div className="relative min-h-dvh overflow-hidden bg-brand-800">
      <img
        src={cover}
        alt=""
        className={`absolute inset-0 size-full object-cover transition-transform duration-[600ms] ease-out ${
          leaving ? 'scale-100' : 'scale-105'
        }`}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/40 to-slate-900/30" />
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-500 ease-in ${
          leaving ? 'opacity-90' : 'opacity-0'
        }`}
      />

      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col justify-between px-6 py-8 md:px-10 md:py-12">
        <div className="flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-3">
            <img src={logo} alt="" className="size-10 rounded-xl" />
            <span className="text-xl font-extrabold tracking-tight">Aloca</span>
          </div>
          <LanguageSwitcher tone="dark" />
        </div>

        <div
          className={`max-w-xl animate-fade-in pb-4 text-white transition-all duration-500 ease-in md:pb-10 ${
            leaving ? '-translate-y-6 opacity-0' : ''
          }`}>
          <span className="mb-4 inline-flex rounded-full bg-white/15 px-3 py-1 text-sm font-medium backdrop-blur">
            {t('auth.landing.badge')}
          </span>
          <h1 className="text-4xl leading-tight font-bold md:text-6xl">
            {t('auth.landing.titleLine1')}
            <br />
            {t('auth.landing.titleLine2')} <span className="text-brand-300">ALOCA</span>
          </h1>
          <p className="mt-4 text-base text-white/80 md:text-lg">
            {t('auth.landing.description')}
          </p>
          <button
            type="button"
            onClick={handleGetStart}
            disabled={leaving}
            className="btn btn-primary mt-8 h-12 px-7 text-base">
            {t('auth.landing.start')}
            <IoArrowForward size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
