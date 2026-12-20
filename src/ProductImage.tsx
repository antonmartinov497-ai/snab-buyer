export function ProductDefs() {
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
      <defs>
        <linearGradient id="pvc" x2="0" y2="1">
          <stop stopColor="#9b3914" />
          <stop offset=".09" stopColor="#ce521d" />
          <stop offset=".23" stopColor="#f17b41" />
          <stop offset=".31" stopColor="#ff9b61" />
          <stop offset=".48" stopColor="#ed6b2e" />
          <stop offset=".76" stopColor="#bc4217" />
          <stop offset=".94" stopColor="#902909" />
          <stop offset="1" stopColor="#b84315" />
        </linearGradient>
        <linearGradient id="hole" x2=".28" y2="1">
          <stop stopColor="#57230e" />
          <stop offset=".65" stopColor="#8c2c0f" />
          <stop offset="1" stopColor="#ce5a2c" />
        </linearGradient>
        <g id="socket">
          <path d="M0-12H11Q16-9 16 0T11 12H0Z" fill="url(#pvc)" />
          <path d="M3-12Q10 0 3 12" fill="none" stroke="#b04617" strokeWidth="2" />
          <path d="M5-12Q12 0 5 12" fill="none" stroke="#ffa66b" strokeWidth="1.3" />
          <ellipse rx="6.8" ry="12.2" fill="url(#hole)" stroke="#ff8b4e" strokeWidth="1.8" />
          <path d="M1-9Q8 0 1 9" stroke="#552215" strokeWidth="1.9" fill="none" />
        </g>
        <g id="tube">
          <path d="M0-9H47C54-9 54 9 47 9H0Z" fill="url(#pvc)" />
          <use href="#socket" />
        </g>
        <g id="bend">
          <path d="M0-9H18Q25-9 30-4L42 8 29 21 17 10H0Z" fill="url(#pvc)" />
          <g transform="translate(24 3) rotate(45)">
            <path d="M0-9H18C24-9 24 9 18 9H0Z" fill="url(#pvc)" />
            <ellipse cx="18" rx="4" ry="9" fill="url(#hole)" stroke="#e57137" />
          </g>
          <use href="#socket" />
        </g>
      </defs>
    </svg>
  )
}

export function ProductImage({ id }: { id: number }) {
  return (
    <svg className="product-image" aria-hidden="true" viewBox="0 0 72 72">
      <ellipse cx="37" cy="58" rx="21" ry="3" fill="#222" opacity=".06" />
      {id === 1 || id === 2 || id === 8 ? (
        <use
          href="#tube"
          transform={'translate(15 49) rotate(-32) scale(1 ' + (id === 8 ? 1.34 : 0.88) + ')'}
        />
      ) : id === 3 ? (
        <use href="#bend" transform="translate(15 41) rotate(-42)" />
      ) : id === 4 ? (
        <g transform="translate(18 49) rotate(-25)">
          <path d="M9 0H19Q31 0 31-13V-28" stroke="#b3481d" strokeWidth="20" fill="none" />
          <path d="M0-10H21Q37-10 35 0Q33 10 21 10H0Z" fill="url(#pvc)" />
          <path d="M21-28H41V-7Q41 5 31 7L21 5Z" fill="url(#pvc)" />
          <use href="#socket" />
          <use href="#socket" transform="translate(31 -28) rotate(90)" />
        </g>
      ) : id === 5 || id === 10 ? (
        <g transform="translate(13 50) rotate(-25)">
          <use href="#tube" />
          <use href="#tube" transform="translate(11 -28) rotate(57) scale(.67 .93)" />
        </g>
      ) : id === 6 ? (
        <g transform="translate(22 46) rotate(-32) scale(1.2)">
          <path d="M0-11H28Q38 0 28 11H0Z" fill="url(#pvc)" />
          <path d="M24-11Q32 0 24 11" fill="none" stroke="#ab4212" strokeWidth="2" />
          <use href="#socket" />
        </g>
      ) : id === 7 ? (
        <g transform="translate(30 40) rotate(-32) scale(1.65)">
          <path d="M0-12H12Q24 0 12 12H0Z" fill="url(#pvc)" />
          <ellipse rx="7" ry="12" fill="#dc5b21" stroke="#ff9352" strokeWidth="2" />
          <ellipse rx="5" ry="9" fill="#c74a16" />
        </g>
      ) : id === 9 || id === 11 ? (
        <g transform="translate(12 49) rotate(-22)">
          <use href="#tube" />
          <rect x="11" y="-19" width="30" height="31" rx="5" fill="#ba4416" />
          <path d="M15-20H32V11H15Z" fill="#de5b23" />
          <rect x="8" y="-23" width="35" height="8" rx="3" fill="#383b41" />
          {id === 11 ? (
            <rect x="13" y="-28" width="24" height="6" rx="3" fill="#9caec2" />
          ) : (
            <rect x="16" y="-28" width="15" height="6" rx="2" fill="#d32619" />
          )}
        </g>
      ) : (
        <g>
          <rect x="12" y="13" width="48" height="44" rx="3" fill="#ffb362" />
          <rect x="31" y="13" width="10" height="44" fill="#c57739" />
        </g>
      )}
    </svg>
  )
}
