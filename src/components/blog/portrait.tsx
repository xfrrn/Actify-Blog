// Deterministic, local pixel portraits. Only authenticated Studio replies receive the campfire.
export function Portrait({ author, owner }: { author: string; owner: boolean }) {
  let seed = 7;
  for (const char of author) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const ink = ["#ffbe8e", "#91d7ce", "#c0aeff", "#ff9caf", "#9bcafc"][seed % 5];
  return (
    <svg className="talk-face" viewBox="0 0 9 9" aria-hidden shapeRendering="crispEdges">
      <rect width="9" height="9" fill="#27243d" />
      {owner ? (
        <>
          <path fill="#ee9257" d="M2 4h1V3h1V1h1v2h1v1h1v2H6v1H3V6H2z" />
          <path fill="#ffe4a3" d="M3 5h1V4h1v1h1v2H3z" />
          <path fill="#b97554" d="M1 7h7v1H1z" />
        </>
      ) : (
        <>
          <path d="M2 4h5v3H2zM3 7h3v1H3z" fill={ink} />
          <path
            d={["M2 2h1v1h3V2h1v2H2z", "M3 1h1v2h1V1h1v3H3z", "M4 1h1v2h2v1H2V3h2z"][seed % 3]}
            fill={ink}
          />
          <path d="M3 5h1v1H3zm2 0h1v1H5z" fill="#27243d" />
          <path d="M1 6h1v1H1zm6 0h1v1H7z" fill={ink} />
        </>
      )}
    </svg>
  );
}
