import React, { useEffect, useRef, useState } from 'react';
import { CompanionIdentity, CompanionMood, FacialExpression } from '../types';
import { useMouthLevel } from '../services/mouthLevel';
import { frecklePositions, lookFor } from '../services/appearance';

interface CompanionFaceProps {
  identity: CompanionIdentity;
  mood: CompanionMood;
  expression: FacialExpression;
  isSpeaking: boolean;
  isIngestingBook?: boolean;
}

const CompanionFaceInner: React.FC<CompanionFaceProps> = ({
  identity,
  mood,
  expression,
  isSpeaking,
  isIngestingBook = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const leftIrisRef = useRef<SVGGElement>(null);
  const rightIrisRef = useRef<SVGGElement>(null);
  const mouthOpenness = useMouthLevel();
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);

  // Gaze tracking + micro-saccades. Runs every animation frame for buttery
  // motion, but writes transforms straight to the SVG elements instead of
  // React state, so the face never re-renders and typing stays smooth.
  useEffect(() => {
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let sacTX = 0;
    let sacTY = 0;
    let sacX = 0;
    let sacY = 0;
    let lastX = NaN;
    let lastY = NaN;
    let last = performance.now();
    let animFrame = 0;
    let saccadeTimer = 0;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const setTarget = (clientX: number, clientY: number) => {
      const { innerWidth, innerHeight } = window;
      targetX = (clientX / innerWidth - 0.5) * 2;
      targetY = (clientY / innerHeight - 0.5) * 2;
    };
    const handleMouseMove = (e: MouseEvent) => setTarget(e.clientX, e.clientY);
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) setTarget(e.touches[0].clientX, e.touches[0].clientY);
    };

    const scheduleSaccade = () => {
      saccadeTimer = window.setTimeout(() => {
        if (!reduceMotion) {
          sacTX = (Math.random() - 0.5) * 1.6;
          sacTY = (Math.random() - 0.5) * 1.2;
        }
        scheduleSaccade();
      }, Math.random() * 1800 + 1200);
    };

    const loop = (now: number) => {
      animFrame = requestAnimationFrame(loop);
      if (document.hidden) return;
      const dt = Math.min(4, (now - last) / 16.7);
      last = now;
      // Frame-rate independent easing so it feels the same on 60/90/120 Hz.
      const k = 1 - Math.pow(1 - 0.075, dt);
      const ks = 1 - Math.pow(1 - 0.35, dt);
      currentX += (targetX - currentX) * k;
      currentY += (targetY - currentY) * k;
      sacX += (sacTX - sacX) * ks;
      sacY += (sacTY - sacY) * ks;
      const ex = currentX * 6 + sacX * 0.6;
      const ey = currentY * 7 + sacY * 0.6;
      if (Math.abs(ex - lastX) < 0.01 && Math.abs(ey - lastY) < 0.01) return;
      lastX = ex;
      lastY = ey;
      const eye = `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
      if (leftIrisRef.current) leftIrisRef.current.style.transform = eye;
      if (rightIrisRef.current) rightIrisRef.current.style.transform = eye;
      if (svgRef.current) {
        svgRef.current.style.transform = `translate3d(${(currentX * 5).toFixed(2)}px, ${(currentY * 5).toFixed(2)}px, 0)`;
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    animFrame = requestAnimationFrame(loop);
    scheduleSaccade();

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchmove', handleTouchMove);
      cancelAnimationFrame(animFrame);
      clearTimeout(saccadeTimer);
    };
  }, []);

  // Organic blinks (occasionally a quick double blink)
  useEffect(() => {
    let timeoutId: number;
    const blink = (then: () => void) => {
      setIsBlinking(true);
      timeoutId = window.setTimeout(() => {
        setIsBlinking(false);
        then();
      }, 130);
    };
    const scheduleBlink = () => {
      timeoutId = window.setTimeout(() => {
        if (Math.random() < 0.18) {
          blink(() => {
            timeoutId = window.setTimeout(() => blink(scheduleBlink), 160);
          });
        } else {
          blink(scheduleBlink);
        }
      }, Math.random() * 4500 + 2600);
    };

    scheduleBlink();
    return () => clearTimeout(timeoutId);
  }, []);

  const primaryColor = identity.preferences.themeAuraHex || '#38bdf8';
  const secondaryColor = identity.preferences.secondaryAuraHex || '#818cf8';
  const look = lookFor(identity);
  const freckles = look.freckles ? frecklePositions(look.freckleSeed) : [];

  // Expression-based micro-geometry. Every face starts from a soft, friendly
  // resting smile so even "neutral" looks calm and approachable.
  let pupilDilation = 1.0;
  let browAngleLeft = 0;
  let browAngleRight = 0;
  let browY = 0;
  let eyeSquint = 0;
  let mouthSmile = 0.22;
  let headTilt = 0;
  let blush = 0.16;

  switch (expression) {
    case 'wry':
      browAngleLeft = -4;
      browAngleRight = 6;
      mouthSmile = 0.32;
      eyeSquint = 0.12;
      break;
    case 'inquisitive':
      browY = -5;
      browAngleLeft = 5;
      browAngleRight = 5;
      pupilDilation = 1.1;
      headTilt = 2.5;
      break;
    case 'melancholic':
      browAngleLeft = 5;
      browAngleRight = -5;
      browY = 1;
      eyeSquint = 0.18;
      mouthSmile = -0.12;
      blush = 0.08;
      break;
    case 'meditative':
      eyeSquint = 0.5;
      mouthSmile = 0.2;
      pupilDilation = 0.9;
      blush = 0.2;
      break;
    case 'skeptical':
      browAngleLeft = -7;
      browAngleRight = 3;
      browY = 2;
      eyeSquint = 0.18;
      mouthSmile = 0.05;
      break;
    case 'smirking':
      browAngleLeft = 3;
      mouthSmile = 0.38;
      eyeSquint = 0.1;
      break;
    case 'fascinated':
      pupilDilation = 1.18;
      browY = -5;
      browAngleLeft = 4;
      browAngleRight = 4;
      mouthSmile = 0.3;
      blush = 0.26;
      break;
    case 'focused':
    case 'piercing':
      browY = 2;
      browAngleLeft = -3;
      browAngleRight = -3;
      eyeSquint = 0.1;
      mouthSmile = 0.12;
      break;
    case 'playful':
      browAngleLeft = 5;
      browAngleRight = 5;
      mouthSmile = 0.45;
      pupilDilation = 1.06;
      blush = 0.28;
      break;
    case 'aloof':
      browY = -1;
      eyeSquint = 0.2;
      mouthSmile = 0.1;
      break;
    default:
      break;
  }

  if (isHovered) {
    pupilDilation = Math.min(1.25, pupilDilation * 1.08);
    mouthSmile = Math.max(mouthSmile, 0.35);
  }

  // Big smiles push the cheeks up into the eyes, giving "smiling eyes".
  const smileEyes = Math.max(0, mouthSmile - 0.3) * 2.2;
  const eyeCY = 182;
  const eyeW = 46;
  const eyeH = 58;
  const eyeScale = 1 - eyeSquint * 0.55;
  const baseMouthY = 266;
  const smileDepth = mouthSmile * 22;
  const idleMouthD = `M 222,${baseMouthY} Q 250,${(baseMouthY + smileDepth).toFixed(1)} 278,${baseMouthY}`;
  const mouthCurveY = baseMouthY + 4 + (isSpeaking ? mouthOpenness * 8 : 0);
  const mouthHeight = isSpeaking ? Math.max(4, mouthOpenness * 17) : 2;
  const mouthRx = 17 + mouthOpenness * 7;
  const irisR = 14 * pupilDilation;
  const pupilR = 6 * pupilDilation;
  const browLeftDeg = (Math.atan2(browAngleLeft, 60) * 180) / Math.PI;
  const browRightDeg = (-Math.atan2(browAngleRight, 60) * 180) / Math.PI;
  const frame = '#e2e8f0';

  // SVG geometry as CSS properties lets modern browsers ease between values;
  // older ones simply fall back to the plain attributes.
  const geo = (v: Record<string, string | number>) => v as React.CSSProperties;
  const fillBox: React.CSSProperties = { transformBox: 'fill-box', transformOrigin: 'center' };
  const eyelid = (blink: boolean): React.CSSProperties => ({
    ...fillBox,
    transform: `scaleY(${blink ? 0.08 : eyeScale})`,
    transition: `transform ${blink ? 70 : 220}ms cubic-bezier(.4,0,.2,1)`,
  });

  const renderEye = (cx: number, irisRef: React.RefObject<SVGGElement | null>, id: string) => (
    <g id={id}>
      <g style={eyelid(isBlinking)}>
        <rect
          x={cx - eyeW / 2}
          y={eyeCY - eyeH / 2}
          width={eyeW}
          height={eyeH}
          rx={eyeW / 2}
          fill="url(#eyeWhite)"
        />
        <g clipPath={`url(#${id}-clip)`}>
          <g ref={irisRef} style={{ willChange: 'transform' }}>
            <circle cx={cx} cy={eyeCY + 2} r={irisR} fill="url(#softIris)" className="face-geo" style={geo({ r: `${irisR}px` })} />
            <circle cx={cx} cy={eyeCY + 2} r={pupilR} fill="#0b1224" className="face-geo" style={geo({ r: `${pupilR}px` })} />
            <circle cx={cx - 5} cy={eyeCY - 4} r="3.6" fill="#ffffff" opacity="0.95" />
            <circle cx={cx + 5} cy={eyeCY + 7} r="1.6" fill="#ffffff" opacity="0.6" />
          </g>
        </g>
      </g>
      {/* Lower lid lifts into a soft crescent when smiling widely */}
      <g clipPath={`url(#${id}-clip)`}>
      <ellipse
        cx={cx}
        cy={eyeCY + eyeH / 2 + 26}
        rx={eyeW * 0.85}
        ry="24"
        fill="url(#faceFill)"
        style={{
          ...fillBox,
          transform: `translateY(${(-smileEyes * 40).toFixed(1)}px)`,
          transition: 'transform 500ms cubic-bezier(.34,1.3,.64,1)',
        }}
      />
      </g>
    </g>
  );

  const renderGlasses = () => {
    if (!look.glasses) return null;
    const temples = (
      <>
        <path d="M 134,176 L 116,170" stroke={frame} strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.7" fill="none" />
        <path d="M 366,176 L 384,170" stroke={frame} strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.7" fill="none" />
      </>
    );
    const glare = (cx: number) => (
      <path d={`M ${cx - 20},${eyeCY - 6} L ${cx - 6},${eyeCY - 22}`} stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.16" />
    );
    if (look.glasses === 'visor') {
      return (
        <g id="glasses">
          <path
            d="M 130,166 Q 130,148 152,148 L 348,148 Q 370,148 370,166 L 370,196 Q 370,214 348,214 L 152,214 Q 130,214 130,196 Z"
            fill={primaryColor}
            fillOpacity="0.1"
            stroke={primaryColor}
            strokeWidth="2"
            strokeOpacity="0.55"
          />
          <path d="M 146,156 L 354,156" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.18" />
          {temples}
        </g>
      );
    }
    let lens: (cx: number) => React.ReactNode;
    let bridge = `M 223,172 Q 250,162 277,172`;
    if (look.glasses === 'round') {
      lens = (cx) => <circle cx={cx} cy={eyeCY} r="40" />;
      bridge = `M 225,174 Q 250,163 275,174`;
    } else if (look.glasses === 'rectangle') {
      lens = (cx) => <rect x={cx - 42} y={eyeCY - 32} width="84" height="64" rx="16" />;
    } else {
      // cat-eye: outer top corners sweep upward
      lens = (cx) => {
        const outer = cx < 250 ? -1 : 1;
        const ox = cx + outer * 44;
        const ix = cx - outer * 38;
        return (
          <path
            d={`M ${ix},${eyeCY - 22} Q ${cx},${eyeCY - 34} ${ox},${eyeCY - 38} Q ${ox + outer * -2},${eyeCY + 10} ${cx + outer * 18},${eyeCY + 30} Q ${cx},${eyeCY + 38} ${ix + outer * 2},${eyeCY + 22} Q ${ix - outer * 6},${eyeCY} ${ix},${eyeCY - 22} Z`}
          />
        );
      };
    }
    return (
      <g id="glasses">
        <g fill="#ffffff" fillOpacity="0.035" stroke={frame} strokeWidth="2.6" strokeOpacity="0.78" strokeLinejoin="round">
          {lens(185)}
          {lens(315)}
        </g>
        {glare(185)}
        {glare(315)}
        <path d={bridge} stroke={frame} strokeWidth="2.6" strokeLinecap="round" strokeOpacity="0.78" fill="none" />
        {temples}
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={() => setIsHovered(true)}
      onTouchEnd={() => setIsHovered(false)}
      className="relative w-full flex-1 min-h-0 max-h-[74vh] flex flex-col items-center justify-center select-none overflow-hidden"
    >
      {/* Soft ambient aura */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.14] transition-transform duration-1000 ease-out"
        style={{ transform: `scale(${isHovered ? 1.04 : 1})` }}
      >
        <div
          className="absolute inset-0 aura-pulse"
          style={{
            background: `radial-gradient(circle at 50% 50%, ${primaryColor} 0%, ${secondaryColor} 38%, transparent 70%)`,
            filter: 'blur(75px)',
          }}
        />
      </div>

      {/* Main face (gently floats while idle) */}
      <div className="relative w-full max-w-[500px] aspect-[4/3] max-h-full min-h-0 z-10 face-enter transition-[max-height] duration-300">
      <div
        className="w-full h-full flex items-center justify-center"
        style={{
          transform: `rotate(${headTilt}deg)`,
          transition: 'transform 700ms cubic-bezier(.34,1.3,.64,1)',
        }}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 500 360"
          className="w-full h-full"
          style={{ willChange: 'transform' }}
        >
          <defs>
            <linearGradient id="faceFill" x1="0" y1="48" x2="0" y2="324" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1f2a44" />
              <stop offset="55%" stopColor="#151d33" />
              <stop offset="100%" stopColor="#0e1426" />
            </linearGradient>

            <linearGradient id="rimLight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={primaryColor} stopOpacity="0.7" />
              <stop offset="100%" stopColor={secondaryColor} stopOpacity="0.5" />
            </linearGradient>

            <radialGradient id="eyeWhite" cx="50%" cy="40%" r="65%">
              <stop offset="0%" stopColor="#f8fbff" />
              <stop offset="100%" stopColor="#dfe8f5" />
            </radialGradient>

            <radialGradient id="softIris" cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor={secondaryColor} />
              <stop offset="70%" stopColor={primaryColor} />
              <stop offset="100%" stopColor="#1e3a5f" />
            </radialGradient>

            <radialGradient id="blushFill" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fb7185" stopOpacity="1" />
              <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
            </radialGradient>

            {[185, 315].map((cx) => (
              <clipPath key={cx} id={`${cx === 185 ? 'left' : 'right'}-eye-clip`}>
                <rect x={cx - eyeW / 2} y={eyeCY - eyeH / 2} width={eyeW} height={eyeH} rx={eyeW / 2} />
              </clipPath>
            ))}
          </defs>

          {/* Side "ear" pods: a small futuristic accent */}
          <rect x="104" y="160" width="12" height="44" rx="6" fill={primaryColor} fillOpacity="0.35" />
          <rect x="384" y="160" width="12" height="44" rx="6" fill={secondaryColor} fillOpacity="0.35" />

          {/* Head: smooth glass panel with a soft rim light */}
          <path
            d="M 250,48 C 344,48 386,104 386,184 C 386,266 330,324 250,324 C 170,324 114,266 114,184 C 114,104 156,48 250,48 Z"
            fill="url(#faceFill)"
            stroke="url(#rimLight)"
            strokeWidth="1.6"
            strokeOpacity="0.55"
            className="contour-glow"
          />
          {/* Top sheen */}
          <path d="M 178,74 Q 250,52 322,74" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.07" />

          {/* Cheek blush */}
          <g style={{ opacity: blush * 2.4, transition: 'opacity 700ms ease' }}>
            <ellipse cx="160" cy="236" rx="30" ry="14" fill="url(#blushFill)" />
            <ellipse cx="340" cy="236" rx="30" ry="14" fill="url(#blushFill)" />
          </g>

          {/* Freckles */}
          {freckles.length > 0 && (
            <g id="freckles" fill="#f3c2a0" fillOpacity="0.55">
              {freckles.map((f, i) => (
                <circle key={i} cx={f.x.toFixed(1)} cy={f.y.toFixed(1)} r={f.r.toFixed(2)} />
              ))}
            </g>
          )}

          {/* Eyebrows: short, soft and rounded */}
          <line
            x1="166"
            y1="130"
            x2="206"
            y2="128"
            stroke={frame}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeOpacity="0.42"
            style={{
              ...fillBox,
              transform: `translateY(${browY}px) rotate(${browLeftDeg}deg)`,
              transition: 'transform 450ms cubic-bezier(.34,1.4,.64,1)',
            }}
          />
          <line
            x1="294"
            y1="128"
            x2="334"
            y2="130"
            stroke={frame}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeOpacity="0.42"
            style={{
              ...fillBox,
              transform: `translateY(${browY}px) rotate(${browRightDeg}deg)`,
              transition: 'transform 450ms cubic-bezier(.34,1.4,.64,1)',
            }}
          />

          {renderEye(185, leftIrisRef, 'left-eye')}
          {renderEye(315, rightIrisRef, 'right-eye')}

          {renderGlasses()}

          {/* Mole / beauty mark */}
          {look.mole && <circle cx={look.mole.x} cy={look.mole.y} r="3.2" fill="#d9a48a" fillOpacity="0.85" />}

          {/* Mouth: a gentle smile that opens softly while speaking */}
          <g id="clean-mouth">
            <g style={{ opacity: isSpeaking ? 1 : 0, transition: 'opacity 200ms ease' }}>
              <ellipse
                cx="250"
                cy={mouthCurveY}
                rx={mouthRx}
                ry={mouthHeight}
                fill="#2a1830"
                stroke={primaryColor}
                strokeWidth="1.6"
                strokeOpacity="0.7"
                className="mouth-geo"
                style={geo({ cy: `${mouthCurveY}px`, rx: `${mouthRx}px`, ry: `${mouthHeight}px` })}
              />
            </g>
            <path
              d={idleMouthD}
              fill="none"
              stroke={frame}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeOpacity="0.75"
              style={geo({
                d: `path("${idleMouthD}")`,
                opacity: isSpeaking ? 0 : 1,
                transition: 'd 500ms cubic-bezier(.34,1.3,.64,1), opacity 200ms ease',
              })}
            />
          </g>
        </svg>
      </div>
      </div>

      {/* Clean Ingesting / Absorbing Beacon */}
      {isIngestingBook && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-20">
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/70 border border-cyan-500/30 text-cyan-300 text-xs font-mono tracking-wider backdrop-blur-md animate-pulse shadow-lg">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            <span>Absorbing Literature...</span>
          </div>
        </div>
      )}
    </div>
  );
};

// Memoized so typing or streaming text doesn't force the whole face to redraw.
export const CompanionFace = React.memo(CompanionFaceInner);
