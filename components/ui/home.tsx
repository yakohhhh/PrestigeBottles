'use client';

import {
  useEffect,
  useRef,
  useState,
  ReactNode,
  TouchEvent,
  WheelEvent,
} from 'react';
import Image, { getImageProps } from 'next/image';
import { motion } from 'framer-motion';

interface ScrollExpandMediaProps {
  mediaSrc: string;
  bgImageSrc?: string;
  bgVideoSrc?: string;
  title?: string;
  date?: string;
  scrollToExpand?: string;
  textBlend?: boolean;
  children?: ReactNode;
}

const ScrollExpandMedia = ({
  mediaSrc,
  bgImageSrc,
  bgVideoSrc,
  title,
  date,
  scrollToExpand,
  textBlend,
  children,
}: ScrollExpandMediaProps) => {
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [showContent, setShowContent] = useState<boolean>(false);
  const [mediaFullyExpanded, setMediaFullyExpanded] = useState<boolean>(false);
  const [touchStartY, setTouchStartY] = useState<number>(0);
  const [isMobileState, setIsMobileState] = useState<boolean>(false);

  // Poster optimisé par next/image, sans preload : le LCP est le texte du hero, pas l'image.
  const posterSrc =
    bgVideoSrc && bgImageSrc
      ? getImageProps({ src: bgImageSrc, alt: '', width: 1920, height: 1080 }).props.src
      : undefined;

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScrollProgress(0);
    setShowContent(false);
    setMediaFullyExpanded(false);
  }, [mediaSrc]);

  useEffect(() => {
    // Les boîtes de dialogue (tiroir panier, menu, vérification d'âge) sont des
    // portails au-dessus du hero : leurs gestes leur reviennent, sinon leur
    // contenu ne défile plus et chaque cran de molette déplie le hero derrière.
    const inDialog = (target: EventTarget | null) =>
      target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"]') !== null;

    const handleWheel = (e: WheelEvent) => {
      if (inDialog(e.target)) return;
      if (mediaFullyExpanded && e.deltaY < 0 && window.scrollY <= 5) {
        setMediaFullyExpanded(false);
        e.preventDefault();
      } else if (!mediaFullyExpanded) {
        e.preventDefault();
        const scrollDelta = e.deltaY * 0.0009;
        const newProgress = Math.min(
          Math.max(scrollProgress + scrollDelta, 0),
          1
        );
        setScrollProgress(newProgress);

        if (newProgress >= 1) {
          setMediaFullyExpanded(true);
          setShowContent(true);
        } else if (newProgress < 0.75) {
          setShowContent(false);
        }
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (inDialog(e.target)) return;
      setTouchStartY(e.touches[0].clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchStartY || inDialog(e.target)) return;

      const touchY = e.touches[0].clientY;
      const deltaY = touchStartY - touchY;

      if (mediaFullyExpanded && deltaY < -20 && window.scrollY <= 5) {
        setMediaFullyExpanded(false);
        e.preventDefault();
      } else if (!mediaFullyExpanded) {
        e.preventDefault();
        const scrollFactor = deltaY < 0 ? 0.008 : 0.005;
        const scrollDelta = deltaY * scrollFactor;
        const newProgress = Math.min(
          Math.max(scrollProgress + scrollDelta, 0),
          1
        );
        setScrollProgress(newProgress);

        if (newProgress >= 1) {
          setMediaFullyExpanded(true);
          setShowContent(true);
        } else if (newProgress < 0.75) {
          setShowContent(false);
        }

        setTouchStartY(touchY);
      }
    };

    const handleTouchEnd = (): void => {
      setTouchStartY(0);
    };

    // Molette et tactile sont déjà bloqués tant que le hero est replié : un scroll ici vient d'une ancre
    // (navbar), du clavier ou d'une restauration de position. On déplie au lieu d'annuler le saut.
    const handleScroll = (): void => {
      if (!mediaFullyExpanded && window.scrollY > 0) {
        setScrollProgress(1);
        setMediaFullyExpanded(true);
        setShowContent(true);
      }
    };

    window.addEventListener('wheel', handleWheel as unknown as EventListener, {
      passive: false,
    });
    window.addEventListener('scroll', handleScroll as EventListener);
    window.addEventListener(
      'touchstart',
      handleTouchStart as unknown as EventListener,
      { passive: false }
    );
    window.addEventListener(
      'touchmove',
      handleTouchMove as unknown as EventListener,
      { passive: false }
    );
    window.addEventListener('touchend', handleTouchEnd as EventListener);

    return () => {
      window.removeEventListener(
        'wheel',
        handleWheel as unknown as EventListener
      );
      window.removeEventListener('scroll', handleScroll as EventListener);
      window.removeEventListener(
        'touchstart',
        handleTouchStart as unknown as EventListener
      );
      window.removeEventListener(
        'touchmove',
        handleTouchMove as unknown as EventListener
      );
      window.removeEventListener('touchend', handleTouchEnd as EventListener);
    };
  }, [scrollProgress, mediaFullyExpanded, touchStartY]);

  // Page ouverte ou rechargée déjà défilée (lien /#tarifs, position restaurée) :
  // le défilement a eu lieu avant l'hydratation, aucun événement scroll ne
  // suivra. On déplie à la prochaine image, sinon le contenu reste invisible.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (window.scrollY > 0) {
        setScrollProgress(1);
        setMediaFullyExpanded(true);
        setShowContent(true);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const checkIfMobile = (): void => {
      setIsMobileState(window.innerWidth < 768);
    };

    checkIfMobile();
    window.addEventListener('resize', checkIfMobile);

    return () => window.removeEventListener('resize', checkIfMobile);
  }, []);

  // La vidéo (~10 Mo) n'est branchée qu'après le load : elle ne concurrence plus le poster ni le JS critique.
  const [videoSrc, setVideoSrc] = useState<string>();
  useEffect(() => {
    if (!bgVideoSrc) return;
    // Mouvement réduit demandé : le poster suffit, la vidéo n'est pas chargée.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const start = () => setVideoSrc(bgVideoSrc);
    if (document.readyState === 'complete') {
      // Page déjà chargée : branchement à la prochaine image, pas pendant l'effet.
      const frame = requestAnimationFrame(start);
      return () => cancelAnimationFrame(frame);
    }
    window.addEventListener('load', start, { once: true });
    return () => window.removeEventListener('load', start);
  }, [bgVideoSrc]);

  useEffect(() => {
    if (!bgVideoRef.current || !videoSrc) return;
    bgVideoRef.current.muted = true;
    bgVideoRef.current.volume = 0;

    const p = bgVideoRef.current.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
      });
    }
  }, [videoSrc]);

  const mediaWidth = 300 + scrollProgress * (isMobileState ? 650 : 1250);
  const mediaHeight = 400 + scrollProgress * (isMobileState ? 200 : 400);
  const textTranslateX = scrollProgress * (isMobileState ? 180 : 150);

  return (
    <div
      ref={sectionRef}
      className='transition-colors duration-700 ease-in-out overflow-x-clip'
    >
      <section className='relative flex flex-col items-center justify-start min-h-[100dvh] bg-ink'>
        <div className='relative w-full flex flex-col items-center min-h-[100dvh]'>
          {/* Background (video ou image) */}
          <motion.div
            className='absolute inset-0 z-0 h-full'
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 - scrollProgress }}
            transition={{ duration: 0.1 }}
          >
            {bgVideoSrc ? (
              <video
                ref={bgVideoRef}
                src={videoSrc}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                poster={posterSrc}
                className="w-screen h-screen object-cover"
              />
            ) : (
              bgImageSrc && (
                <Image
                  src={bgImageSrc}
                  alt="Background"
                  width={1920}
                  height={1080}
                  className="w-screen h-screen"
                  style={{ objectFit: 'cover', objectPosition: 'center' }}
                  preload
                />
              )
            )}

            <div className='absolute inset-0 bg-linear-to-b from-black/30 via-black/15 to-black/45' />
          </motion.div>

          <div className='w-full flex flex-col items-center justify-start relative z-10'>
            <div className='flex flex-col items-center justify-center w-full h-[100dvh] relative'>
              {/* On masque la photo/preview si une video de background est utilisee */}
              {!bgVideoSrc && (
                <div
                  className='absolute z-0 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 transition-none rounded-2xl'
                  style={{
                    width: `${mediaWidth}px`,
                    height: `${mediaHeight}px`,
                    maxWidth: '95vw',
                    maxHeight: '85vh',
                    boxShadow: '0px 0px 50px rgba(0, 0, 0, 0.3)',
                  }}
                >
                  <div className='relative w-full h-full'>
                    <Image
                      src={mediaSrc}
                      alt={title || 'Media content'}
                      fill
                      className='object-cover rounded-xl'
                      preload
                    />

                    <motion.div
                      className='absolute inset-0 bg-black/50 rounded-xl'
                      initial={{ opacity: 0.7 }}
                      animate={{ opacity: 0.7 - scrollProgress * 0.3 }}
                      transition={{ duration: 0.2 }}
                    />
                    <div className='absolute inset-0 bg-black/25' />
                  </div>

                  <div className='flex flex-col items-center text-center relative z-10 mt-4 transition-none'>
                    {date && (
                      <p
                        className='text-2xl text-white/80 drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]'
                        style={{ transform: `translateX(-${textTranslateX}vw)` }}
                      >
                        {date}
                      </p>
                    )}
                    {scrollToExpand && (
                      <p
                        className='text-white/70 font-medium text-center drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]'
                        style={{ transform: `translateX(${textTranslateX}vw)` }}
                      >
                        {scrollToExpand}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Texte au centre sur la video */}
              <div
                className={`flex items-center justify-center text-center w-full relative z-10 transition-none ${
                  textBlend ? 'mix-blend-difference' : 'mix-blend-normal'
                }`}
              >
                <motion.h2
                  className="max-w-[92vw] px-4 text-balance font-display font-light uppercase text-white text-[clamp(2.2rem,6vw,6.5rem)] leading-[1.05] tracking-[0.14em] pl-[0.14em] drop-shadow-[0_10px_40px_rgba(0,0,0,0.45)]"
                  style={{ transform: `translateY(${scrollProgress * -10}px)` }}
                >
                  {title}
                </motion.h2>
              </div>

              {/* Date + scroll hint centres (quand il n'y a pas la card) */}
              {bgVideoSrc && (
                <div className='mt-6 flex flex-col items-center text-center relative z-10 transition-none'>
                  {date && (
                    <p className='font-display italic font-light text-xl md:text-3xl text-white/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]'>
                      {date}
                    </p>
                  )}
                  {scrollToExpand && (
                    <p className='mt-16 flex flex-col items-center gap-4 text-[0.65rem] uppercase tracking-[0.32em] text-white/75'>
                      {scrollToExpand}
                      {/* Filet vertical qui s'écoule : invite au défilement, coupé en reduced-motion. */}
                      <span aria-hidden className='relative h-14 w-px overflow-hidden bg-white/20'>
                        <span className='absolute inset-x-0 top-0 h-1/2 bg-white motion-safe:animate-[scroll-cue_2.2s_cubic-bezier(0.77,0,0.175,1)_infinite]' />
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>

            <motion.section
              className='flex flex-col w-full'
              initial={{ opacity: 0 }}
              animate={{ opacity: showContent ? 1 : 0 }}
              transition={{ duration: 0.7 }}
            >
              {children}
            </motion.section>
          </div>
        </div>
      </section>
    </div>
  );
};

export default ScrollExpandMedia;
