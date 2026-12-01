import React, { useState } from 'react';

export type RobotSpeechState = 'idle' | 'thinking' | 'speaking';

interface SpeakingRobotProps {
  status: RobotSpeechState;
  caption: string;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onReplay?: () => void;
}

const MOUTH_BAR_CLASSES = [
  'animate-robo-bar-2',
  'animate-robo-bar-4',
  'animate-robo-bar-1',
  'animate-robo-bar-3',
  'animate-robo-bar-5',
  'animate-robo-bar-2',
  'animate-robo-bar-4',
];

const MOUTH_BAR_HEIGHTS = [8, 13, 18, 22, 17, 13, 8];

export const SpeakingRobot: React.FC<SpeakingRobotProps> = ({
  status,
  caption,
  voiceEnabled,
  onToggleVoice,
  onReplay,
}) => {
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rotateX: Number((-y * 14).toFixed(2)),
      rotateY: Number((x * 16).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0 });
  };

  const isSpeaking = status === 'speaking';
  const isThinking = status === 'thinking';

  const statusMeta = isSpeaking
    ? {
        label: 'Speaking',
        dotClass: 'bg-tertiary',
        textClass: 'text-tertiary',
      }
    : isThinking
      ? {
          label: 'Analyzing',
          dotClass: 'bg-primary animate-ping',
          textClass: 'text-primary',
        }
      : {
          label: 'Ready',
          dotClass: 'bg-secondary/80',
          textClass: 'text-on-surface-variant',
        };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex flex-col items-center justify-between rounded-2xl bg-gradient-to-b from-surface-container to-surface-container-low border border-outline-variant/25 p-space-lg overflow-hidden select-none"
    >
      {/* Ambient backdrop glow */}
      <div
        className={`pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 rounded-full blur-3xl transition-all duration-500 ${
          isSpeaking
            ? 'bg-tertiary/20 scale-110'
            : isThinking
              ? 'bg-primary/20 scale-105'
              : 'bg-primary/10 scale-95'
        }`}
      />

      {/* Top Stage Header */}
      <div className="relative z-10 w-full flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-surface-container-high/80 border border-outline-variant/25">
          <span className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`} />
          <span
            className={`font-label-mono-sm text-label-mono-sm uppercase tracking-wider ${statusMeta.textClass}`}
          >
            {statusMeta.label}
          </span>
          {isSpeaking && (
            <span className="flex items-center gap-0.5 h-3 ml-1" aria-hidden="true">
              <span
                className="w-0.5 h-3 rounded-full bg-tertiary animate-robo-bar-1"
                style={{ transformOrigin: 'center' }}
              />
              <span
                className="w-0.5 h-3 rounded-full bg-tertiary animate-robo-bar-3"
                style={{ transformOrigin: 'center' }}
              />
              <span
                className="w-0.5 h-3 rounded-full bg-primary animate-robo-bar-2"
                style={{ transformOrigin: 'center' }}
              />
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {onReplay && (
            <button
              type="button"
              onClick={onReplay}
              title="Replay spoken briefing"
              className="w-8 h-8 rounded-lg bg-surface-container-high/70 hover:bg-surface-bright text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors border border-outline-variant/20"
            >
              <span className="material-symbols-outlined text-[16px]">replay</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleVoice}
            title={voiceEnabled ? 'Mute voice audio' : 'Enable voice audio'}
            className={`flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-label-mono-sm font-label-mono-sm transition-colors border ${
              voiceEnabled
                ? 'bg-tertiary/15 text-tertiary border-tertiary/35 hover:bg-tertiary/25'
                : 'bg-surface-container-high/70 text-on-surface-variant border-outline-variant/20 hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              {voiceEnabled ? 'volume_up' : 'volume_off'}
            </span>
            <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
          </button>
        </div>
      </div>

      {/* Robot Visual Stage */}
      <div className="relative z-10 my-4 flex items-center justify-center w-full h-56 sm:h-60">
        {/* Acoustic speaking rings */}
        {isSpeaking && (
          <>
            <div className="pointer-events-none absolute w-44 h-44 rounded-full border border-tertiary/45 animate-robo-halo" />
            <div className="pointer-events-none absolute w-44 h-44 rounded-full border border-primary/40 animate-robo-halo-delay" />
          </>
        )}

        {/* Thinking orbital ring */}
        {isThinking && (
          <div className="pointer-events-none absolute w-48 h-48 rounded-full border border-dashed border-primary/45 animate-robo-orbit" />
        )}

        {/* 3D Tilt Wrapper */}
        <div
          className="transition-transform duration-200 ease-out"
          style={{
            transform: `perspective(800px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
          }}
        >
          <div className="animate-robo-float">
            <svg
              viewBox="0 0 220 220"
              className="w-52 h-52 sm:w-56 sm:h-56 drop-shadow-[0_14px_28px_rgba(0,0,0,0.55)]"
              fill="none"
              role="img"
              aria-label="DayShield interactive speaking robot"
            >
              <defs>
                <radialGradient id="dsRoboShell" cx="35%" cy="22%" r="78%">
                  <stop offset="0%" stopColor="#3c4257" />
                  <stop offset="52%" stopColor="#1e2230" />
                  <stop offset="100%" stopColor="#0d1018" />
                </radialGradient>
                <linearGradient id="dsRoboRim" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#7bd0ff" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#d0bcff" stopOpacity="0.45" />
                </linearGradient>
                <radialGradient id="dsVisorBg" cx="45%" cy="25%" r="80%">
                  <stop offset="0%" stopColor="#161b29" />
                  <stop offset="100%" stopColor="#06080f" />
                </radialGradient>
                <linearGradient id="dsCoreGlow" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#7bd0ff" />
                  <stop offset="100%" stopColor="#a078ff" />
                </linearGradient>
              </defs>

              {/* Soft hover shadow */}
              <ellipse cx="110" cy="202" rx="44" ry="8" fill="#000000" fillOpacity="0.45" />

              {/* Left Floating Arm */}
              <g
                style={{
                  transform: isSpeaking
                    ? 'rotate(10deg) translate(-2px, -4px)'
                    : isThinking
                      ? 'rotate(16deg) translate(-1px, -6px)'
                      : 'rotate(0deg)',
                  transformBox: 'fill-box',
                  transformOrigin: 'top center',
                  transition: 'transform 300ms ease',
                }}
              >
                <rect
                  x="40"
                  y="130"
                  width="20"
                  height="44"
                  rx="10"
                  fill="url(#dsRoboShell)"
                  stroke="url(#dsRoboRim)"
                  strokeWidth="1.4"
                />
                <circle
                  cx="50"
                  cy="141"
                  r="3"
                  fill={isSpeaking ? '#7bd0ff' : '#d0bcff'}
                  fillOpacity="0.85"
                />
              </g>

              {/* Right Floating Arm */}
              <g
                style={{
                  transform: isSpeaking
                    ? 'rotate(-14deg) translate(3px, -6px)'
                    : isThinking
                      ? 'rotate(-8deg) translate(2px, -3px)'
                      : 'rotate(0deg)',
                  transformBox: 'fill-box',
                  transformOrigin: 'top center',
                  transition: 'transform 300ms ease',
                }}
              >
                <rect
                  x="160"
                  y="130"
                  width="20"
                  height="44"
                  rx="10"
                  fill="url(#dsRoboShell)"
                  stroke="url(#dsRoboRim)"
                  strokeWidth="1.4"
                />
                <circle
                  cx="170"
                  cy="141"
                  r="3"
                  fill={isSpeaking ? '#7bd0ff' : '#d0bcff'}
                  fillOpacity="0.85"
                />
              </g>

              {/* Torso */}
              <path
                d="M68 126 C68 118 152 118 152 126 L142 178 C139 190 81 190 78 178 Z"
                fill="url(#dsRoboShell)"
                stroke="url(#dsRoboRim)"
                strokeWidth="1.6"
              />

              {/* Torso Chest Core */}
              <circle
                cx="110"
                cy="152"
                r="17"
                fill="#0a0d16"
                stroke="#d0bcff"
                strokeOpacity="0.35"
                strokeWidth="1.4"
              />
              <circle
                cx="110"
                cy="152"
                r="11"
                stroke="url(#dsCoreGlow)"
                strokeWidth="2.4"
                strokeDasharray={isThinking ? '10 6' : undefined}
                className={isThinking ? 'animate-robo-orbit' : undefined}
                style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              />
              <circle
                cx="110"
                cy="152"
                r={isSpeaking ? '5.5' : '4.5'}
                fill={isSpeaking ? '#7bd0ff' : '#d0bcff'}
              />

              {/* Neck Joint */}
              <rect x="96" y="110" width="28" height="12" rx="6" fill="#141824" />

              {/* Antenna */}
              <line
                x1="110"
                y1="22"
                x2="110"
                y2="34"
                stroke="#958ea0"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <circle
                cx="110"
                cy="19"
                r="4.5"
                fill={isSpeaking ? '#7bd0ff' : isThinking ? '#d0bcff' : '#958ea0'}
              />

              {/* Left & Right Acoustic Ear Pods */}
              <rect
                x="44"
                y="55"
                width="14"
                height="38"
                rx="7"
                fill="#181c28"
                stroke={isSpeaking ? '#7bd0ff' : '#d0bcff'}
                strokeWidth="1.8"
              />
              <line
                x1="48"
                y1="65"
                x2="48"
                y2="83"
                stroke={isSpeaking ? '#7bd0ff' : '#a078ff'}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <rect
                x="162"
                y="55"
                width="14"
                height="38"
                rx="7"
                fill="#181c28"
                stroke={isSpeaking ? '#7bd0ff' : '#d0bcff'}
                strokeWidth="1.8"
              />
              <line
                x1="172"
                y1="65"
                x2="172"
                y2="83"
                stroke={isSpeaking ? '#7bd0ff' : '#a078ff'}
                strokeWidth="2.2"
                strokeLinecap="round"
              />

              {/* Robot Head */}
              <rect
                x="55"
                y="34"
                width="110"
                height="80"
                rx="34"
                fill="url(#dsRoboShell)"
                stroke="url(#dsRoboRim)"
                strokeWidth="1.8"
              />

              {/* Dark Glass Visor */}
              <rect
                x="67"
                y="45"
                width="86"
                height="58"
                rx="24"
                fill="url(#dsVisorBg)"
                stroke="#ffffff"
                strokeOpacity="0.08"
                strokeWidth="1"
              />

              {/* Subtle Visor Specular Reflection */}
              <path
                d="M78 52 C92 48 128 48 142 52"
                stroke="#ffffff"
                strokeOpacity="0.14"
                strokeWidth="2"
                strokeLinecap="round"
              />

              {/* Eyes */}
              {isThinking ? (
                <g>
                  <circle cx="91" cy="68" r="5" fill="#d0bcff" />
                  <circle cx="129" cy="68" r="5" fill="#7bd0ff" />
                  <line
                    x1="82"
                    y1="68"
                    x2="138"
                    y2="68"
                    stroke="#7bd0ff"
                    strokeOpacity="0.35"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              ) : isSpeaking ? (
                <g>
                  {/* Expressive happy eyes while speaking */}
                  <path
                    d="M82 69 C86 62 96 62 100 69"
                    stroke="#ffffff"
                    strokeWidth="3.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M120 69 C124 62 134 62 138 69"
                    stroke="#ffffff"
                    strokeWidth="3.8"
                    strokeLinecap="round"
                  />
                </g>
              ) : (
                <g
                  className="animate-agent-blink"
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                >
                  <rect x="85" y="61" width="10" height="14" rx="5" fill="#ffffff" />
                  <rect x="125" y="61" width="10" height="14" rx="5" fill="#ffffff" />
                  <circle cx="91" cy="65" r="2" fill="#7bd0ff" />
                  <circle cx="131" cy="65" r="2" fill="#7bd0ff" />
                </g>
              )}

              {/* Animated Mouth / Voice Equalizer */}
              {isSpeaking ? (
                <g aria-label="Animated speaking mouth">
                  {MOUTH_BAR_HEIGHTS.map((barHeight, index) => {
                    const x = 87 + index * 7;
                    const y = 87 - barHeight / 2;
                    return (
                      <rect
                        key={index}
                        x={x}
                        y={y}
                        width="4"
                        height={barHeight}
                        rx="2"
                        fill={index % 2 === 0 ? '#7bd0ff' : '#d0bcff'}
                        className={MOUTH_BAR_CLASSES[index]}
                        style={{
                          transformBox: 'fill-box',
                          transformOrigin: 'center',
                        }}
                      />
                    );
                  })}
                </g>
              ) : isThinking ? (
                <g>
                  <circle cx="98" cy="87" r="3" fill="#d0bcff" opacity="0.6" />
                  <circle cx="110" cy="87" r="3" fill="#7bd0ff" opacity="0.95" />
                  <circle cx="122" cy="87" r="3" fill="#d0bcff" opacity="0.6" />
                </g>
              ) : (
                <path
                  d="M97 85 C104 92 116 92 123 85"
                  stroke="#7bd0ff"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </div>
        </div>
      </div>

      {/* Live Spoken Caption Strip */}
      <div className="relative z-10 w-full rounded-xl bg-surface-container-lowest/75 border border-outline-variant/20 px-space-md py-space-sm">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="font-label-mono-sm text-label-mono-sm text-outline uppercase tracking-wider">
            {isSpeaking ? 'Live Voice Feed' : isThinking ? 'Processing Query' : 'Briefing Ready'}
          </span>
          <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
            DayShield AI
          </span>
        </div>
        <p className="font-body-sm text-body-sm text-on-surface line-clamp-2 leading-snug min-h-[2.25rem]">
          {caption}
        </p>
      </div>
    </div>
  );
};
