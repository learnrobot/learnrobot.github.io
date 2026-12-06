const fs = require('fs');
const vm = require('vm');

// 설정값
const INPUT_FILE = 'data.js';
const OUTPUT_FILE = 'data_enriched.js';
const TIMEOUT_MS = 8000; // 사이트당 최대 대기 시간 (8초)
const CONCURRENCY = 5;   // 동시에 크롤링할 사이트 수

// 1. data.js에서 links 배열 안전하게 불러오기
function loadLinks() {
    const rawCode = fs.readFileSync(INPUT_FILE, 'utf8');
    const sandbox = {};
    vm.createContext(sandbox);
    const links = vm.runInContext(rawCode + '\n;links;', sandbox);
    if (!Array.isArray(links)) {
        throw new Error('data.js에서 links 배열을 찾을 수 없습니다.');
    }
    return links;
}

// HTML 엔티티(&amp;, &quot; 등) 간단 디코딩
function decodeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\s+/g, ' ')
        .trim();
}

// 메타 태그 추출 (og:image, og:description, description)
function extractMeta(html, baseUrl) {
    const getMetaContent = (attrName, attrValue) => {
        const regex1 = new RegExp(
            `<meta[^>]+${attrName}=["']${attrValue}["'][^>]+content=["']([^"']+)["']`,
            'i'
        );
        const regex2 = new RegExp(
            `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrValue}["']`,
            'i'
        );
        const match = html.match(regex1) || html.match(regex2);
        return match ? decodeHtml(match[1]) : '';
    };

    let image =
        getMetaContent('property', 'og:image') ||
        getMetaContent('name', 'twitter:image');

    let extraDesc =
        getMetaContent('property', 'og:description') ||
        getMetaContent('name', 'description');

    // 상대 경로(/images/og.jpg)인 경우 절대 URL로 변환
    if (image && !/^https?:\/\//i.test(image)) {
        try {
            image = new URL(image, baseUrl).href;
        } catch {
            image = '';
        }
    }

    return { image, extraDesc };
}

// 개별 사이트 크롤링
async function crawlItem(item, index, total) {
    const name = (item.title || 'Unknown').split('<br>')[0].replace(/<[^>]*>/g, '').trim();
    let url = (item.url || '').trim();

    if (!url || url === '#') {
        console.log(`[${index + 1}/${total}] 건너뜀 (URL 없음): ${name}`);
        return item;
    }
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml'
            },
            redirect: 'follow'
        });

        if (!res.ok) {
            console.log(`[${index + 1}/${total}] 실패 (HTTP ${res.status}): ${name}`);
            return item;
        }

        const html = await res.text();
        const { image, extraDesc } = extractMeta(html, res.url || url);

        const updated = { ...item };
        if (image && !updated.image) updated.image = image;
        if (extraDesc && !updated.extraDesc) updated.extraDesc = extraDesc;

        console.log(
            `[${index + 1}/${total}] 완료: ${name} | 이미지: ${image ? 'O' : 'X'} | 소개글: ${extraDesc ? 'O' : 'X'}`
        );
        return updated;
    } catch (err) {
        console.log(`[${index + 1}/${total}] 오류 (${err.name === 'AbortError' ? '시간초과' : '접속불가'}): ${name}`);
        return item;
    } finally {
        clearTimeout(timer);
    }
}

// 메인 실행 함수 (5개씩 묶어서 병렬 처리)
async function main() {
    console.log('data.js 불러오는 중...');
    const links = loadLinks();
    console.log(`총 ${links.length}개 항목 크롤링을 시작합니다.\n`);

    const results = new Array(links.length);

    for (let i = 0; i < links.length; i += CONCURRENCY) {
        const batch = links.slice(i, i + CONCURRENCY);
        const batchResults = await Promise.all(
            batch.map((item, idx) => crawlItem(item, i + idx, links.length))
        );
        batchResults.forEach((res, idx) => {
            results[i + idx] = res;
        });
    }

    const outputContent = `const links = ${JSON.stringify(results, null, 2)};\n`;
    fs.writeFileSync(OUTPUT_FILE, outputContent, 'utf8');

    const imgCount = results.filter(r => r.image).length;
    const descCount = results.filter(r => r.extraDesc).length;
    console.log(`\n✅ 완료! ${OUTPUT_FILE} 저장됨`);
    console.log(`- 대표 이미지(image) 확보: ${imgCount} / ${results.length}`);
    console.log(`- 추가 소개글(extraDesc) 확보: ${descCount} / ${results.length}`);
}

main().catch(err => console.error('실행 오류:', err));