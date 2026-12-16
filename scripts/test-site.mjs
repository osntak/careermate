import fs from 'node:fs';

let failures = 0;
function ok(name, condition) {
  console.log(`  ${condition ? '✅' : '❌'} ${name}`);
  if (!condition) failures++;
}

const read = (path) => fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const files = {
  home: read('site/index.html'),
  homeEn: read('site/en/index.html'),
  start: read('site/start.html'),
  startEn: read('site/en/start.html'),
  faq: read('site/faq.html'),
  faqEn: read('site/en/faq.html'),
  guides: read('site/guides/index.html'),
  analytics: read('site/analytics.js'),
  sitemap: read('site/sitemap.xml'),
};

ok('한국어 홈에서 가이드 허브 연결', files.home.includes('href="/guides"'));
ok('한국어 홈에서 npm 공개 배포본 연결', files.home.includes('https://www.npmjs.com/package/careermate'));
ok('영문 홈에서 npm 공개 배포본 연결', files.homeEn.includes('https://www.npmjs.com/package/careermate'));
ok('비공개 저장소와 충돌하는 공개 오픈소스 표현 제거', !Object.values(files).join('\n').match(/무료[· ]*오픈소스|free and open-source|free &amp; open source/i));
ok('설치 전 PC 에이전트 요구사항 명시', files.start.includes('내 PC의 파일과 명령') && files.startEn.includes('local files and commands'));

for (const eventName of ['begin_install', 'view_demo', 'copy_install_command', 'select_ai_client', 'select_os', 'view_install_path', 'open_install_method', 'view_guides']) {
  ok(`GA4 이벤트 정의: ${eventName}`, files.analytics.includes(`'${eventName}'`));
}
ok('Core Web Vitals 수집 활성화', files.analytics.includes('var ENABLE_SPEED_INSIGHTS = true'));

const newGuides = ['job-posting-analysis', 'career-description', 'interview-prep'];
for (const slug of newGuides) {
  const path = `site/guides/${slug}.html`;
  const html = read(path);
  ok(`${slug}: 사이트맵 포함`, files.sitemap.includes(`https://careermate.life/guides/${slug}`));
  ok(`${slug}: canonical 일치`, html.includes(`<link rel="canonical" href="https://careermate.life/guides/${slug}">`));
  ok(`${slug}: 검색 설명 존재`, /<meta name="description" content=".{60,}">/.test(html));
  ok(`${slug}: 본문 섹션 충분`, (html.match(/<h2>/g) || []).length >= 5);
  const jsonLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  let validJsonLd = false;
  try { validJsonLd = JSON.parse(jsonLd || '')['@type'] === 'Article'; } catch { validJsonLd = false; }
  ok(`${slug}: Article 구조화 데이터 유효`, validJsonLd);
}

// --- P0 기술 수정: 개인정보처리방침, 커스텀 404, 캐시 헤더, 내부 링크 정리 ---
const privacyKo = read('site/privacy.html');
const privacyEn = read('site/en/privacy.html');
const notFound = read('site/404.html');
const vercelJson = JSON.parse(read('site/vercel.json'));

ok('개인정보처리방침(ko): self-canonical', privacyKo.includes('<link rel="canonical" href="https://careermate.life/privacy">'));
ok('개인정보처리방침(en): self-canonical', privacyEn.includes('<link rel="canonical" href="https://careermate.life/en/privacy">'));
ok('개인정보처리방침: ko/en hreflang 상호 연결', privacyKo.includes('hreflang="en" href="https://careermate.life/en/privacy"') && privacyEn.includes('hreflang="ko" href="https://careermate.life/privacy"'));
ok('개인정보처리방침: 사이트맵 포함', files.sitemap.includes('https://careermate.life/privacy') && files.sitemap.includes('https://careermate.life/en/privacy'));
ok('개인정보처리방침: 홈·영문 홈 푸터에서 연결', files.home.includes('href="/privacy"') && files.homeEn.includes('href="/en/privacy"'));
ok('개인정보처리방침: 문의처 명시', privacyKo.includes('mailto:osntak@gmail.com') && privacyEn.includes('mailto:osntak@gmail.com'));
ok('개인정보처리방침: 광고 신호 기본 거부 상태 설명', privacyKo.includes('광고') && privacyKo.includes('거부'));
ok('커스텀 404: noindex + 홈/가이드/설치 링크', notFound.includes('content="noindex,follow"') && notFound.includes('href="/guides"') && notFound.includes('href="/start"'));

const allHtml = fs.readdirSync(new URL('../site', import.meta.url), { recursive: true })
  .filter((f) => String(f).endsWith('.html'))
  .map((f) => String(f));
const htmlWithHtmlLinks = allHtml.filter((f) => /href="[^"]*\.html("|#)/.test(read(`site/${f}`)));
ok('내부 링크가 .html을 거치지 않음(308 절약)', htmlWithHtmlLinks.length === 0);
if (htmlWithHtmlLinks.length) console.log(`     → ${htmlWithHtmlLinks.join(', ')}`);

const headerSources = (vercelJson.headers || []).map((h) => h.source);
ok('정적 자산 캐시 헤더: 폰트', headerSources.includes('/fonts/(.*)'));
ok('정적 자산 캐시 헤더: 스크린샷', headerSources.includes('/shots/(.*)'));
ok('정적 자산 캐시 헤더: OG·아이콘 이미지', headerSources.some((s) => s.includes('og.png')));

const fontBytes = fs.statSync(new URL('../site/fonts/PretendardVariable.woff2', import.meta.url)).size;
ok(`브랜드 폰트가 서브셋 상태 (${Math.round(fontBytes / 1024)}KB, 700KB 이하)`, fontBytes <= 700 * 1024);

console.log(`\nSITE_GROWTH_VERDICT ${failures === 0 ? 'PASS' : 'FAIL'} (${failures} failed)`);
process.exitCode = failures === 0 ? 0 : 1;
