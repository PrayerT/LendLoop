// Original geometric tool silhouettes, with the same small palette as the library cards.
export function Pegboard() {
  return (
    <svg aria-hidden="true" viewBox="0 0 432 240" className="peg">
      <defs>
        <pattern
          id="holes"
          width="17"
          height="17"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="4" cy="4" r="1.45" fill="#37644e" opacity=".4" />
        </pattern>
      </defs>
      <rect x="8" y="8" width="416" height="224" fill="#bdcfa6" rx="19" />
      <rect x="12" y="10" width="409" height="220" fill="url(#holes)" rx="18" />
      <g transform="translate(30 35)">
        <path fill="#183d34" d="M1 25h21v7H1zm21-6h17v20H22z" />
        <path fill="#396352" d="M36 11h28v36H36z" />
        <rect x="59" y="3" width="87" height="53" rx="11" fill="#df632f" />
        <path d="M90 52h30l15 70h-32z" fill="#183d34" />
        <path d="M98 53h24l12 55h-22z" fill="#df632f" />
        <path d="M81 55h13v15H80zM91 118h56v17H91z" fill="#183d34" />
        <path
          stroke="#7a351c"
          strokeWidth="3"
          d="M113 19h20m-20 7h20m-20 7h20"
        />
        <circle cx="79" cy="28" r="9" fill="#f8dc88" />
      </g>
      <g transform="translate(211 41) rotate(12 30 73)">
        <rect x="18" y="18" width="17" height="133" rx="8" fill="#bc7137" />
        <path d="M-8 4H1V1h35l22 12 9 14-32-9H2v4h-10z" fill="#183d34" />
        <rect x="15" y="79" width="23" height="76" rx="10" fill="#336753" />
        <circle cx="26.5" cy="142" r="3" fill="#d8e2bd" />
      </g>
      <g transform="translate(287 33)">
        <path
          d="M0 21Q0 0 21 0h13v18H21a4 4 0 000 8h12v18H20Q0 44 0 21"
          fill="#eaae45"
        />
        <rect x="27" y="1" width="15" height="107" rx="7" fill="#c9793e" />
        <path d="M5 98q30-16 59 0v24q-5 35-29 47-24-12-30-47z" fill="#245949" />
        <path
          d="M35 101v47"
          stroke="#59836a"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>
      <g transform="translate(372 43)">
        <rect width="21" height="150" rx="4" fill="#ffdc82" />
        <path
          d="M0 14h12M0 23h7M0 32h12M0 41h7M0 50h12M0 59h7M0 68h12M0 77h7M0 86h12M0 95h7M0 104h12M0 113h7M0 122h12M0 131h7"
          strokeWidth="2"
          stroke="#825120"
        />
      </g>
      <rect x="34" y="189" width="136" height="11" rx="5" fill="#ba7440" />
      <path d="M34 189h22v11H34l-13-5z" fill="#ffdc82" />
    </svg>
  );
}
