import React, { useEffect, useRef, useState } from 'react';
import { CompanionIdentity, CompanionMood, FacialExpression } from '../types';
import { isLowEndDevice } from '../services/deviceProfile';

interface CompanionFaceProps {
  identity: CompanionIdentity;
  mood: CompanionMood;
  expression: FacialExpression;
  isSpeaking: boolean;
  mouthOpenness: number;
  isIngestingBook?: boolean;
}

export const CompanionFace: React.FC<CompanionFaceProps> = ({
  identity,
  mood,
  expression,
  isSpeaking,
  mouthOpenness,
  isIngestingBook = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [ambientPulse, setAmbientPulse] = useState<number>(0);
  const [microSaccade, setMicroSaccade] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState<boolean>(false);

  // Smooth gaze tracking + ambient breathing in ONE throttled loop.
  // Re-rendering the face every animation frame froze low-end phones, so this
  // runs at ~24 fps (~12 fps on low-memory devices) and skips idle frames.
  useEffect(() => {
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let lastX = 0;
    let lastY = 0;
    let t = 0;
    let last = 0;
    let lastPulse = 0;
    let animFrame: number;
    const frameMs = isLowEndDevice() ? 80 : 42;

    const handleMouseMove = (e: MouseEvent) => {
      const { innerWidth, innerHeight } = window;
      targetX = (e.clientX / innerWidth - 0.5) * 2;
      targetY = (e.clientY / innerHeight - 0.5) * 2;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        const { innerWidth, innerHeight } = window;
        targetX = (e.touches[0].clientX / innerWidth - 0.5) * 2;
        targetY = (e.touches[0].clientY / innerHeight - 0.5) * 2;
      }
    };

    const loop = (now: number) => {
      animFrame = requestAnimationFrame(loop);
      if (now - last < frameMs) return;
      const dt = Math.min(4, (now - last) / 16.7);
      last = now;
      currentX += (targetX - currentX) * Math.min(1, 0.08 * dt);
      currentY += (targetY - currentY) * Math.min(1, 0.08 * dt);
      t += 0.02 * dt;
      const pulse = Math.sin(t) * 0.5 + 0.5;
      if (Math.abs(currentX - lastX) > 0.004 || Math.abs(currentY - lastY) > 0.004) {
        lastX = currentX;
        lastY = currentY;
        setGaze({ x: currentX, y: currentY });
      }
      if (Math.abs(pulse - lastPulse) > 0.02) {
        lastPulse = pulse;
        setAmbientPulse(pulse);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    animFrame = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchmove', handleTouchMove);
      cancelAnimationFrame(animFrame);
    };
  }, []);

  // Organic blinks
  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      // Each companion has its own blink rhythm.
      const rate = identity.persona?.blinkRate || 1;
      const nextBlink = (Math.random() * 4500 + 2600) / rate;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, nextBlink);
    };

    scheduleBlink();
    return () => clearTimeout(timeoutId);
  }, [identity.persona?.blinkRate]);

  // Subtle living micro-saccades (natural involuntary optical adjustments)
  useEffect(() => {
    let interval: number;
    const triggerSaccade = () => {
      const nextMs = Math.random() * 1800 + 1200;
      interval = window.setTimeout(() => {
        const sx = (Math.random() - 0.5) * 1.6;
        const sy = (Math.random() - 0.5) * 1.2;
        setMicroSaccade({ x: sx, y: sy });
        triggerSaccade();
      }, nextMs);
    };

    triggerSaccade();
    return () => clearTimeout(interval);
  }, []);

  const primaryColor = identity.preferences.themeAuraHex || '#38bdf8';
  const secondaryColor = identity.preferences.secondaryAuraHex || '#818cf8';

  // Eye gaze offsets with micro-saccades
  const eyeShiftX = gaze.x * 12 + microSaccade.x;
  const eyeShiftY = gaze.y * 9 + microSaccade.y;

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

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={() => setIsHovered(true)}
      onTouchEnd={() => setIsHovered(false)}
      className="relative w-full flex-1 min-h-[380px] max-h-[74vh] flex flex-col items-center justify-center select-none overflow-hidden cursor-crosshair"
    >
      {/* Ethereal Aura Breathing */}
      <div
        className="absolute inset-0 pointer-events-none transition-all duration-1000 opacity-20"
        style={{
          background: `radial-gradient(circle at 50% 50%, ${primaryColor} 0%, ${secondaryColor} 38%, transparent 72%)`,
          filter: 'blur(75px)',
          transform: `scale(${1 + ambientPulse * 0.05 + (isHovered ? 0.05 : 0)})`,
        }}
      />

      {/* Main Minimalist Futuristic Face */}
      <div
        className="relative w-full max-w-[500px] aspect-[4/3] flex items-center justify-center z-10 transition-transform duration-500"
        style={{
          transform: `rotate(${headTilt}deg)`,
        }}
      >
        <svg
          viewBox="0 0 500 360"
          className="w-full h-full transition-transform duration-300"
          style={{
            transform: `translate3d(${gaze.x * 5}px, ${gaze.y * 5}px, 0)`,
          }}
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
          />

          {/* Delicate Cheekbone Light Contours */}
          <path
            d="M 125,210 Q 155,225 180,215"
            fill="none"
            stroke={primaryColor}
            strokeWidth="1.2"
            strokeOpacity={cheekGlowOpacity}
            strokeLinecap="round"
            className="transition-opacity duration-700"
          />
          <path
            d="M 375,210 Q 345,225 320,215"
            fill="none"
            stroke={secondaryColor}
            strokeWidth="1.2"
            strokeOpacity={cheekGlowOpacity}
            strokeLinecap="round"
            className="transition-opacity duration-700"
          />

          {/* Eyebrows with Asymmetrical Micro-Expression Angles */}
          <line
            x1="155"
            y1={138 + browY - browAngleLeft * 0.5}
            x2="215"
            y2={138 + browY + browAngleLeft * 0.5}
            stroke={primaryColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity="0.65"
            className="transition-all duration-300"
          />

          <line
            x1="285"
            y1={138 + browY + browAngleRight * 0.5}
            x2="345"
            y2={138 + browY - browAngleRight * 0.5}
            stroke={secondaryColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity="0.65"
            className="transition-all duration-300"
          />

          {/* LEFT EYE */}
          <g id="left-eye" className="transition-all duration-150">
            <ellipse
              cx="185"
              cy="180"
              rx="40"
              ry={isBlinking ? 1.5 : Math.max(3, 26 * (1 - eyeSquint))}
              fill="#060914"
              stroke={primaryColor}
              strokeWidth="1.8"
              strokeOpacity="0.75"
              filter="url(#cleanGlow)"
            />

            {!isBlinking && (
              <>
                {/* Iris */}
                <circle
                  cx={185 + eyeShiftX}
                  cy={180 + eyeShiftY}
                  r={16 * pupilDilation}
                  fill="url(#cleanIris)"
                  filter="url(#cleanGlow)"
                />

                {/* Pupil */}
                <circle
                  cx={185 + eyeShiftX}
                  cy={180 + eyeShiftY}
                  r={7 * pupilDilation}
                  fill="#030611"
                />

                {/* Specular Glimmer */}
                <circle
                  cx={181 + eyeShiftX}
                  cy={176 + eyeShiftY}
                  r="2.8"
                  fill="#ffffff"
                  opacity="0.9"
                />
              </>
            )}
          </g>

          {/* RIGHT EYE */}
          <g id="right-eye" className="transition-all duration-150">
            <ellipse
              cx="315"
              cy="180"
              rx="40"
              ry={isBlinking ? 1.5 : Math.max(3, 26 * (1 - eyeSquint))}
              fill="#060914"
              stroke={secondaryColor}
              strokeWidth="1.8"
              strokeOpacity="0.75"
              filter="url(#cleanGlow)"
            />

            {!isBlinking && (
              <>
                {/* Iris */}
                <circle
                  cx={315 + eyeShiftX}
                  cy={180 + eyeShiftY}
                  r={16 * pupilDilation}
                  fill="url(#cleanIris)"
                  filter="url(#cleanGlow)"
                />

                {/* Pupil */}
                <circle
                  cx={315 + eyeShiftX}
                  cy={180 + eyeShiftY}
                  r={7 * pupilDilation}
                  fill="#030611"
                />

                {/* Specular Glimmer */}
                <circle
                  cx={311 + eyeShiftX}
                  cy={176 + eyeShiftY}
                  r="2.8"
                  fill="#ffffff"
                  opacity="0.9"
                />
              </>
            )}
          </g>

          {/* Minimalist Mouth Waveform */}
          <g id="clean-mouth" filter="url(#cleanGlow)">
            {isSpeaking ? (
              <>
                <ellipse
                  cx="250"
                  cy={mouthCurveY}
                  rx={28 + mouthOpenness * 10}
                  ry={mouthHeight}
                  fill="#050814"
                  stroke={primaryColor}
                  strokeWidth="2"
                  strokeOpacity="0.9"
                />
                <line
                  x1={228 - mouthOpenness * 6}
                  y1={mouthCurveY}
                  x2={272 + mouthOpenness * 6}
                  y2={mouthCurveY}
                  stroke="#ffffff"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <path
                d={`M 215,${baseMouthY} Q 250,${mouthCurveY} 285,${baseMouthY}`}
                fill="none"
                stroke={primaryColor}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeOpacity="0.65"
                className="transition-all duration-300"
              />
            )}
          </g>
        </svg>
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
