import React from 'react';

export function AnimatedTimer({ timeLeft, totalTime }) {
  const safeTotal = Math.max(1, totalTime || 80);
  const ratio = Math.max(0, Math.min(1, timeLeft / safeTotal));
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  const isUrgent = timeLeft > 0 && timeLeft <= 10;
  const isWarning = timeLeft > 10 && timeLeft <= 25;

  const strokeColor = isUrgent ? '#ef4444' : isWarning ? '#f59e0b' : '#22c55e';

  return (
    <div className={`db-timer ${isUrgent ? 'db-timer-urgent' : isWarning ? 'db-timer-warning' : ''}`}>
      <svg className="db-timer-ring" viewBox="0 0 46 46" width="46" height="46">
        <circle
          cx="23"
          cy="23"
          r={radius}
          fill="#ffffff"
          stroke="#e2e8f0"
          strokeWidth="4"
        />
        <circle
          cx="23"
          cy="23"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 23 23)"
          style={{ transition: 'stroke-dashoffset 0.35s linear, stroke 0.3s ease' }}
        />
      </svg>
      <span className="db-timer-value" style={{ color: isUrgent ? '#dc2626' : '#0f172a' }}>
        {timeLeft}
      </span>
    </div>
  );
}
