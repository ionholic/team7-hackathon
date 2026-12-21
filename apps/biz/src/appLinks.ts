// 공개 사이트에서는 두 프로젝트의 도메인이 다르다. 오프라인에서는 같은 폴더의 파일을 연다.
export const personalSite = 'https://swimpyo-team7-mvp.vercel.app/'
const pages = 'https://ionholic.github.io'
export function personalUrl(origin: string, params?: URLSearchParams) {
  const query = params?.toString() || ''
  // 확정 근무 시각은 요청 URL에 포함되지 않도록 브라우저의 해시로 전달한다.
  if (origin === pages) return personalSite + '#worker' + (query ? '?' + query : '')
  if (params?.has('night')) return './쉼표.html#worker?' + query
  return './쉼표.html' + (query ? '?' + query : '') + '#worker'
}
