const fs = require('fs');
const path = require('path');

const API_KEY = process.env.GEMINI_API_KEY;
const CUSTOM_ROBOT = (process.env.CUSTOM_ROBOT || '').trim();
const CUSTOM_IMAGE_URL = (process.env.CUSTOM_IMAGE_URL || '').trim();
const DATA_FILE = path.join(__dirname, '..', 'daily_robots.json');
const IMG_DIR = path.join(__dirname, '..', 'image', 'daily');

function getSlotInfoKST() {
    const now = new Date();
    const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
    const date = kst.toISOString().split('T')[0];
    const slotHour = String(Math.floor(kst.getUTCHours() / 3) * 3).padStart(2, '0'); // 00, 03, 06, 09, 12, 15, 18, 21
    return {
        date,
        slot: `${date}-${slotHour}`,
        slotLabel: `${slotHour}:00 KST`
    };
}

function loadExistingRobots() {
    if (!fs.existsSync(DATA_FILE)) return [];
    try {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// 1차: 공식 홈페이지에서 대표 이미지 URL 추출
async function fetchSiteImage(url) {
    if (!url || !/^https?:\/\//i.test(url)) return '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
            },
            redirect: 'follow'
        });
        if (!res.ok) return '';
        const html = await res.text();
        const baseUrl = res.url || url;

        const normalizeUrl = (raw) => {
            if (!raw) return '';
            let img = raw.trim().replace(/&amp;/g, '&');
            if (!img || img.includes('\uFFFD') || img.startsWith('data:')) return '';
            if (img.startsWith('//')) img = 'https:' + img;
            try {
                return /^https?:\/\//i.test(img) ? img : new URL(img, baseUrl).href;
            } catch {
                return '';
            }
        };

        const metaPatterns = [
            /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
            /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
            /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i
        ];

        for (const regex of metaPatterns) {
            const match = html.match(regex);
            if (match) {
                const candidate = normalizeUrl(match[1]);
                if (candidate && !/\.svg(\?|$)|logo|favicon/i.test(candidate)) return candidate;
            }
        }

        const imgMatches = html.matchAll(/<img[^>]+(?:src|data-src)=["']([^"']+)["'][^>]*>/gi);
        for (const m of imgMatches) {
            const candidate = normalizeUrl(m[1]);
            if (!candidate) continue;
            if (/\.svg(\?|$)|logo|icon|favicon|sprite|badge|avatar|pixel|blank|1x1/i.test(candidate)) continue;
            if (/\.(jpg|jpeg|png|webp)(\?|$)/i.test(candidate)) return candidate;
        }
        return '';
    } catch {
        return '';
    } finally {
        clearTimeout(timer);
    }
}

// 2차: 위키백과 무료 API에서 로봇 사진 검색
async function fetchWikiImage(model, company) {
    const queries = [`${model} robot`, `${company} ${model}`, model];
    for (const q of queries) {
        try {
            const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=1`;
            const sRes = await fetch(searchUrl, { headers: { 'User-Agent': 'LearnRobotBot/1.0' } });
            if (!sRes.ok) continue;
            const sData = await sRes.json();
            const title = sData?.query?.search?.[0]?.title;
            if (!title) continue;

            const sumRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, {
                headers: { 'User-Agent': 'LearnRobotBot/1.0' }
            });
            if (!sumRes.ok) continue;
            const sumData = await sumRes.json();
            const img = sumData?.originalimage?.source || sumData?.thumbnail?.source || '';
            if (img && !/\.svg(\?|$)/i.test(img)) return img;
        } catch {
            continue;
        }
    }
    return '';
}

// 이미지 다운로드 후 image/daily/YYYY-MM-DD.ext 로 저장 (엑박 방지)
// 이미지 다운로드 후 image/daily/YYYY-MM-DD.ext 로 저장 (엑박 방지)
async function downloadImage(imgUrl, dateStr) {
    if (!imgUrl) return '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
        let referer = '';
        try { referer = new URL(imgUrl).origin + '/'; } catch {}
        const res = await fetch(imgUrl, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
                ...(referer ? { 'Referer': referer } : {})
            },
            redirect: 'follow'
        });
        if (!res.ok) {
            console.log(`⚠️ 이미지 HTTP 오류 (${res.status}): ${imgUrl}`);
            return '';
        }
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!contentType.startsWith('image/') || contentType.includes('svg')) {
            console.log(`⚠️ 지원하지 않는 파일 형식 (${contentType || '없음'}): ${imgUrl}`);
            return '';
        }

        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length < 12000) {
            console.log(`⚠️ 이미지 용량 너무 작음 (${buffer.length} bytes): ${imgUrl}`);
            return ''; // 12KB 미만(아이콘/깨진 파일) 제외
        }

        let ext = '.jpg';
        if (contentType.includes('png')) ext = '.png';
        else if (contentType.includes('webp')) ext = '.webp';

        if (!fs.existsSync(IMG_DIR)) fs.mkdirSync(IMG_DIR, { recursive: true });
        const fileName = `${dateStr}${ext}`;
        fs.writeFileSync(path.join(IMG_DIR, fileName), buffer);
        return `image/daily/${fileName}`;
    } catch (err) {
        console.log(`⚠️ 이미지 다운로드 예외 (${err.name}): ${err.message}`);
        return '';
    } finally {
        clearTimeout(timer);
    }
}

async function discoverRobotWithAI(usedModelsList) {
    if (!API_KEY) throw new Error('GEMINI_API_KEY 환경 변수가 설정되지 않았습니다.');

    const usedModels = usedModelsList.join(', ') || 'None';
    const prompt = CUSTOM_ROBOT
        ? `
You are a robotics curator for LearnRobot.com ("Meet the Robots" daily feature).
Research this specific robot or company requested by the editor: "${CUSTOM_ROBOT}"

Strict Rules:
1. NO military, defense, weaponized, or lethal robots.
2. Pick the most fitting category from: "industrial", "service", "home", "logistics", "wearable", "mobility", "marine", "medical", "farm".
3. Write in clear, concise English for general readers.
4. Provide the real official company/product website URL.
5. CRITICAL: Do NOT guess, hallucinate, or invent details based on the name or URL alone. If you do not have reliable, factual knowledge about this exact robot/company, return ONLY: {"error": "ERROR_NO_INFO"}

Return ONLY a valid JSON object (no markdown fences):
{
  "model": "Robot model name (concise)",
  "category": "one of: industrial, service, home, logistics, wearable, mobility, marine, medical, farm",
  "company": "Company name",
  "country": "2-letter ISO lowercase country code (e.g., us, kr, jp, de, fr, ch, cn, gb)",
  "url": "https://official-website-url",
  "description": "1 to 2 concise sentences (max 35 words) explaining what this robot does and where it works.",
  "extraDesc": "1 short sentence (max 15 words) on a notable feature or real-world impact."
  
}
`.trim()
        : `
You are a robotics curator for LearnRobot.com ("Meet the Robots" daily feature).
Pick ONE real, commercially deployed, well-known non-humanoid robot that is actively operating in the real world today and has rich public product documentation and clear photos.

Strict Rules:
1. NO military, defense, weaponized, or lethal robots.
2. NO humanoid robots. Pick from: "industrial", "service", "home", "logistics", "wearable", "mobility", "marine", "medical", "farm".
3. NO stealth-mode startups, teaser-only pages ("coming soon"), unreleased concepts, or early prototypes without real-world deployment.
4. MUST be an actively sold or deployed commercial robot with a dedicated product page and clear, high-resolution photos of the actual robot.
5. Do NOT repeat any of these robots: [${usedModels}].
6. Write in clear, concise English for general readers.
7. Provide the direct official product page URL (not just a minimalist teaser homepage).

Return ONLY a valid JSON object (no markdown fences):
{
  "model": "Robot model name (concise, e.g., Spot, Moxi, LaserWeeder)",
  "category": "one of: industrial, service, home, logistics, wearable, mobility, marine, medical, farm",
  "company": "Company name",
  "country": "2-letter ISO lowercase country code (e.g., us, kr, jp, de, fr, ch, cn, gb)",
  "url": "https://official-product-page-url",
 "description": "1 to 2 concise sentences (max 35 words) explaining what this robot does and where it works.",
  "extraDesc": "1 short sentence (max 15 words) on a notable feature or real-world impact."
}
`.trim();

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${API_KEY}`;
    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
generationConfig: { temperature: CUSTOM_ROBOT ? 0.2 : 0.9 }
        })
    });

    if (!res.ok) throw new Error(`Gemini API 오류 (${res.status}): ${await res.text()}`);
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    const jsonMatch = rawText?.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('AI 응답에서 JSON을 찾을 수 없습니다.');
    return JSON.parse(jsonMatch[0]);
}

async function main() {
    // 변경 전: const today = getTodayKST();
const { date: today, slot: currentSlot, slotLabel } = getSlotInfoKST();
    const robots = loadExistingRobots();
    let updatedExisting = false;

    // 1. 기존 데이터 중 이미지가 비어 있는 로봇 자동 복구
    for (let i = 0; i < robots.length; i++) {
        const r = robots[i];
        if (!r.image || r.image.includes('\uFFFD')) {
            console.log(`🔧 기존 로봇 이미지 복구 시도: ${r.model} (${r.company})`);
            let imgUrl = await fetchSiteImage(r.url);
            if (!imgUrl) imgUrl = await fetchWikiImage(r.model, r.company);
            const localImg = await downloadImage(imgUrl, `${r.date}-${i}`);
            if (localImg) {
                r.image = localImg;
                updatedExisting = true;
                console.log(`🖼️ 복구 성공: ${localImg}`);
            }
        }
    }

    // 변경 전: if (!CUSTOM_ROBOT && robots.some(r => r.date === today)) {
if (!CUSTOM_ROBOT && robots.some(r => r.slot === currentSlot)) {
    if (updatedExisting) {
        fs.writeFileSync(DATA_FILE, JSON.stringify(robots, null, 2) + '\n', 'utf8');
        console.log('✅ 기존 로봇 이미지 복구 내용을 저장했습니다.');
    } else {
        console.log(`✅ 현재 슬롯(${currentSlot})의 로봇이 이미 등록되어 있어 건너뜁니다.`);
    }
    return;
}

    // 2. 오늘의 새 로봇 발굴 (이미지 확보될 때까지 최대 6회 재시도)
    const usedList = robots.map(r => `${r.model} (${r.company})`);
    const maxAttempts = CUSTOM_ROBOT ? 1 : 6;
    let selectedRobot = null;
    let savedImagePath = '';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        console.log(`🔍 [${attempt}/${maxAttempts}] 로봇 발굴 중...`);
        const candidate = await discoverRobotWithAI(usedList);
        		
        if (candidate.error === 'ERROR_NO_INFO') {
            throw new Error(`AI가 "${CUSTOM_ROBOT}"에 대한 정확한 정보를 찾지 못해 등록을 중단했습니다.`);
        }
		console.log(`🤖 후보: ${candidate.model} (${candidate.company})`);

     console.log(`📥 입력값 확인 - CUSTOM_ROBOT: ${CUSTOM_ROBOT ? '있음' : '비어있음'} / CUSTOM_IMAGE_URL: ${CUSTOM_IMAGE_URL ? '있음' : '비어있음'}`);

        let localImg = '';
        if (CUSTOM_IMAGE_URL) {
            console.log(`🎯 수동 지정 이미지 사용: ${CUSTOM_IMAGE_URL}`);
            localImg = await downloadImage(CUSTOM_IMAGE_URL, currentSlot);
        }

        if (!localImg) {
            if (CUSTOM_IMAGE_URL) {
                console.log('↩️ 수동 이미지 실패 → 공식 사이트/위키백과에서 자동 탐색합니다.');
            }
            let imgUrl = await fetchSiteImage(candidate.url);
            if (!imgUrl) {
                console.log('🌐 공식 사이트 이미지 없음 → 위키백과 탐색 중...');
                imgUrl = await fetchWikiImage(candidate.model, candidate.company);
            }
            localImg = await downloadImage(imgUrl, currentSlot);
        }
        if (localImg) {
            selectedRobot = candidate;
            savedImagePath = localImg;
            console.log(`🖼️ 이미지 저장 성공: ${localImg}`);
            break;
        }

        console.log(`⚠️ 이미지 확보 실패 (${candidate.model}). 다른 로봇으로 재시도합니다.`);
        usedList.push(`${candidate.model} (${candidate.company})`);
    }

    // 이미지가 끝내 없으면 빈 카드를 올리지 않고 중단
    if (!savedImagePath) {
        if (updatedExisting) {
            fs.writeFileSync(DATA_FILE, JSON.stringify(robots, null, 2) + '\n', 'utf8');
        }
        throw new Error('이미지를 확보한 로봇을 찾지 못해 등록을 중단했습니다.');
    }

    const entry = {
    date: today,
    slot: currentSlot,
    slotLabel: slotLabel,
    model: selectedRobot.model || 'Unknown Robot',
    category: (selectedRobot.category || 'service').toLowerCase(),
    company: selectedRobot.company || 'Unknown Company',
    country: (selectedRobot.country || '').toLowerCase(),
    url: selectedRobot.url || '#',
    description: selectedRobot.description || '',
    extraDesc: selectedRobot.extraDesc || '',
        highlights: Array.isArray(selectedRobot.highlights) ? selectedRobot.highlights.slice(0, 3) : [],
    image: savedImagePath
};

    robots.unshift(entry);
    fs.writeFileSync(DATA_FILE, JSON.stringify(robots, null, 2) + '\n', 'utf8');
    console.log(`✅ daily_robots.json 저장 완료! (이미지: ${savedImagePath})`);
}

main().catch(err => {
    console.error('❌ 실행 실패:', err);
    process.exit(1);
});
