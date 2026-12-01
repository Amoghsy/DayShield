import React, { useEffect, useState } from 'react';

/**
 * Replace 'not-exported-yet' with your exported Spline public URL, e.g.:
 * 'https://prod.spline.design/YOUR_SCENE_ID/scene.splinecode'
 */
export const SPLINE_AGENT_SCENE_URL = 'not-exported-yet';

interface AIAgentAvatarProps {
  sceneUrl?: string;
  sizeClass?: string;
}

export const AIAgentAvatar: React.FC<AIAgentAvatarProps> = ({
  sceneUrl = SPLINE_AGENT_SCENE_URL,
  sizeClass = 'w-12 h-12',
}) => {
  const hasValidSplineUrl =
    sceneUrl.startsWith('https://') || sceneUrl.startsWith('http://');
  const [viewerReady, setViewerReady] = useState(false);

  useEffect(() => {
    if (!hasValidSplineUrl) return;
    const scriptId = 'spline-viewer-runtime';
    if (document.getElementById(scriptId)) {
      setViewerReady(true);
      return;
    }
    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'module';
    script.src = 'https://unpkg.com/@splinetool/viewer/build/spline-viewer.js';
    script.onload = () => setViewerReady(true);
    document.head.appendChild(script);
  }, [hasValidSplineUrl]);

  if (hasValidSplineUrl && viewerReady) {
    return (
      <div className={`${sizeClass} animate-agent-dance pointer-events-none flex items-center justify-center`}>
        <spline-viewer
          url={sceneUrl}
          style={{ width: '100%', height: '100%', background: 'transparent' }}
        />
      </div>
    );
  }

  // Animated 3D-styled GENKUB Greeting Robot fallback while scene="not-exported-yet"
  return (
    <div className={`${sizeClass} animate-agent-dance flex items-center justify-center select-none`}>
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-[0_4px_10px_rgba(123,208,255,0.45)]" fill="none">
        <defs>
          <radialGradient id="robotBodyGrad" cx="35%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#3a3f52" />
            <stop offset="55%" stopColor="#1b1e29" />
            <stop offset="100%" stopColor="#0b0d14" />
          </radialGradient>
          <radialGradient id="visorGrad" cx="40%" cy="30%" r="75%">
            <stop offset="0%" stopColor="#1d2230" />
            <stop offset="100%" stopColor="#07090e" />
          </radialGradient>
        </defs>

        {/* Left & Right dancing arms */}
        <g className="animate-agent-arm-left">
          <rect x="11" y="38" width="7" height="14" rx="3.5" fill="url(#robotBodyGrad)" stroke="#7bd0ff" strokeOpacity="0.4" strokeWidth="0.9" />
        </g>
        <g className="animate-agent-arm-right">
          <rect x="46" y="38" width="7" height="14" rx="3.5" fill="url(#robotBodyGrad)" stroke="#d0bcff" strokeOpacity="0.4" strokeWidth="0.9" />
        </g>

        {/* Floating Torso */}
        <path
          d="M21 37 C21 35 43 35 43 37 L40 53 C39 57 25 57 24 53 Z"
          fill="url(#robotBodyGrad)"
          stroke="#d0bcff"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        {/* Glowing chest core ring */}
        <circle cx="32" cy="45" r="4.2" stroke="#ffffff" strokeWidth="1.8" />
        <circle cx="32" cy="45" r="1.6" fill="#7bd0ff" />

        {/* Headphones / Ear Pods */}
        <path
          d="M14 23 C14 14 17 12 18 18 L18 29 C17 34 14 32 14 23 Z"
          fill="#181b24"
          stroke="#ffffff"
          strokeWidth="1.4"
        />
        <path
          d="M50 23 C50 14 47 12 46 18 L46 29 C47 34 50 32 50 23 Z"
          fill="#181b24"
          stroke="#ffffff"
          strokeWidth="1.4"
        />

        {/* Robot Head */}
        <rect
          x="17"
          y="10"
          width="30"
          height="24"
          rx="12"
          fill="url(#robotBodyGrad)"
          stroke="#d0bcff"
          strokeOpacity="0.55"
          strokeWidth="1.1"
        />
        {/* Dark Visor */}
        <rect x="20" y="14" width="24" height="16" rx="8" fill="url(#visorGrad)" />

        {/* Happy Glowing Eyes & Smile */}
        <g className="animate-agent-blink">
          <path d="M24 22 C25 19.5 28 19.5 29 22" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
          <path d="M35 22 C36 19.5 39 19.5 40 22" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </g>
        <path
          d="M28.5 25.5 C30.5 27.5 33.5 27.5 35.5 25.5"
          stroke="#7bd0ff"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
