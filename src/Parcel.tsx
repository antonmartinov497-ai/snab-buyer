export function Parcel() {
  return (
    <svg className="parcel" viewBox="0 0 280 196" aria-hidden="true">
      <defs>
        <linearGradient id="boxLeft" x2=".28" y2="1">
          <stop stopColor="#f56d16" />
          <stop offset=".46" stopColor="#ff8d32" />
          <stop offset="1" stopColor="#ffa346" />
        </linearGradient>
        <linearGradient id="boxRight" x2=".83" y2="1">
          <stop stopColor="#b44109" />
          <stop offset=".5" stopColor="#e85a0d" />
          <stop offset="1" stopColor="#ff7924" />
        </linearGradient>
        <linearGradient id="flap" x1=".7" x2=".35" y2="1">
          <stop stopColor="#ffd48b" />
          <stop offset="1" stopColor="#ffad46" />
        </linearGradient>
        <linearGradient id="paper" x2=".18" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".6" stopColor="#fff" />
          <stop offset="1" stopColor="#e3e7ed" />
        </linearGradient>
        <linearGradient id="steel" x2=".8" y2="1">
          <stop stopColor="#8793ab" />
          <stop offset=".24" stopColor="#4a5970" />
          <stop offset=".59" stopColor="#263345" />
          <stop offset="1" stopColor="#101a2d" />
        </linearGradient>
        <linearGradient id="lens" x2=".65" y2="1">
          <stop stopColor="#eef8ff" stopOpacity=".96" />
          <stop offset=".6" stopColor="#c5e3fc" stopOpacity=".75" />
          <stop offset="1" stopColor="#d5f4ff" stopOpacity=".95" />
        </linearGradient>
        <filter id="soft" x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id="drop" x="-60%" y="-60%" width="230%" height="240%">
          <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#703411" floodOpacity=".23" />
        </filter>
      </defs>
      <g fill="none" stroke="#f6b982" strokeWidth="1.25" strokeLinecap="round" strokeDasharray="4 5">
        <path d="M75 143 28 121Q14 114 28 108L64 90M177 52l23-12q12-6 24 0l30 14q15 8 0 16l-35 17" />
        <path d="m202 145 24 11q10 6-1 12l-33 16" />
      </g>
      <circle cx="23" cy="114" r="4" fill="#ffb57d" />
      <circle cx="192" cy="184" r="3" fill="#ffb57d" />
      <ellipse cx="145" cy="158" rx="83" ry="15" fill="#c15b1b" opacity=".18" filter="url(#soft)" />
      <path d="m68 83 63-28 68 27-65 35z" fill="#9e3809" />
      <path d="m68 83-16-18 63-27 16 17z" fill="#ffad54" />
      <path d="m131 55 18-21 67 27-17 21z" fill="url(#flap)" />
      <path d="m131 55 68 27-67 32z" fill="#d8530e" />
      <g transform="translate(85 29) rotate(-12)">
        <rect x="4" y="2" width="79" height="96" rx="6" fill="#c4cbd7" />
        <rect width="80" height="96" rx="6" fill="url(#paper)" stroke="#e0e5ec" />
        <rect x="12" y="12" width="31" height="5" rx="2.5" fill="#4a596c" />
        <rect x="12" y="21" width="49" height="3" rx="1.5" fill="#dae0e9" />
        {[0, 1, 2].map((n) => (
          <g key={n} transform={'translate(12 ' + (33 + 16 * n) + ')'}>
            <rect width="10" height="10" rx="3" fill={n === 2 ? '#d9e0e8' : '#19ac80'} />
            {n < 2 && (
              <path
                d="m2.5 5 1.8 1.8L8 3.2"
                fill="none"
                stroke="#fff"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            <rect x="16" y="3" width={n === 1 ? 32 : 40} height="4" rx="2" fill="#a5b1c2" />
          </g>
        ))}
      </g>
      <path d="m68 83 66 29v62l-63-28q-3-1-3-4z" fill="url(#boxLeft)" />
      <path d="m134 112 65-30v59q0 3-3 5l-62 28z" fill="url(#boxRight)" />
      <path d="m68 83 66 29-8 32-58-26z" fill="#d9550b" opacity=".4" />
      <path
        d="m68 83 66 29-17 23q-1 2-4 1l-61-28q-2-1 0-4z"
        fill="url(#flap)"
        stroke="#ffbf6f"
        strokeLinejoin="round"
      />
      <path
        d="m134 112 65-30 17 20q2 3-1 4l-61 29q-2 1-4-1z"
        fill="#ff9636"
        stroke="#ffa756"
        strokeLinejoin="round"
      />
      <path d="m68 83 66 29 65-30" stroke="#ffd28c" strokeWidth="1.6" fill="none" />
      <path
        fill="#fff1d2"
        transform="matrix(1 .45 0 1 77 127)"
        d="M1 11h15v2H1zM4 0 0 5h3v5h2V5h3zm9 0L9 5h3v5h2V5h3z"
      />
      <g filter="url(#drop)">
        <path d="m204 135 28 27" stroke="#182239" strokeWidth="9" strokeLinecap="round" />
        <path d="m216 147 19 18" stroke="url(#steel)" strokeWidth="15" strokeLinecap="round" />
        <path d="m216 143 20 19" stroke="#6b768b" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="189" cy="120" r="28" fill="url(#lens)" stroke="#16223a" strokeWidth="7" />
        <circle cx="186" cy="118" r="28" stroke="url(#steel)" strokeWidth="6.5" fill="none" />
        <path d="M169 117a18 18 0 0 1 14-16" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path
          d="M166 99a27 27 0 0 1 38-1"
          stroke="#b6bbc3"
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}
