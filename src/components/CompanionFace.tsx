import React, { useEffect, useRef, useState } from 'react';
import { CompanionIdentity, CompanionMood, FacialExpression } from '../types';
import { useMouthLevel } from '../services/mouthLevel';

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
      const ex = currentX * 12 + sacX;
      const ey = currentY * 9 + sacY;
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

  // Expression-based subtle micro-geometry
  let pupilDilation = 1.0;
  let browAngleLeft = 0;
  let browAngleRight = 0;
  let browY = 0;
  let eyeSquint = 0;
  let mouthSmile = 0;
  let headTilt = 0;
  let cheekGlowOpacity = 0.15;

  switch (expression) {
    case 'wry':
      browAngleLeft = -6;
      browAngleRight = 10;
      mouthSmile = 0.28;
      eyeSquint = 0.2;
      pupilDilation = 0.95;
      break;
    case 'inquisitive':
      browY = -7;
      browAngleLeft = 8;
      browAngleRight = 8;
      pupilDilation = 1.2;
      headTilt = 2.2;
      break;
    case 'melancholic':
      browAngleLeft = 6;
      browAngleRight = -6;
      browY = 2;
      eyeSquint = 0.3;
      mouthSmile = -0.22;
      pupilDilation = 0.92;
      cheekGlowOpacity = 0.08;
      break;
    case 'meditative':
      browY = 1;
      eyeSquint = 0.6;
      mouthSmile = 0.05;
      pupilDilation = 0.85;
      cheekGlowOpacity = 0.22;
      break;
    case 'skeptical':
      browAngleLeft = -12;
      browAngleRight = 4;
      browY = 3;
      eyeSquint = 0.35;
      mouthSmile = -0.15;
      pupilDilation = 0.9;
      break;
    case 'smirking':
      browAngleLeft = 4;
      browAngleRight = -2;
      mouthSmile = 0.35;
      eyeSquint = 0.15;
      break;
    case 'fascinated':
      pupilDilation = 1.35;
      browY = -6;
      browAngleLeft = 6;
      browAngleRight = 6;
      cheekGlowOpacity = 0.3;
      break;
    case 'focused':
    case 'piercing':
      browY = 4;
      browAngleLeft = -6;
      browAngleRight = -6;
      eyeSquint = 0.25;
      pupilDilation = 0.95;
      break;
    case 'playful':
      browAngleLeft = 8;
      browAngleRight = 8;
      mouthSmile = 0.3;
      pupilDilation = 1.1;
      cheekGlowOpacity = 0.25;
      break;
    case 'aloof':
      browY = -2;
      eyeSquint = 0.25;
      pupilDilation = 0.92;
      break;
    default:
      break;
  }

  if (isHovered) {
    pupilDilation = Math.min(1.4, pupilDilation * 1.15);
  }

  const baseMouthY = 275;
  const mouthCurveY = baseMouthY + mouthSmile * 10 + (isSpeaking ? mouthOpenness * 16 : 0);
  const mouthHeight = isSpeaking ? Math.max(6, mouthOpenness * 26) : 2.2;
  const mouthRx = 28 + mouthOpenness * 10;
  const idleMouthD = `M 215,${baseMouthY} Q 250,${baseMouthY + mouthSmile * 10} 285,${baseMouthY}`;
  const eyeRy = Math.max(3, 26 * (1 - eyeSquint));
  const irisR = 16 * pupilDilation;
  const pupilR = 7 * pupilDilation;
  // Brow tilt expressed as a rotation so expression changes glide instead of snapping.
  const browLeftDeg = (Math.atan2(browAngleLeft, 60) * 180) / Math.PI;
  const browRightDeg = (-Math.atan2(browAngleRight, 60) * 180) / Math.PI;

  // SVG geometry as CSS properties lets modern browsers ease between values;
  // older ones simply fall back to the plain attributes.
  const geo = (v: Record<string, string | number>) => v as React.CSSProperties;
  const fillBox: React.CSSProperties = { transformBox: 'fill-box', transformOrigin: 'center' };
  const eyelid = (blink: boolean): React.CSSProperties => ({
    ...fillBox,
    transform: `scaleY(${blink ? 0.06 : 1})`,
    transition: `transform ${blink ? 70 : 140}ms cubic-bezier(.4,0,.2,1)`,
  });

  const renderEye = (cx: number, stroke: string, irisRef: React.RefObject<SVGGElement | null>, id: string) => (
    <g id={id} style={eyelid(isBlinking)}>
      <ellipse
        cx={cx}
        cy="180"
        rx="40"
        ry={eyeRy}
        fill="#060914"
        stroke={stroke}
        strokeWidth="1.8"
        strokeOpacity="0.75"
        filter="url(#cleanGlow)"
        className="face-geo"
        style={geo({ ry: `${eyeRy}px` })}
      />
      <g ref={irisRef} style={{ willChange: 'transform' }}>
        <circle cx={cx} cy="180" r={irisR} fill="url(#cleanIris)" filter="url(#cleanGlow)" className="face-geo" style={geo({ r: `${irisR}px` })} />
        <circle cx={cx} cy="180" r={pupilR} fill="#030611" className="face-geo" style={geo({ r: `${pupilR}px` })} />
        <circle cx={cx - 4} cy="176" r="2.8" fill="#ffffff" opacity="0.9" />
      </g>
    </g>
  );

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={() => setIsHovered(true)}
      onTouchEnd={() => setIsHovered(false)}
      className="relative w-full flex-1 min-h-0 max-h-[74vh] flex flex-col items-center justify-center select-none overflow-hidden cursor-crosshair"
    >
      {/* Ethereal Aura Breathing */}
      <div
        className="absolute inset-0 pointer-events-none opacity-20 transition-transform duration-1000 ease-out"
        style={{ transform: `scale(${isHovered ? 1.06 : 1})` }}
      >
        <div
          className="absolute inset-0 aura-pulse"
          style={{
            background: `radial-gradient(circle at 50% 50%, ${primaryColor} 0%, ${secondaryColor} 38%, transparent 72%)`,
            filter: 'blur(75px)',
          }}
        />
      </div>

      {/* Main Minimalist Futuristic Face (gently floats while idle) */}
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
            <filter id="cleanGlow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="softAura" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="14" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <radialGradient id="cleanIris" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="45%" stopColor={primaryColor} />
              <stop offset="100%" stopColor="#040612" />
            </radialGradient>
          </defs>

          {/* Minimalist Futuristic Silhouette Contour */}
          <path
            d="M 130,175 C 130,95 180,55 250,55 C 320,55 370,95 370,175 C 370,250 320,320 250,320 C 180,320 130,250 130,175 Z"
            fill="#050814"
            fillOpacity="0.45"
            stroke={primaryColor}
            strokeWidth="1.2"
            strokeOpacity="0.22"
            filter="url(#softAura)"
            className="contour-glow"
          />

          {/* Delicate Cheekbone Light Contours */}
          <path
            d="M 125,210 Q 155,225 180,215"
            fill="none"
            stroke={primaryColor}
            strokeWidth="1.2"
            strokeOpacity={cheekGlowOpacity}
            strokeLinecap="round"
            style={{ transition: 'stroke-opacity 700ms ease' }}
          />
          <path
            d="M 375,210 Q 345,225 320,215"
            fill="none"
            stroke={secondaryColor}
            strokeWidth="1.2"
            strokeOpacity={cheekGlowOpacity}
            strokeLinecap="round"
            style={{ transition: 'stroke-opacity 700ms ease' }}
          />

          {/* Eyebrows with Asymmetrical Micro-Expression Angles */}
          <line
            x1="155"
            y1="138"
            x2="215"
            y2="138"
            stroke={primaryColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity="0.65"
            style={{
              ...fillBox,
              transform: `translateY(${browY}px) rotate(${browLeftDeg}deg)`,
              transition: 'transform 450ms cubic-bezier(.34,1.4,.64,1)',
            }}
          />
          <line
            x1="285"
            y1="138"
            x2="345"
            y2="138"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity="0.65"
            style={{
              ...fillBox,
              transform: `translateY(${browY}px) rotate(${browRightDeg}deg)`,
              transition: 'transform 450ms cubic-bezier(.34,1.4,.64,1)',
            }}
          />

          {renderEye(185, primaryColor, leftIrisRef, 'left-eye')}
          {renderEye(315, secondaryColor, rightIrisRef, 'right-eye')}

          {/* Minimalist Mouth: resting curve cross-fades into a speaking waveform */}
          <g id="clean-mouth" filter="url(#cleanGlow)">
            <g style={{ opacity: isSpeaking ? 1 : 0, transition: 'opacity 220ms ease' }}>
              <ellipse
                cx="250"
                cy={mouthCurveY}
                rx={mouthRx}
                ry={mouthHeight}
                fill="#050814"
                stroke={primaryColor}
                strokeWidth="2"
                strokeOpacity="0.9"
                className="mouth-geo"
                style={geo({ cy: `${mouthCurveY}px`, rx: `${mouthRx}px`, ry: `${mouthHeight}px` })}
              />
              <line
                x1="228"
                y1="0"
                x2="272"
                y2="0"
                stroke="#ffffff"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="mouth-geo"
                style={{
                  ...fillBox,
                  transform: `translateY(${mouthCurveY}px) scaleX(${(44 + mouthOpenness * 12) / 44})`,
                }}
              />
            </g>
            <path
              d={idleMouthD}
              fill="none"
              stroke={primaryColor}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeOpacity="0.65"
              style={geo({
                d: `path("${idleMouthD}")`,
                opacity: isSpeaking ? 0 : 1,
                transition: 'd 500ms cubic-bezier(.34,1.3,.64,1), opacity 220ms ease',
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
