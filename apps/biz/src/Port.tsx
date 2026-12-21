// 광양항의 선석, 안벽 크레인과 컨테이너선을 단순화한 배경 그림
import type { Weather } from './operations.ts'
export function Port({ sky = 'clear' }: { sky?: Weather }) {
  const crane = (x: number, y: number, k: number) => (
    <g transform={`translate(${x} ${y}) scale(${k})`} fill="#398684">
      <path d="M3 86 21 7h4l16 79h-7L23 25 9 86ZM0 84h15v4H0zm30 0h15v4H30Z" />
      <path d="M-6 34h94v5H-6zM3 39h13v12H3zM59 39h12v6H59zM18 5h9v6h-9zM10 60h24v4H10z" />
      <path
        d="m-4 34 27-26 60 26m-52 0L23 9l25 25M62 45v13m6-13v13"
        stroke="#398684"
        fill="none"
        strokeWidth="1.3"
      />
      <path d="M58 57h14v3H58z" />
    </g>
  )
  return (
    <svg className="port" aria-hidden="true" viewBox="0 0 400 118" preserveAspectRatio="xMaxYMax meet">
      <circle
        cx="280"
        cy="46"
        r={sky === 'heat' ? 38 : 30}
        fill={sky === 'heat' ? '#ffac63' : sky === 'rain' || sky === 'fog' ? '#d7e4ec' : '#ffe3a3'}
      />
      {sky === 'heat' && (
        <path
          d="M218 22q-9 8 0 15t0 15m-13-30q-9 8 0 15t0 15m-13-30q-9 8 0 15t0 15"
          stroke="#d1652d"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      )}
      {sky === 'wind' && (
        <path
          d="M120 15h73a6 6 0 1 0-6-7m-23 16h81a7 7 0 1 0-7-7m-53 18h30a5 5 0 1 1-5 6"
          stroke="#398b98"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      )}
      <path
        fill="#b7e4dd"
        d="M0 68q19-19 38-12t43-3q33-21 61-3t41 10q29-12 47-4t65-2q18-9 44 0t61-6v54H0z"
      />
      <path fill="#8dcfc9" d="M0 66q25-9 68 0t57 3 43 2 57 2 45-5q23-9 61 1t69-5v34H0z" />
      <path
        fill="#69b3b0"
        d="M0 74h32v10h9V64h5v17h21V70h12v10h12V63h5v18h7V67h25v23h179V76h16V60h25v20h13V64h14v7h25v33H0z"
      />
      <path fill="#41aaa8" d="M0 93h400v25H0z" />
      <path d="M0 102h78m-61 8h46m14 3h42m68-4h91m20 1h35m-19-10h62" stroke="#88d4c9" strokeWidth="2" />
      {crane(70, 22, 0.83)}
      {crane(4, 2, 1.05)}
      <path fill="#265968" d="M0 88h104v8H0z" />
      <path fill="#133f52" d="M107 78h115v10h62l17-9h53l-19 21H122z" />
      <path fill="#ee845b" d="M118 95h222l-6 7H125z" />
      <path fill="#fff" d="M141 60h37v21h-37zm-5-6h43v9h-43z" />
      <path fill="#215163" d="M138 52h44v3h-44zM143 58h32v3h-32zm7-12h3v8h-3zM151 37h1v13h-1z" />
      <path d="M328 80V53m-6 6h12" stroke="#164658" strokeWidth="2" />
      {Array.from({ length: 4 }, (_, i) =>
        [0, 1, 2].slice(i === 0 || i === 3 ? 1 : 0).map((j) => (
          <g key={i + '-' + j}>
            <rect
              x={187 + i * 29}
              y={52 + j * 11}
              width="28"
              height="10"
              fill={['#266778', '#dd8062', '#138d88', '#ffb96b', '#377e95'][(i + j * 3) % 5]}
            />
            <path
              stroke="#fff"
              strokeWidth=".9"
              opacity=".33"
              d={`M${192 + i * 29} ${54 + j * 11}v6m6-6v6m6-6v6m6-6v6`}
            />
          </g>
        )),
      )}
      <path
        d="M114 26q6-3 9 2 3-5 9-4m58 11q5-1 8 3 2-5 8-5m159-9q5-2 9 1 3-4 7-4"
        stroke="#4a9395"
        fill="none"
        strokeWidth="1.6"
      />
      {sky === 'rain' && (
        <g stroke="#2d738e" opacity=".66" strokeWidth="2.2" strokeLinecap="round">
          {Array.from({ length: 42 }, (_, i) => (
            <path key={i} d={'M' + ((i * 73 + 38) % 415) + ' ' + ((i * 43) % 84) + 'l-6 12'} />
          ))}
        </g>
      )}
      {sky === 'fog' && (
        <g stroke="#e3eef2" opacity=".81" strokeLinecap="round" fill="none">
          <path strokeWidth="12" d="M10 30h279M179 49h212M12 70h225M294 75h90" />
          <path strokeWidth="5" d="M139 12h220M45 51h79M110 89h143" />
        </g>
      )}
    </svg>
  )
}
